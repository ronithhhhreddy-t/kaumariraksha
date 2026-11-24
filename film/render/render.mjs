// Render driver for the MOTHER:001 film (Node 22+, local Chrome, no npm packages).
//
//   node render/render.mjs stills 0.5,4,12           -> build/stills/t000.50.png ...
//   node render/render.mjs poc                       -> out/MOTHER001_proof.mp4
//   node render/render.mjs video                     -> out/WeakSignalRadar_film.mp4
//   node render/render.mjs verify out/file.mp4 [n]   -> decode in Chrome, report duration/size, save n sample frames
//   node render/render.mjs video --cut 60            -> out/WeakSignalRadar_60s.mp4 (config/cut60.json, build/score60.wav)
//
// Options: --fps 60  --segments 0-8,16-27  --out out/name.mp4  --no-audio  --cut 60 (also for stills, scan and sync)
//          --audio build/score60_vo.wav (soundtrack to use instead of the score)
//   node render/render.mjs decode in.m4a out.wav     -> decode any audio Chrome can play to 48 kHz WAV
import http from "node:http";
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { launch } from "./cdp.mjs";

const ROOT = resolve(".");
const args = process.argv.slice(2);
const mode = args[0];
const opt = (name, dflt) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : dflt; };
const flag = (name) => args.includes("--" + name);
const CFG = JSON.parse(readFileSync("config/film.json", "utf8"));
const PORT = 8781;
const CUT = opt("cut");  // "60" -> the 60-second cut
const SCORE = opt("audio") || (CUT ? `build/score${CUT}.wav` : "build/score.wav");  // --audio overrides (e.g. a voice-over mix)
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".wav": "audio/wav", ".mp4": "video/mp4" };

// ---- static server for the film folder + upload endpoint (writes only into out/ or build/)
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === "POST" && url.pathname === "/upload") {
    const target = normalize(join(ROOT, url.searchParams.get("path") || ""));
    if (!(target.startsWith(join(ROOT, "out") + sep) || target.startsWith(join(ROOT, "build") + sep))) { res.writeHead(403).end(); return; }
    mkdirSync(join(target, ".."), { recursive: true });
    const ws = createWriteStream(target);
    req.pipe(ws);
    ws.on("finish", () => res.writeHead(200).end("ok"));
    return;
  }
  const file = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

