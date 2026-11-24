/* Minimal progressive MP4 (ISO BMFF) muxer: one H.264 video track + one AAC audio track.
 * moov is written before mdat ("fast start"). Samples are interleaved by time, one sample per chunk.
 * Input chunks come from WebCodecs (VideoEncoder with avc.format = "avc", AudioEncoder with mp4a.40.2).
 * Browser global: MP4MUX.mux({video, audio}) -> Blob
 */
(function (root) {
  "use strict";
  const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
  const u8 = (v) => [v & 255];
  const u16 = (v) => [(v >> 8) & 255, v & 255];
  const u24 = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const zeros = (n) => new Array(n).fill(0);

  function concat(parts) {
    let n = 0;
    for (const p of parts) n += p.length;
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function box(type, ...payload) {
    const body = concat(payload.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p))));
    return concat([Uint8Array.from([...u32(body.length + 8), ...ascii(type)]), body]);
  }
  const full = (type, version, flags, ...payload) => box(type, [version, ...u24(flags)], ...payload);
  const MATRIX = [...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x00010000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

  function runLength(deltas) { // stts entries
    const out = [];
    for (const d of deltas) { const last = out[out.length - 1]; if (last && last[1] === d) last[0]++; else out.push([1, d]); }
    return out;
  }
  const stts = (deltas) => { const e = runLength(deltas); return full("stts", 0, 0, u32(e.length), ...e.map(([n, d]) => [...u32(n), ...u32(d)])); };
  const stsc = () => full("stsc", 0, 0, u32(1), u32(1), u32(1), u32(1));
  const stsz = (sizes) => full("stsz", 0, 0, u32(0), u32(sizes.length), concat(sizes.map((s) => Uint8Array.from(u32(s)))));
  const stco = (offsets) => full("stco", 0, 0, u32(offsets.length), concat(offsets.map((o) => Uint8Array.from(u32(o)))));
  const dinf = () => box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1)));
  const hdlr = (type, name) => full("hdlr", 0, 0, u32(0), ascii(type), zeros(12), [...ascii(name), 0]);
  const mdhd = (timescale, duration) => full("mdhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55c4), u16(0));
  const tkhd = (id, duration, w, h, audio) => full("tkhd", 0, 3, u32(0), u32(0), u32(id), u32(0), u32(duration), zeros(8),
    u16(0), u16(audio ? 1 : 0), u16(audio ? 0x0100 : 0), u16(0), MATRIX, u32(w << 16), u32(h << 16));

  const COLR = { primaries: { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }, transfer: { bt709: 1, smpte170m: 6, "iec61966-2-1": 13, linear: 8 },
    matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 } };
  function colr(cs) {
    if (!cs || !cs.primaries || !cs.transfer || !cs.matrix) return new Uint8Array(0);
    const p = COLR.primaries[cs.primaries], t = COLR.transfer[cs.transfer], m = COLR.matrix[cs.matrix];
    if (p === undefined || t === undefined || m === undefined) return new Uint8Array(0);
    return box("colr", ascii("nclx"), u16(p), u16(t), u16(m), u8(cs.fullRange ? 0x80 : 0));
  }
  function avc1(v) {
    const name = zeros(32);
    return box("avc1", zeros(6), u16(1), u16(0), u16(0), zeros(12), u16(v.width), u16(v.height), u32(0x00480000), u32(0x00480000), u32(0), u16(1),
      name, u16(0x0018), u16(0xffff), box("avcC", new Uint8Array(v.description)), box("pasp", u32(1), u32(1)), colr(v.colorSpace));
  }
  function descr(tag, bytes) { return [tag, 0x80, 0x80, 0x80, bytes.length & 0x7f, ...bytes]; }
  function mp4a(a) {
    const asc = Array.from(new Uint8Array(a.description));
    const dsi = descr(0x05, asc);
    const dcd = descr(0x04, [0x40, 0x15, ...u24(0), ...u32(a.bitrate), ...u32(a.bitrate), ...dsi]);
    const es = descr(0x03, [...u16(2), 0, ...dcd, ...descr(0x06, [0x02])]);
    return box("mp4a", zeros(6), u16(1), zeros(8), u16(a.channels), u16(16), u16(0), u16(0), u32(a.sampleRate << 16), full("esds", 0, 0, es));
  }

  function mux({ video, audio }) {
    // ---- sample lists
    const vt = video.fps * 1000; // video timescale: one frame = 1000 ticks
    const V = video.chunks.map((c, i) => ({ track: 1, data: c.data, time: i / video.fps, key: c.key }));
    for (let i = 1; i < video.chunks.length; i++) if (video.chunks[i].ts < video.chunks[i - 1].ts) throw new Error("video chunks are not in presentation order (B-frames are not supported by this muxer)");
    const A = audio ? audio.chunks.map((c) => ({ track: 2, data: c.data, time: c.ts / 1e6, frames: c.frames })) : [];
    const all = [...V, ...A].sort((a, b) => a.time - b.time || a.track - b.track);
    // ---- durations
    const vDur = V.length * 1000;
    const aFrames = A.reduce((s, x) => s + x.frames, 0);
    const movieMs = Math.round(Math.max(V.length / video.fps, audio ? aFrames / audio.sampleRate : 0) * 1000);

    const build = (offsets) => {
      const vOff = [], aOff = [];
      all.forEach((s, i) => (s.track === 1 ? vOff : aOff).push(offsets[i]));
      const vtrak = box("trak", tkhd(1, Math.round(V.length / video.fps * 1000), video.width, video.height, false),
        box("mdia", mdhd(vt, vDur), hdlr("vide", "WeakSignal Radar video"),
          box("minf", full("vmhd", 0, 1, u16(0), zeros(6)), dinf(),
            box("stbl", full("stsd", 0, 0, u32(1), avc1(video)), stts(V.map(() => 1000)),
              full("stss", 0, 0, u32(V.filter((s) => s.key).length), concat(V.map((s, i) => (s.key ? Uint8Array.from(u32(i + 1)) : new Uint8Array(0))))),
              stsc(), stsz(V.map((s) => s.data.length)), stco(vOff)))));
      const traks = [vtrak];
      if (audio) {
        const edit = audio.primingFrames > 0
          ? box("edts", full("elst", 0, 0, u32(1), u32(movieMs), u32(audio.primingFrames), u16(1), u16(0))) : new Uint8Array(0);
        traks.push(box("trak", tkhd(2, Math.round(aFrames / audio.sampleRate * 1000), 0, 0, true), edit,
          box("mdia", mdhd(audio.sampleRate, aFrames), hdlr("soun", "WeakSignal Radar audio"),
            box("minf", full("smhd", 0, 0, u16(0), u16(0)), dinf(),
              box("stbl", full("stsd", 0, 0, u32(1), mp4a(audio)), stts(A.map((s) => s.frames)), stsc(), stsz(A.map((s) => s.data.length)), stco(aOff))))));
      }
      const mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(movieMs), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(audio ? 3 : 2));
      return box("moov", mvhd, ...traks);
    };
    const ftyp = box("ftyp", ascii("isom"), u32(512), ascii("isom"), ascii("iso2"), ascii("avc1"), ascii("mp41"));
    // two passes: moov size does not depend on the offset values (stco is fixed width), so measure then fill
    const probe = build(all.map(() => 0));
    let off = ftyp.length + probe.length + 8;
    const offsets = all.map((s) => { const o = off; off += s.data.length; return o; });
    if (off > 0xffffffff) throw new Error("file larger than 4 GB needs co64");
    const moov = build(offsets);
    if (moov.length !== probe.length) throw new Error("moov size changed between passes");
    const mdatSize = off - (ftyp.length + moov.length);
    const mdatHeader = Uint8Array.from([...u32(mdatSize), ...ascii("mdat")]);
    return new Blob([ftyp, moov, mdatHeader, ...all.map((s) => s.data)], { type: "video/mp4" });
  }
  root.MP4MUX = { mux };
})(typeof window !== "undefined" ? window : globalThis);
