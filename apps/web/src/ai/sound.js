// Sound analysis (ported from the prototype's frequency-band logic, kept as the on-device detector).
// Adds a "speaker-likeness" estimate for the false-alarm filter: TV/phone speakers have little deep bass
// and very flat loudness. Production upgrade: YAMNet in a Web Worker (guide §6.5).

export function bands(data, sampleRate) {
  const b = { sub: 0, low: 0, mid: 0, high: 0, veryHigh: 0 };
  const bin = sampleRate / 2 / data.length;
  for (let i = 0; i < data.length; i++) {
    const f = i * bin;
    const a = data[i];
    if (f < 250) b.sub += a;
    if (f < 1000) b.low += a;
    else if (f < 4000) b.mid += a;
    else if (f < 8000) b.high += a;
    else b.veryHigh += a;
  }
  b.total = b.low + b.mid + b.high + b.veryHigh;
  return b;
}

/** Scream: strong energy at 1–4 kHz (fundamental + harmonics) plus high-frequency content, loud vs baseline. */
export function screamScore(b, baseline) {
  if (!b.total) return 0;
  const rel = b.total / Math.max(baseline, 1);
  const midHigh = (b.mid + b.high) / b.total;
  const hf = (b.high + b.veryHigh) / b.total;
  let c = 0;
  if (rel > 2.2) c += 0.35;
  if (rel > 3.5) c += 0.15;
  if (midHigh > 0.42) c += 0.25;
  if (hf > 0.18) c += 0.15;
  if (b.low / b.total < 0.55) c += 0.1;
  return Math.min(1, c);
}

export function gunshotScore(b, baseline, prevTotal) {
  if (!b.total) return 0;
  const jump = prevTotal ? b.total / Math.max(prevTotal, 1) : 1;
  let c = 0;
  if (jump > 3) c += 0.45;
  if (b.low / b.total > 0.3) c += 0.25;
  if (b.veryHigh / b.total > 0.15) c += 0.2;
  if (b.total / Math.max(baseline, 1) > 4) c += 0.1;
  return Math.min(1, c);
}

/** 0..1 — how much this looks like audio from a TV / phone speaker. */
export function speakerScore(history) {
  if (history.length < 20) return 0;
  const tot = history.map((h) => h.total);
  const mean = tot.reduce((a, c) => a + c, 0) / tot.length;
  const sd = Math.sqrt(tot.reduce((a, c) => a + (c - mean) ** 2, 0) / tot.length);
  const flat = mean ? 1 - Math.min(1, sd / mean / 0.6) : 0; // compressed loudness
  const subRatio = history.reduce((a, h) => a + (h.total ? h.sub / h.total : 0), 0) / history.length;
  const noBass = subRatio < 0.08 ? 1 : subRatio < 0.14 ? 0.5 : 0;
  return Math.max(0, Math.min(1, 0.55 * flat + 0.45 * noBass));
}

/** Is any media element in this page playing (the phone's own audio is ignored)? */
export function pagePlayingMedia() {
  return [...document.querySelectorAll('audio,video')].some((m) => !m.paused && !m.muted && m.volume > 0)
    || navigator.mediaSession?.playbackState === 'playing';
}

/** Live microphone analyser. Calls onFrame ~ 15×/s with band data and scores. */
export async function startMic({ onFrame, onError } = {}) {
  let ctx; let stream; let raf = 0; let stopped = false;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    onError?.(e?.name === 'NotAllowedError' ? 'denied' : 'unavailable');
    return null;
  }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  an.smoothingTimeConstant = 0.6;
  src.connect(an);
  const data = new Uint8Array(an.frequencyBinCount);
  const calib = [];
  const hist = [];
  let baseline = 0;
  let prev = 0;
  let last = 0;
  const loop = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 66) return;
    last = now;
    an.getByteFrequencyData(data);
    const b = bands(data, ctx.sampleRate);
    if (calib.length < 45) { // ~3 s calibration learns the room's normal noise
      calib.push(b.total);
      const sorted = [...calib].sort((x, y) => x - y);
      baseline = Math.max(sorted[Math.floor(sorted.length * 0.5)] || 1, 40);
      onFrame?.({ calibrating: true, progress: calib.length / 45, data, bands: b, baseline });
      return;
    }
    hist.push(b);
    if (hist.length > 60) hist.shift();
    const scream = screamScore(b, baseline);
    const gun = gunshotScore(b, baseline, prev);
    prev = b.total;
    onFrame?.({ calibrating: false, data, bands: b, baseline, scream, gunshot: gun, loudness: b.total / Math.max(baseline, 1), speaker: speakerScore(hist) });
  };
  raf = requestAnimationFrame(loop);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); },
    recalibrate() { calib.length = 0; },
  };
}