const chrome = await launch({ port: 9371, profile: "build/chrome-render", args: ["--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
chrome.on((m) => {
  if (m.method === "Runtime.consoleAPICalled") console.log("  page:", m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Runtime.exceptionThrown") console.log("  page error:", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
});
await chrome.send("Runtime.enable");
await chrome.send("Page.enable");
await chrome.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

async function openComposition() {
  await chrome.send("Page.navigate", { url: `http://localhost:${PORT}/composition/index.html?t=0${CUT ? "&cut=" + CUT : ""}` });
  for (let i = 0; i < 200; i++) {
    const ok = await chrome.evaluate("typeof FILM !== 'undefined' && FILM.ready.then(() => true)").catch(() => false);
    if (ok) return;
    await chrome.sleep(150);
  }
  throw new Error("composition did not load");
}
const parseSegments = (s) => s.split(",").map((x) => x.split("-").map(Number));

try {
  if (mode === "stills") {
    await openComposition();
    const dir = CUT ? `build/stills${CUT}` : "build/stills";
    mkdirSync(dir, { recursive: true });
    for (const t of (args[1] || "0").split(",").map(Number)) {
      const data = await chrome.evaluate(`(FILM.renderAt(${t}), FILM.canvas.toDataURL("image/png"))`);
      const name = `${dir}/t${t.toFixed(2).padStart(6, "0")}.png`;
      writeFileSync(name, Buffer.from(data.split(",")[1], "base64"));
      console.log("still", name);
    }
  } else if (mode === "video" || mode === "poc") {
    await openComposition();
    const duration = await chrome.evaluate("FILM.duration");
    const segments = opt("segments") ? parseSegments(opt("segments")) : mode === "poc" ? CFG.proof_of_concept : [[0, duration]];
    const out = opt("out", mode === "poc" ? "out/MOTHER001_proof.mp4" : CUT ? `out/MOTHER001_${CUT}s.mp4` : "out/MOTHER001_film.mp4");
    const fps = Number(opt("fps", CFG.fps));
    const audio = !flag("no-audio") && existsSync(SCORE);
    if (!flag("no-audio") && !audio) console.log(`  (no ${SCORE}: run the score script in audio/ first; rendering without sound)`);
    console.log(`rendering ${mode}: ${JSON.stringify(segments)} at ${fps} fps -> ${out}`);
    const t0 = Date.now();
    const r = await chrome.evaluate(`ENCODER.run(${JSON.stringify({
      segments, fps, bitrate: CFG.video_bitrate, audioBitrate: CFG.audio_bitrate,
      audioUrl: audio ? "/" + SCORE : null, uploadUrl: `/upload?path=${encodeURIComponent(out)}`,
    })})`);
    console.log("result", JSON.stringify(r), `${((Date.now() - t0) / 1000).toFixed(0)} s wall`);
  } else if (mode === "verify") {
    const file = args[1], n = Number(args[2] || 12);
    await chrome.send("Page.navigate", { url: `http://localhost:${PORT}/render/verify.html` });
    await chrome.sleep(800);
    mkdirSync("build/verify", { recursive: true });
    const info = await chrome.evaluate(`VERIFY.open(${JSON.stringify("/" + file.replace(/\\/g, "/"))})`);
    console.log("decoded:", JSON.stringify(info));
    for (let k = 0; k < n; k++) {
      const t = Math.min(info.duration - 0.05, ((k + 0.5) * info.duration) / n);
      const data = await chrome.evaluate(`VERIFY.frame(${t})`);
      writeFileSync(`build/verify/f${String(k).padStart(2, "0")}_${t.toFixed(2)}.png`, Buffer.from(data.split(",")[1], "base64"));
    }
    const played = await chrome.evaluate(`VERIFY.playThrough()`);
    console.log("playback:", JSON.stringify(played));
  } else if (mode === "scan") { // render every frame of the timeline without encoding; report any exception
    await openComposition();
    const r = await chrome.evaluate(`(async () => { const fps = ${Number(opt("fps", CFG.fps))}, n = Math.round(FILM.duration * fps), errors = [];
      const t0 = performance.now();
      for (let i = 0; i < n; i++) { try { FILM.renderAt(i / fps); } catch (e) { if (errors.length < 10) errors.push({ t: +(i / fps).toFixed(3), error: String(e) }); } }
      return { frames: n, errors, ms: Math.round(performance.now() - t0) }; })()`);
    console.log(JSON.stringify(r));
  } else if (mode === "probe") { // render several times inside one script call (as the encoder does) and sample pixels
    await openComposition();
    const r = await chrome.evaluate(`(async () => { const out = [];
      for (const t of [8.0, 9.8, 12.5]) { FILM.renderAt(t); const bmp = await createImageBitmap(FILM.canvas);
        const c = new OffscreenCanvas(1920, 1080), g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
        const d = g.getImageData(0, 0, 1920, 1080).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) ink++;
        out.push({ t, darkPixels: ink, direct: FILM.canvas.getContext("2d").getImageData(800, 470, 1, 1).data.join(",") }); }
      return out; })()`);
    console.log(JSON.stringify(r));
  } else if (mode === "sync") {
    // node render/render.mjs sync out/file.mp4 <clipStart> <filmTimeOfTransient>
    const file = args[1], clipStart = Number(args[2]), at = Number(args[3]);
    await chrome.send("Page.navigate", { url: `http://localhost:${PORT}/render/verify_audio.html` });
    await chrome.sleep(600);
    const src = await chrome.evaluate(`SYNC.peakTime("/${SCORE}", ${at - 0.25}, ${at + 0.35})`);
    const enc = await chrome.evaluate(`SYNC.peakTime(${JSON.stringify("/" + file)}, ${at - clipStart - 0.25}, ${at - clipStart + 0.35})`);
    const delay = enc.onset - (src.onset - clipStart);
    console.log("source onset", src.onset.toFixed(4), "encoded onset", (enc.onset + clipStart).toFixed(4), "delay", (delay * 1000).toFixed(1), "ms =", Math.round(delay * 48000), "samples");
  } else if (mode === "decode") {
    // node render/render.mjs decode build/vo/in.m4a build/vo/out.wav  -> any format Chrome can play, as 48 kHz 16-bit WAV
    const src = args[1], dst = args[2];
    await chrome.send("Page.navigate", { url: `http://localhost:${PORT}/render/verify_audio.html` });
    await chrome.sleep(600);
    const r = await chrome.evaluate(`(async () => {
      const buf = await (await fetch(${JSON.stringify("/" + src.replace(/\\/g, "/"))})).arrayBuffer();
      const a = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(buf);
      const ch = a.numberOfChannels, n = a.length, data = [...Array(ch)].map((_, c) => a.getChannelData(c));
      const out = new DataView(new ArrayBuffer(44 + n * ch * 2)), w = (o, s) => [...s].forEach((x, i) => out.setUint8(o + i, x.charCodeAt(0)));
      w(0, "RIFF"); out.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
      out.setUint16(22, ch, true); out.setUint32(24, 48000, true); out.setUint32(28, 48000 * ch * 2, true); out.setUint16(32, ch * 2, true);
      out.setUint16(34, 16, true); w(36, "data"); out.setUint32(40, n * ch * 2, true);
      for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true);
      const res = await fetch(${JSON.stringify(`/upload?path=${encodeURIComponent(dst)}`)}, { method: "POST", body: out.buffer });
      return { channels: ch, seconds: a.duration, sampleRate: a.sampleRate, uploaded: res.status };
    })()`);
    console.log("decoded", JSON.stringify(r), "->", dst);
  } else {
    console.log("usage: node render/render.mjs stills|poc|video|verify|sync|decode ...");
  }
} finally {
  chrome.close();
  server.close();
}
process.exit(0);
