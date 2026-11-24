/* In-page encoder: render frames with FILM.renderAt, encode H.264 + AAC with WebCodecs, mux to MP4, upload.
 * Driven by render/render.mjs through the DevTools protocol. Browser global: ENCODER.run(options).
 */
(function () {
  "use strict";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => console.log("[encode]", ...a);

  async function pickVideoCodec(width, height, fps, bitrate) {
    for (const codec of ["avc1.640033", "avc1.64002a", "avc1.640032", "avc1.4d0033", "avc1.4d002a"]) {
      const cfg = { codec, width, height, bitrate, framerate: fps, bitrateMode: "variable", latencyMode: "quality", hardwareAcceleration: "prefer-software", avc: { format: "avc" } };
      const s = await VideoEncoder.isConfigSupported(cfg);
      if (s.supported) return cfg;
    }
    throw new Error("no supported H.264 encoder configuration");
  }

  function parseWav(buf) { // PCM16 or float32 WAV -> [Float32Array per channel], sampleRate
    const dv = new DataView(buf);
    let p = 12, fmt = null, data = null;
    while (p < dv.byteLength - 8) {
      const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3)), size = dv.getUint32(p + 4, true);
      if (id === "fmt ") fmt = { format: dv.getUint16(p + 8, true), channels: dv.getUint16(p + 10, true), rate: dv.getUint32(p + 12, true), bits: dv.getUint16(p + 22, true) };
      if (id === "data") data = { offset: p + 8, size };
      p += 8 + size + (size & 1);
    }
    const n = data.size / (fmt.bits / 8) / fmt.channels, ch = Array.from({ length: fmt.channels }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) for (let c = 0; c < fmt.channels; c++) {
      const o = data.offset + (i * fmt.channels + c) * (fmt.bits / 8);
      ch[c][i] = fmt.bits === 16 ? dv.getInt16(o, true) / 32768 : dv.getFloat32(o, true);
    }
    return { channels: ch, rate: fmt.rate };
  }

  function sliceAudio(wav, segments, fade = 0.012) { // concatenate segment slices; short fades at the joins avoid clicks
    const r = wav.rate, parts = segments.map(([a, b]) => [Math.round(a * r), Math.round(b * r)]);
    const total = parts.reduce((s, [a, b]) => s + (b - a), 0), C = wav.channels.length;
    const out = Array.from({ length: C }, () => new Float32Array(total)), f = Math.round(fade * r);
    let o = 0;
    parts.forEach(([a, b], si) => {
      for (let c = 0; c < C; c++) {
        const src = wav.channels[c];
        for (let i = a; i < b; i++) {
          let g = 1;
          if (si > 0 && i - a < f) g = (i - a) / f;
          if (si < parts.length - 1 && b - i < f) g = Math.min(g, (b - i) / f);
          out[c][o + i - a] = (src[i] || 0) * g;
        }
      }
      o += b - a;
    });
    return out;
  }

  async function encodeAudio(pcm, rate, bitrate) {
    const chunks = [];
    let description = null, firstTs = null;
    const enc = new AudioEncoder({
      output: (chunk, meta) => {
        const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
        if (firstTs === null) firstTs = chunk.timestamp;
        chunks.push({ data, ts: chunk.timestamp, dur: chunk.duration });
        if (meta?.decoderConfig?.description && !description) description = meta.decoderConfig.description;
      },
      error: (e) => { throw e; },
    });
    const cfg = { codec: "mp4a.40.2", sampleRate: rate, numberOfChannels: pcm.length, bitrate };
    if (!(await AudioEncoder.isConfigSupported(cfg)).supported) throw new Error("AAC encoding not supported");
    enc.configure(cfg);
    const block = 4096, n = pcm[0].length;
    for (let i = 0; i < n; i += block) {
      const len = Math.min(block, n - i), planar = new Float32Array(len * pcm.length);
      pcm.forEach((ch, c) => planar.set(ch.subarray(i, i + len), c * len));
      enc.encode(new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: len, numberOfChannels: pcm.length, timestamp: Math.round((i / rate) * 1e6), data: planar }));
      if (enc.encodeQueueSize > 16) await sleep(1);
    }
    await enc.flush(); enc.close();
    if (!description) description = Uint8Array.from([0x11, 0x90]).buffer; // AAC-LC, 48 kHz, stereo
    // AAC frames are 1024 samples; the encoder's leading delay is trimmed with an edit list
    const out = chunks.map((c) => ({ data: c.data, ts: c.ts - firstTs, frames: 1024 }));
    return { chunks: out, description, firstTs, inputFrames: n, encodedFrames: out.length * 1024 };
  }

  async function run(opt) {
    await FILM.ready;
    const fps = opt.fps ?? FILM.fps, W = FILM.canvas.width, H = FILM.canvas.height, segments = opt.segments;
    const vcfg = await pickVideoCodec(W, H, fps, opt.bitrate ?? 16e6);
    const vchunks = [];
    let vdesc = null, vcolor = null, vcodec = vcfg.codec;
    const venc = new VideoEncoder({
      output: (chunk, meta) => {
        const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
        vchunks.push({ data, ts: chunk.timestamp, key: chunk.type === "key" });
        if (meta?.decoderConfig) { if (meta.decoderConfig.description) vdesc = meta.decoderConfig.description; vcolor = meta.decoderConfig.colorSpace || vcolor; vcodec = meta.decoderConfig.codec || vcodec; }
      },
      error: (e) => { window.__encodeError = String(e); },
    });
    venc.configure(vcfg);
    const totalFrames = segments.reduce((s, [a, b]) => s + Math.round((b - a) * fps), 0);
    let fi = 0, t0 = performance.now();
    for (const [a, b] of segments) {
      const n = Math.round((b - a) * fps);
      for (let i = 0; i < n; i++) {
        FILM.renderAt(a + i / fps);
        // snapshot the canvas explicitly: a VideoFrame made straight from the canvas can reuse the last painted
        // frame when the page does not repaint between renders
        const bmp = await createImageBitmap(FILM.canvas);
        const frame = new VideoFrame(bmp, { timestamp: Math.round((fi * 1e6) / fps), duration: Math.round(1e6 / fps) });
        venc.encode(frame, { keyFrame: fi % (fps * 2) === 0 });
        frame.close(); bmp.close();
        fi++;
        while (venc.encodeQueueSize > 4) await sleep(0);
        if (fi % (fps * 2) === 0) { log(`frame ${fi}/${totalFrames} · ${((fi / ((performance.now() - t0) / 1000))).toFixed(1)} fps`); await sleep(0); }
        if (window.__encodeError) throw new Error(window.__encodeError);
      }
    }
    await venc.flush(); venc.close();
    log(`video done: ${vchunks.length} chunks, codec ${vcodec}`);
    let audio = null;
    if (opt.audioUrl) {
      const wav = parseWav(await (await fetch(opt.audioUrl)).arrayBuffer());
      const pcm = sliceAudio(wav, segments);
      const a = await encodeAudio(pcm, wav.rate, opt.audioBitrate ?? 192000);
      log(`audio done: ${a.chunks.length} AAC frames, first ts ${a.firstTs}, input ${a.inputFrames} samples`);
      audio = { chunks: a.chunks, description: a.description, sampleRate: wav.rate, channels: pcm.length, bitrate: opt.audioBitrate ?? 192000, primingFrames: opt.primingFrames ?? 0 };
    }
    const blob = MP4MUX.mux({ video: { chunks: vchunks, description: vdesc, colorSpace: vcolor, width: W, height: H, fps }, audio });
    const res = await fetch(opt.uploadUrl, { method: "POST", body: blob });
    if (!res.ok) throw new Error("upload failed " + res.status);
    return { frames: fi, bytes: blob.size, codec: vcodec, colorSpace: vcolor, audioFrames: audio ? audio.chunks.length : 0, seconds: (performance.now() - t0) / 1000 };
  }
  window.ENCODER = { run };
})();
