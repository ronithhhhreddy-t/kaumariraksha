// MOTHER:001 film: 90-second composition. FILM.renderAt(t) draws one whole frame (3D world + 2D layer) on one canvas.
// Pure function of time; no randomness at render time.
import { createWorld } from "./world.js";

const W = 1920, H = 1080;
const canvas = document.getElementById("c");
const g = canvas.getContext("2d");
const C = { ink: "#121214", paper: "#ecebe6", card: "#ffffff", rose: "#ff3d6e", saffron: "#ffb020", teal: "#18b39b", violet: "#7a5cff", muted: "#8b8b90", line: "#d8d6cf", white: "#ffffff" };
const DISPLAY = "InterDisplay", BODY = "InterFilm", TE = "'Nirmala UI'";
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const out = (x) => 1 - Math.pow(1 - clamp(x), 3);
const ramp = (t, a, b) => ease((t - a) / (b - a));
const back = (x) => { x = clamp(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

let world, CFG;

// ---------------------------------------------------------------- drawing helpers
function font(size, weight = 600, fam = BODY) { g.font = `${weight} ${size}px ${fam}`; }
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function fillRR(x, y, w, h, r, c) { rr(x, y, w, h, r); g.fillStyle = c; g.fill(); }
function text(s, x, y, c, size, weight = 600, fam = BODY, align = "left") { font(size, weight, fam); g.fillStyle = c; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(s, x, y); return g.measureText(s).width; }
function type(s, t, cps = 38) { return s.slice(0, Math.max(0, Math.floor(t * cps))); }

// big headline, lines slide up from a mask; the final full stop is coloured
function headline(lines, x, y, size, t, color, dot = C.rose, stagger = 0.12) {
  lines.forEach((line, i) => {
    const k = out((t - i * stagger) / 0.55); if (k <= 0) return;
    const ly = y + i * size * 1.02;
    g.save(); g.beginPath(); g.rect(x - 10, ly - size * 0.95, W, size * 1.12); g.clip();
    const yy = ly + (1 - k) * size * 1.05;
    font(size, 850, DISPLAY); g.fillStyle = color; g.textAlign = "left"; g.textBaseline = "alphabetic";
    const last = i === lines.length - 1 && line.endsWith(".");
    const body = last ? line.slice(0, -1) : line;
    g.letterSpacing = "1px"; g.fillText(body.toUpperCase(), x, yy);
    if (last) { const w = g.measureText(body.toUpperCase()).width; g.fillStyle = dot; g.fillText(".", x + w + 2, yy); }
    g.letterSpacing = "0px"; g.restore();
  });
}
function caption(s, t, dur) { // small pill, bottom centre (like the reference film)
  const a = clamp(t / 0.3) * clamp((dur - t) / 0.3); if (a <= 0 || !s) return;
  g.save(); g.globalAlpha = a; font(25, 500); const w = g.measureText(s).width + 44;
  fillRR(W / 2 - w / 2, H - 92, w, 50, 25, "rgba(12,12,14,.82)");
  g.fillStyle = "#f4f4f4"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, W / 2, H - 66); g.restore();
}
function captions(list, lt) { for (const [a, b, s] of list) if (lt >= a && lt < b) caption(s, lt - a, b - a); }
function chip(num, label, t, dark = true) { // chapter chip, top left
  const k = out(t / 0.5); if (k <= 0) return;
  g.save(); g.globalAlpha = k; const x = 64 - (1 - k) * 30, y = 52;
  fillRR(x, y, 64, 34, 6, C.rose); text(num, x + 32, y + 24, "#fff", 18, 800, BODY, "center");
  font(17, 700); g.letterSpacing = "3px"; g.fillStyle = dark ? "rgba(255,255,255,.86)" : "#2a2a2e"; g.textAlign = "left"; g.fillText(label.toUpperCase(), x + 80, y + 24); g.letterSpacing = "0px";
  g.restore();
}
function tick(x, y, r, k, color) { // animated check mark in a circle
  g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.globalAlpha = clamp(k * 3); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = r * 0.22; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
  const p = [[x - r * 0.45, y + r * 0.02], [x - r * 0.12, y + r * 0.35], [x + r * 0.48, y - r * 0.32]], q = clamp(k * 1.4);
  g.moveTo(...p[0]); if (q < 0.4) g.lineTo(lerp(p[0][0], p[1][0], q / 0.4), lerp(p[0][1], p[1][1], q / 0.4)); else { g.lineTo(...p[1]); g.lineTo(lerp(p[1][0], p[2][0], (q - 0.4) / 0.6), lerp(p[1][1], p[2][1], (q - 0.4) / 0.6)); }
  g.stroke(); g.restore();
}
function cross(x, y, r, k, color) { g.save(); g.globalAlpha = clamp(k * 2); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = r * 0.22; g.lineCap = "round"; const d = r * 0.38; g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke(); g.restore(); }
function vignette(a = 0.55) { const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, `rgba(0,0,0,${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
function shade(x0, x1, a = 0.7) { const s = g.createLinearGradient(x0, 0, x1, 0); s.addColorStop(0, `rgba(8,9,14,${a})`); s.addColorStop(1, "rgba(8,9,14,0)"); g.fillStyle = s; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); }
function dots(bg, dc, t) { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = dc; for (let y = 30; y < H; y += 44) for (let x = 30; x < W; x += 44) { g.beginPath(); g.arc(x + Math.sin(t * 0.3 + y) * 0, y, 1.6, 0, Math.PI * 2); g.fill(); } }
function bars(x, y, n, color) { for (let i = 0; i < 4; i++) fillRR(x + i * 14, y - 10 - i * 7, 9, 10 + i * 7, 2, i < n ? color : "rgba(255,255,255,.22)"); }

// phone mock-up (2D), returns inner screen rect
function phone(x, y, w, h, bg = "#111216") {
  g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 50; g.shadowOffsetY = 20; fillRR(x, y, w, h, 46, "#050507"); g.restore();
  fillRR(x + 10, y + 10, w - 20, h - 20, 38, bg); fillRR(x + w / 2 - 50, y + 22, 100, 26, 13, "#050507");
  return { x: x + 10, y: y + 10, w: w - 20, h: h - 20 };
}
function bubble(x, y, s, sub, side, t, color, fg = "#fff", maxW = 560) {
  const k = back(t / 0.45); if (t <= 0) return 0;
  font(28, 600); let tw = g.measureText(s).width; if (sub) { font(20, 500); tw = Math.max(tw, g.measureText(sub).width); } const w = Math.min(maxW, tw + 48), hh = sub ? 98 : 66;
  g.save(); g.globalAlpha = clamp(t / 0.25); g.translate(x + (side > 0 ? 0 : -w), y); g.scale(k, k);
  fillRR(0, 0, w, hh, 22, color); text(s, 24, 43, fg, 28, 600);
  if (sub) text(sub, 24, 80, fg === "#fff" ? "rgba(255,255,255,.75)" : "#555", 20, 500);
  g.restore(); return hh;
}

// ---------------------------------------------------------------- scenes
const S = {};

S.open = (lt, d) => {
  g.drawImage(world.render("open", lt), 0, 0); vignette(0.6);
  chip("", "Visakhapatnam → Araku · 10:40 PM", lt - 0.4);
  const n = lt < 2.5 ? 4 : lt < 3.4 ? 3 : lt < 4.1 ? 2 : lt < 4.6 ? 1 : 0;
  g.save(); g.globalAlpha = clamp((lt - 0.8) / 0.4);
  fillRR(W - 330, 48, 266, 50, 25, "rgba(10,10,14,.7)"); bars(W - 306, 86, n, "#fff");
  text(n ? "4G" : "NO SIGNAL", W - 236, 82, n ? "#fff" : C.rose, 22, 800); g.restore();
  captions([[0.6, 4.2, "Sravani is taking the ghat road home."], [4.4, d, "After the third bend, her phone loses signal."]], lt);
};

S.problem = (lt, d) => {
  dots("#101013", "rgba(255,255,255,.09)", lt);
  chip("", "The problem", lt, true);
  headline(["Most safety apps", "stop working here."], 120, 330, 118, lt - 0.2, "#f2f2f2");
  ["No signal", "No free hands", "False alarms"].forEach((s, i) => {
    const t = lt - 2.2 - i * 0.55, k = back(t / 0.45); if (t <= 0) return;
    g.save(); g.translate(120 + i * 330, 640); g.scale(k, k); fillRR(0, 0, 300, 70, 35, i === 2 ? C.rose : "#26262b");
    text("✕  " + s.toUpperCase(), 150, 45, "#fff", 24, 800, BODY, "center"); g.restore();
  });
  captions([[0.4, d, "When she needs them most, most safety apps can't help."]], lt);
};

S.title = (lt, d) => {
  dots(C.paper, "rgba(0,0,0,.07)", lt);
  const k = out(lt / 0.9);
  g.save(); font(210, 900, DISPLAY); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.letterSpacing = `${lerp(30, 4, k)}px`;
  g.globalAlpha = k; g.fillStyle = C.ink; g.fillText("MOTHER:001", W / 2, 470); const tw0 = g.measureText("MOTHER:001").width; g.restore(); g.letterSpacing = "0px";
  const r = 22 * back((lt - 0.7) / 0.4); if (r > 0) { g.beginPath(); g.arc(W / 2 + tw0 / 2 + 34, 452, r, 0, Math.PI * 2); g.fillStyle = C.rose; g.fill(); }
  const words = ["Protect.", "Locate.", "Nurture.", "Empower."], cols = [C.rose, C.violet, C.teal, C.saffron];
  font(52, 700, DISPLAY); let total = words.reduce((s, w) => s + g.measureText(w).width + 30, -30), x = W / 2 - total / 2;
  words.forEach((w, i) => { const t = lt - 1.1 - i * 0.22, a = out(t / 0.4); font(52, 700, DISPLAY); const ww = g.measureText(w).width; if (a > 0) { g.save(); g.globalAlpha = a; text(w, x, 570 + (1 - a) * 24, cols[i], 52, 700, DISPLAY); g.restore(); } x += ww + 30; });
  const tabs = ["🛡  Shield", "🗺  Safe Map", "🤱  Mother", "📜  Yojana", "💬  Sakhi & Vault"];
  font(26, 600); const tw = tabs.map((s) => g.measureText(s).width + 56); x = W / 2 - (tw.reduce((a, b) => a + b, 0) + 18 * 4) / 2;
  tabs.forEach((s, i) => { const t = lt - 2.3 - i * 0.13, a = back(t / 0.4); if (t > 0) { g.save(); g.translate(x + tw[i] / 2, 700); g.scale(a, a); fillRR(-tw[i] / 2, -32, tw[i], 64, 32, "#fff"); g.strokeStyle = C.line; g.lineWidth = 2; rr(-tw[i] / 2, -32, tw[i], 64, 32); g.stroke(); text(s, 0, 9, C.ink, 26, 600, BODY, "center"); g.restore(); } x += tw[i] + 18; });
  captions([[0.5, d, "One app for safety, care and rights. In Telugu, Hindi and English."]], lt);
};

S.voice = (lt, d) => {
  g.drawImage(world.render("voice", lt), 0, 0); vignette(0.5);
  if (lt > 3.4) shade(0, 900, 0.75 * ramp(lt, 3.4, 4));
  chip("01", "Shield · Voice SOS", lt - 0.2);
  if (lt > 3.0 && lt < 6.2) { const p = world.project("girl", 1.75); bubble(p.x - 40, p.y + 10, "Kapadandi!", "కాపాడండి!  ·  “Save me!”", -1, lt - 3.05, C.rose); }
  headline(["One word.", "Five actions."], 110, 330, 104, lt - 4.0, "#fff");
  if (lt > 3.6) {
    const k = out((lt - 3.6) / 0.6), px = 1290 + (1 - k) * 500, s = phone(px, 150, 430, 820, "#16161b");
    text("SOS ACTIVE", s.x + 36, s.y + 110, C.rose, 22, 800); text("Sravani needs help", s.x + 36, s.y + 152, "#fff", 30, 700);
    const items = [["WhatsApp sent", "Amma, Anna, Priya"], ["SMS sent", "3 trusted contacts"], ["Calling 112", "Emergency response"], ["Recording", "Audio + video, saved"], ["Live location", "Streaming every 5 s"]];
    items.forEach(([a, b], i) => { const t = lt - 4.3 - i * 0.55; if (t <= 0) return; const y = s.y + 210 + i * 104; g.save(); g.globalAlpha = clamp(t / 0.3);
      fillRR(s.x + 24, y, s.w - 48, 86, 18, "#22222a"); tick(s.x + 70, y + 43, 22, t / 0.5, C.teal); text(a, s.x + 110, y + 38, "#fff", 25, 700); text(b, s.x + 110, y + 68, "#9a9aa3", 19, 500); g.restore(); });
  }
  captions([[0.4, 3.0, "Someone has been following her for two streets."], [3.1, 6.0, "She says one word in her own language."], [6.1, d, "MOTHER:001 does the rest, all at once."]], lt);
};

S.falsealarm = (lt, d) => {
  const real = lt >= 6, l2 = real ? lt - 6 : lt;
  g.drawImage(world.render(real ? "run" : "tv", l2), 0, 0); vignette(0.5); real ? shade(0, 980, 0.8) : shade(W, 940, 0.85);
  const X = real ? 110 : 1110;
  chip("01", "Shield · False-alarm filter", lt - 0.2);
  headline(real ? ["A real scream", "gets real help."] : ["A TV scream is", "not an emergency."], X, 250, real ? 84 : 68, l2 - 0.3, "#fff");
  const rows = real ? [["Sound", "Scream detected", true], ["Movement", "Running · phone shaken", true], ["Place & time", "Dark street · 10:52 PM", true]]
    : [["Sound", "Scream detected", true], ["Movement", "Phone still on the table", false], ["Place & time", "Home · 8:10 PM", false]];
  rows.forEach(([a, b, ok], i) => {
    const t = l2 - 1.4 - i * 0.6; if (t <= 0) return; const y = 440 + i * 104;
    g.save(); g.globalAlpha = clamp(t / 0.3); fillRR(X, y, 640, 86, 18, "rgba(30,30,36,.92)");
    ok ? tick(X + 50, y + 43, 24, t / 0.5, real ? C.rose : C.saffron) : cross(X + 50, y + 43, 24, t / 0.5, "#4a4a52");
    text(a.toUpperCase(), X + 95, y + 38, "#9a9aa3", 18, 800); text(b, X + 95, y + 70, "#fff", 26, 650); g.restore();
  });
  const vt = l2 - 3.6;
  if (vt > 0) {
    if (!real) { const k = back(vt / 0.4); g.save(); g.translate(X, 780); g.scale(k, k); fillRR(0, 0, 640, 84, 18, C.teal); text("SPEAKER AUDIO  ·  IGNORED", 320, 54, "#fff", 30, 850, BODY, "center"); g.restore(); }
    else {
      const n = Math.max(0, 10 - Math.floor(vt * 5)), done = vt > 2.1, cx = 210, cy = 840;
      g.save(); g.globalAlpha = clamp(vt / 0.3);
      g.lineWidth = 12; g.strokeStyle = "rgba(255,255,255,.15)"; g.beginPath(); g.arc(cx, cy, 70, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = C.rose; g.beginPath(); g.arc(cx, cy, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(vt / 2.1)); g.stroke();
      text(done ? "!" : String(n), cx, cy + 22, "#fff", 62, 850, BODY, "center");
      text(done ? "SOS SENT" : "Sending SOS…", 320, cy - 4, done ? C.rose : "#fff", 40, 850);
      text(done ? "2 of 3 signals agree" : "Cancel with your PIN", 320, cy + 38, "#9a9aa3", 24, 500); g.restore();
    }
  }
  captions(real ? [[0.3, d - 6, "A real scream, a running phone, a dark street: help is called."]] : [[0.3, 6, "A scream on the TV serial. The phone is still. She is at home."]], real ? l2 : lt);
};

S.walk = (lt, d) => {
  g.drawImage(world.render("walk", lt), 0, 0); vignette(0.5); shade(W, 1000, 0.85 * ramp(lt, 0.2, 0.8));
  if (lt > 6.6) { g.fillStyle = `rgba(0,0,0,${0.35 * ramp(lt, 6.6, 7.4)})`; g.fillRect(0, 0, W, H); }
  chip("01", "Shield · Walk With Me", lt - 0.2);
  headline(["She never", "walks alone."], 110, 800, 96, lt - 0.4, "#fff");
  const msgs = [[0.6, "AI", "Inka entha dooram, Sravani?", "“How far now?”"], [2.2, "ME", "Five minutes. Almost there."], [3.8, "AI", "The street ahead is well lit. Keep going."], [6.0, "AI", "Sravani?"], [7.0, "AI", "Are you okay? Say “I'm fine”."]];
  let y = 170; const vis = msgs.filter((m) => lt > m[0]); const shift = Math.max(0, vis.length - 4) * 0;
  vis.forEach(([t0, who, s, sub]) => { const ai = who === "AI"; const h = bubble(ai ? 1120 : W - 90, y - shift, s, sub, ai ? 1 : -1, lt - t0, ai ? "#2a2a33" : C.violet); y += h + 22; });
  if (lt > 8.0) { const k = back((lt - 8.0) / 0.4); g.save(); g.translate(1120, y + 10); g.scale(k, k); fillRR(0, 0, 640, 76, 18, C.rose); text("No reply · 2 check-ins missed", 26, 48, "#fff", 27, 800); g.restore(); }
  if (lt > 8.8) text("Alerting family  →", 1120, y + 140, "#fff", 30, 800);
  if (lt > 0.3) { g.save(); g.globalAlpha = clamp((lt - 0.3) / 0.4); fillRR(1120, 92, 330, 50, 25, "rgba(122,92,255,.25)"); text("● AI escort call · Telugu", 1144, 125, "#cbbcff", 21, 700); g.restore(); }
  captions([[0.4, 5.6, "An AI voice walks her home, talking in Telugu like a friend on a call."], [5.8, d, "The moment she goes quiet, it notices."]], lt);
};

S.map = (lt, d) => {
  g.fillStyle = "#0d1017"; g.fillRect(0, 0, W, H);
  g.save(); const mx = 760, my = 0; g.translate(mx, my);
  // sea (Bay of Bengal) and coastline
  g.fillStyle = "#0f1c2e"; g.beginPath(); g.moveTo(1160, 0); for (let y = 0; y <= H; y += 20) g.lineTo(780 + 90 * Math.sin(y / 260) + y * 0.18, y); g.lineTo(1160, H); g.closePath(); g.fill();
  g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1;
  for (let i = 0; i < 22; i++) { g.beginPath(); g.moveTo(0, i * 52 + 10); g.lineTo(900, i * 52 - 120 + Math.sin(i) * 40); g.stroke(); }
  for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 60, 0); g.lineTo(i * 60 + 90 + Math.cos(i) * 50, H); g.stroke(); }
  g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 6; [[[40, 900], [300, 640], [560, 520], [800, 300]], [[120, 120], [380, 420], [460, 760], [700, 1000]]].forEach((r) => { g.beginPath(); g.moveTo(...r[0]); r.slice(1).forEach((p) => g.lineTo(...p)); g.stroke(); });
  // heat blobs (recent reports)
  [[300, 610, 120, 0.7], [520, 560, 90, 0.5], [210, 360, 80, 0.25]].forEach(([x, y, r, a], i) => { const k = ramp(lt, 1 + i * 0.3, 2 + i * 0.3); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,61,110,${a * k})`); gr.addColorStop(1, "rgba(255,61,110,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
  // route + moving dot
  const route = [[90, 860], [230, 700], [330, 620], [470, 560], [620, 420]], prog = clamp(lt / 6.5);
  g.strokeStyle = "rgba(255,255,255,.5)"; g.setLineDash([10, 10]); g.lineWidth = 4; g.beginPath(); g.moveTo(...route[0]); route.slice(1).forEach((p) => g.lineTo(...p)); g.stroke(); g.setLineDash([]);
  const L = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1])), tot = L.reduce((a, b) => a + b, 0); let rem = prog * 0.45 * tot, pos = route[0];
  for (let i = 0; i < L.length; i++) { if (rem <= L[i]) { const k = rem / L[i]; pos = [lerp(route[i][0], route[i + 1][0], k), lerp(route[i][1], route[i + 1][1], k)]; break; } rem -= L[i]; }
  const pins = [[560, 760, "P", "Police station", C.violet, 0.8], [150, 470, "OSC", "Sakhi One Stop Centre", C.teal, 1.1], [470, 300, "+", "24×7 pharmacy", C.teal, 1.4], [760, 820, "S", "Night shelter", C.saffron, 1.7]];
  pins.forEach(([x, y, l, name, col, t0]) => { const k = back((lt - t0) / 0.4); if (k <= 0) return; g.save(); g.translate(x, y); g.scale(k, k); g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fillStyle = col; g.fill(); text(l, 0, 8, "#fff", l.length > 1 ? 15 : 22, 850, BODY, "center"); text(name, 36, 8, "rgba(255,255,255,.8)", 19, 600); g.restore(); });
  if (lt > 5.2) { const k = out((lt - 5.2) / 0.6); g.strokeStyle = C.violet; g.lineWidth = 4; g.beginPath(); g.moveTo(...pos); g.lineTo(lerp(pos[0], 560, k), lerp(pos[1], 760, k)); g.stroke(); if (k > 0.9) { fillRR(400, 670, 300, 48, 12, "rgba(122,92,255,.9)"); text("Nearest help · 650 m", 550, 702, "#fff", 21, 750, BODY, "center"); } }
  const pr = 18 + 10 * Math.sin(lt * 5); g.beginPath(); g.arc(...pos, pr + 14, 0, Math.PI * 2); g.fillStyle = "rgba(255,61,110,.18)"; g.fill(); g.beginPath(); g.arc(...pos, 14, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill(); g.beginPath(); g.arc(...pos, 9, 0, Math.PI * 2); g.fillStyle = C.rose; g.fill();
  g.restore();
  shade(0, 900, 0.95);
  chip("02", "Safe Map · Am I safe here?", lt - 0.2);
  const score = Math.round(lerp(82, 31, ramp(lt, 1.6, 4.6))), col = score > 65 ? C.teal : score > 45 ? C.saffron : C.rose;
  g.lineCap = "round"; g.lineWidth = 26; g.strokeStyle = "rgba(255,255,255,.1)"; g.beginPath(); g.arc(330, 520, 190, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
  g.strokeStyle = col; g.beginPath(); g.arc(330, 520, 190, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * (score / 100) * out(lt / 0.8)); g.stroke(); g.lineCap = "butt";
  text(String(score), 330, 560, "#fff", 130, 850, DISPLAY, "center"); text("SAFETY SCORE", 330, 620, "#9a9aa3", 22, 800, BODY, "center");
  const facts = [["11:05 PM", 2.0], ["3 recent reports nearby", 2.7], ["1.1 km from the nearest police station", 3.4]];
  facts.forEach(([s, t0], i) => { if (lt > t0) { g.save(); g.globalAlpha = clamp((lt - t0) / 0.3); text("↓  " + s, 140, 750 + i * 46, "#d8d8dc", 25, 600); g.restore(); } });
  if (lt > 4.8) { const k = back((lt - 4.8) / 0.4); g.save(); g.translate(140, 890); g.scale(k, k); fillRR(0, 0, 470, 64, 16, C.rose); text("Red zone · check-ins every 3 min", 22, 42, "#fff", 24, 800); g.restore(); }
  captions([[0.4, d, "Late night, recent reports, far from help: the score turns red and check-ins begin."]], lt);
};

S.escalate = (lt, d) => {
  dots(C.paper, "rgba(0,0,0,.06)", lt);
  chip("01", "Shield · No SOS gets lost", lt - 0.2, false);
  headline(["Nobody answers?", "It keeps going."], 110, 240, 74, lt - 0.2, C.ink);
  const timer = Math.floor(ramp(lt, 1.0, 2.8) * 120), mm = Math.floor(timer / 60), ss = String(timer % 60).padStart(2, "0");
  const rows = [["1", "Amma", lt < 2.9 ? `Ringing…  ${mm}:${ss}` : "No answer in 2 min", lt < 2.9 ? "wait" : "no", 0.8], ["2", "Anna", lt < 3.9 ? (lt < 3.1 ? "" : "Alert sent…") : "“I'm on it”  ✓", lt < 3.9 ? "wait" : "ok", 3.0], ["3", "112", lt < 3.9 ? "" : "On standby with the summary", "idle", 3.0]];
  rows.forEach(([n, who, st, state, t0], i) => {
    const t = lt - t0; if (t <= 0) return; const y = 440 + i * 130;
    g.save(); g.globalAlpha = clamp(t / 0.3); fillRR(110, y, 720, 108, 22, "#fff"); g.strokeStyle = state === "ok" ? C.teal : state === "no" ? C.rose : C.line; g.lineWidth = 3; rr(110, y, 720, 108, 22); g.stroke();
    g.beginPath(); g.arc(170, y + 54, 30, 0, Math.PI * 2); g.fillStyle = "#1b1b1f"; g.fill(); text(n, 170, y + 64, "#fff", 28, 850, BODY, "center");
    text(who, 225, y + 50, C.ink, 32, 800); text(st, 225, y + 86, state === "no" ? C.rose : state === "ok" ? "#0e8a73" : "#6b6b72", 23, 650);
    if (state === "ok") tick(780, y + 54, 24, (lt - 3.9) / 0.5, C.teal); if (state === "no") cross(780, y + 54, 24, (lt - 2.9) / 0.4, C.rose);
    g.restore(); if (i < 2) { g.fillStyle = "#b9b7ae"; g.fillRect(168, y + 108, 4, 22); }
  });
  // AI incident summary
  const ct = lt - 1.6;
  if (ct > 0) {
    const k = out(ct / 0.6), x = 1040 + (1 - k) * 200, y = 190;
    g.save(); g.globalAlpha = k; g.shadowColor = "rgba(0,0,0,.12)"; g.shadowBlur = 40; g.shadowOffsetY = 14; fillRR(x, y, 780, 760, 26, "#16161b"); g.restore();
    text("AI INCIDENT SUMMARY", x + 48, y + 72, C.rose, 22, 850); text("auto-written for responders · demo data", x + 48, y + 106, "#8a8a92", 19, 500);
    const L = [["Who", "Sravani K., 21"], ["Where", "Siripuram, Visakhapatnam · off route by 300 m"], ["When", "SOS at 10:52 PM · 2 check-ins missed"], ["Heard", "Scream, running footsteps"], ["Last seen", "Walking north, near the 24×7 pharmacy"], ["Shared with", "Anna (responding), 112"]];
    let tt = ct - 0.5;
    L.forEach(([a, b], i) => { const yy = y + 190 + i * 92; if (tt <= 0) return; text(a.toUpperCase(), x + 48, yy, "#8a8a92", 18, 800); text(type(b, tt, 46), x + 48, yy + 38, "#fff", 28, 600); tt -= b.length / 46 + 0.15; });
  }
  captions([[0.4, d, "If Amma doesn't answer, it goes to Anna, then 112, with a summary police can act on."]], lt);
};

S.zero = (lt, d) => {
  g.drawImage(world.render("zero", lt), 0, 0); vignette(0.55); shade(0, 820, 0.75);
  chip("01", "Shield · Zero-signal mode", lt - 0.2);
  headline(["No signal.", "Still protected."], 110, 260, 92, lt - 0.3, "#fff");
  const layers = [["Arrival timer", "No check-in by 11:20 PM → contacts alerted"], ["Offline compass", "GPS points to the nearest staffed help"], ["SMS retries", lt < 4.6 ? "140-character SOS · retry " + Math.min(3, 1 + Math.floor(Math.max(0, lt - 2.6) / 0.6)) + " …" : "1 bar found · SMS SENT ✓"], ["Bluetooth relay", "Hops to nearby phones until one has signal"], ["Check-post QR pass", "Staff scan her trip details offline"]];
  layers.forEach(([a, b], i) => { const t0 = 1.0 + i * 0.45; if (lt <= t0) return; const y = 440 + i * 86; g.save(); g.globalAlpha = clamp((lt - t0) / 0.3);
    fillRR(110, y, 660, 72, 16, i === 2 && lt > 4.6 ? "rgba(24,179,155,.9)" : "rgba(26,28,36,.88)"); text(String(i + 1), 146, y + 47, C.saffron, 28, 850, BODY, "center");
    text(a, 182, y + 32, "#fff", 24, 750); text(b, 182, y + 60, "rgba(255,255,255,.72)", 19, 500); g.restore(); });
  if (lt > 0.8) { // offline compass
    const k = out((lt - 0.8) / 0.6), cx = W - 300, cy = 640, R = 170;
    g.save(); g.globalAlpha = k; g.beginPath(); g.arc(cx, cy, R + 30, 0, Math.PI * 2); g.fillStyle = "rgba(12,14,20,.85)"; g.fill();
    g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    ["N", "E", "S", "W"].forEach((l, i) => text(l, cx + Math.sin((i * Math.PI) / 2) * (R - 28), cy - Math.cos((i * Math.PI) / 2) * (R - 28) + 9, "#9a9aa3", 24, 800, BODY, "center"));
    const ang = 0.72 + Math.sin(lt * 3) * 0.3 * Math.exp(-(lt - 1) * 1.2);
    g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = C.saffron; g.beginPath(); g.moveTo(0, -R + 40); g.lineTo(20, 10); g.lineTo(-20, 10); g.closePath(); g.fill(); g.fillStyle = "#555"; g.beginPath(); g.moveTo(0, R - 60); g.lineTo(16, 10); g.lineTo(-16, 10); g.closePath(); g.fill(); g.restore();
    g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
    text("FOREST CHECK POST", cx, cy + R + 80, "#fff", 26, 850, BODY, "center"); text("1.2 km  ·  staffed 24×7  ·  GPS only", cx, cy + R + 116, "#c9c9cf", 22, 600, BODY, "center");
    g.restore();
  }
  captions([[0.4, d, "No internet. GPS still works: the compass points to help and the SMS keeps trying."]], lt);
};

S.montage = (lt, d) => {
  dots(C.paper, "rgba(0,0,0,.06)", lt);
  headline(["Used every day.", "Ready on the worst day."], 110, 220, 84, lt - 0.1, C.ink);
  const cards = [
    ["MOTHER", C.rose, "Baby not feeding?", "Danger sign", "Call 108 now"],
    ["MOTHER", C.teal, "Penta-2 vaccine", "Due Friday", "Anganwadi, 10 AM"],
    ["YOJANA", C.saffron, "PMMVY benefit", "You're eligible", "2 documents missing"],
    ["SAKHI", C.violet, "“I'm from CBI, pay to stop your arrest”", "This is a scam", "Call 1930"],
    ["VAULT", "#1b1b1f", "1 2 3 4 +", "= hidden vault", "Looks like a calculator"],
  ];
  cards.forEach(([tag, col, a, b, c], i) => {
    const t = lt - 0.9 - i * 0.45; if (t <= 0) return; const k = back(t / 0.5), x = 110 + i * 346, y = 420 + (1 - k) * 120;
    g.save(); g.globalAlpha = clamp(t / 0.3); g.shadowColor = "rgba(0,0,0,.1)"; g.shadowBlur = 30; g.shadowOffsetY = 10; fillRR(x, y, 320, 440, 26, "#fff"); g.restore();
    g.save(); g.globalAlpha = clamp(t / 0.3);
    fillRR(x + 28, y + 30, 120, 36, 18, col); text(tag, x + 88, y + 55, "#fff", 17, 850, BODY, "center");
    font(30, 750); const words = a.split(" "); let line = "", ly = y + 130;
    words.forEach((w) => { if (g.measureText(line + w).width > 260) { text(line, x + 28, ly, C.ink, 30, 750); line = ""; ly += 40; } line += w + " "; }); text(line, x + 28, ly, C.ink, 30, 750);
    text(b, x + 28, y + 320, col === "#1b1b1f" ? C.ink : col, 28, 850); fillRR(x + 28, y + 350, 264, 58, 14, "#f1f0ec"); text(c, x + 160, y + 387, C.ink, 22, 700, BODY, "center");
    g.restore();
  });
  captions([[0.4, d, "Care for mother and baby, schemes, rights and scam checks keep it in her hand every day."]], lt);
};

S.end = (lt, d) => {
  g.drawImage(world.render("end", Math.min(lt, 4.2)), 0, 0); vignette(0.5);
  if (lt > 1.3 && lt < 3.4) { const k = back((lt - 1.3) / 0.45) * clamp((3.4 - lt) / 0.3); g.save(); g.translate(W / 2, 110); g.scale(k, k); fillRR(-360, -40, 720, 80, 40, "rgba(255,255,255,.95)"); tick(-310, 0, 22, (lt - 1.4) / 0.4, C.teal); text("Reached home safely · sent to Amma, Anna", -270, 9, C.ink, 25, 700); g.restore(); }
  captions([[0.3, 3.2, "Sravani is home."]], lt);
  const k = ramp(lt, 3.0, 3.8);
  if (k > 0) {
    g.fillStyle = `rgba(10,10,13,${0.88 * k})`; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = k; font(170, 900, DISPLAY); g.textAlign = "center"; g.letterSpacing = "4px"; g.fillStyle = "#fff"; g.fillText("MOTHER:001", W / 2, 520); const tw1 = g.measureText("MOTHER:001").width; g.letterSpacing = "0px";
    g.beginPath(); g.arc(W / 2 + tw1 / 2 + 30, 506, 18, 0, Math.PI * 2); g.fillStyle = C.rose; g.fill();
    text("Protect.  Locate.  Nurture.  Empower.", W / 2, 610, "#e6e6ea", 44, 650, DISPLAY, "center");
    text("AI for Bharat  ·  Visakhapatnam pilot", W / 2, 700, "#8a8a92", 24, 600, BODY, "center"); g.restore();
  }
};


// ---------------------------------------------------------------- full-film scenes
function wrap(s, x, y, maxW, size, weight, color, lh = 1.3, fam = BODY, maxLines = 3) {
  font(size, weight, fam); const words = s.split(" "); let line = "", n = 0;
  for (const w of words) { const test = line ? line + " " + w : w; if (g.measureText(test).width > maxW && line) { if (n === maxLines - 1) { line += "…"; break; } text(line, x, y + n * size * lh, color, size, weight, fam); n++; line = w; } else line = test; }
  if (line) text(line, x, y + n * size * lh, color, size, weight, fam); return n + 1;
}
// a grid of feature cards: [tag colour, title, what it is, why it's here, status]
function grid(cards, lt, cols = 4, top = 330) {
  const gap = 24, cw = (W - 220 - gap * (cols - 1)) / cols, rows = Math.ceil(cards.length / cols), ch = rows > 1 ? 300 : 360;
  cards.forEach(([col, title, what, why, status], i) => {
    const t = lt - 0.9 - i * 0.32; if (t <= 0) return; const k = back(t / 0.5), x = 110 + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap) + (1 - k) * 60;
    g.save(); g.globalAlpha = clamp(t / 0.3); g.shadowColor = "rgba(0,0,0,.08)"; g.shadowBlur = 24; g.shadowOffsetY = 8; fillRR(x, y, cw, ch, 22, "#fff"); g.restore();
    g.save(); g.globalAlpha = clamp(t / 0.3); fillRR(x, y, 8, ch, 4, col);
    const st = { now: ["WORKS TODAY", "#1e6b31", "#e3f3e6"], demo: ["IN THE DEMO", "#8a5a00", "#fdf0d8"], plan: ["PLANNED", "#2a4f8a", "#e7eef9"] }[status || "plan"];
    font(14, 800); const sw = g.measureText(st[0]).width + 20; fillRR(x + cw - sw - 18, y + 18, sw, 26, 6, st[2]); text(st[0], x + cw - 18 - sw / 2, y + 36, st[1], 14, 800, BODY, "center");
    wrap(title, x + 30, y + 80, cw - 60, 27, 800, C.ink, 1.15, BODY, 2);
    wrap(what, x + 30, y + 150, cw - 60, 19, 500, "#3a3a40", 1.35, BODY, 3);
    text("WHY", x + 30, y + ch - 64, col === "#1b1b1f" ? "#555" : col, 14, 850); wrap(why, x + 30, y + ch - 40, cw - 60, 18, 600, "#55555c", 1.3, BODY, 2);
    g.restore();
  });
}
function gridScene(num, label, title, cards, cap, cols = 4) {
  return (lt, d) => { dots(C.paper, "rgba(0,0,0,.06)", lt); chip(num, label, lt - 0.1, false); headline(title, 110, 215, 64, lt - 0.1, C.ink, C.rose, 0.1); grid(cards, lt, cols, title.length > 1 ? 330 : 280); captions([[0.4, d, cap]], lt); };
}
const IMG = {};
function shot(name, x, y, w) { const im = IMG[name]; if (!im) return; const h = (w * im.height) / im.width; const s = phone(x, y, w + 20, h + 20, "#000"); g.save(); rr(s.x, s.y, s.w, s.h, 36); g.clip(); g.drawImage(im, s.x, s.y, s.w, s.h); g.restore(); }

S.today = (lt, d) => {
  dots("#101013", "rgba(255,255,255,.07)", lt);
  chip("✓", "Already working in the prototype", lt - 0.1);
  headline(["Working", "today."], 110, 300, 96, lt - 0.1, "#fff", C.teal);
  const list = ["Hold-to-SOS button", "Voice SOS: “Help me”", "Silent decoy PIN", "Scream & gunshot detection", "AI safety journal", "Crowd safety heatmap", "AI support assistant", "n8n alert automation"];
  list.forEach((s2, i) => { const t = lt - 1.2 - i * 0.22; if (t <= 0) return; g.save(); g.globalAlpha = clamp(t / 0.3); tick(130, 476 + i * 58, 15, t / 0.4, C.teal); text(s2, 160, 485 + i * 58, "#e8e8ec", 26, 600); g.restore(); });
  [["home", 0.6], ["microjournal", 1.0], ["assistant", 1.4]].forEach(([n, t0], i) => { const k = out((lt - t0) / 0.7); if (k <= 0) return; g.save(); g.globalAlpha = k; shot(n, 720 + i * 390, 120 + (1 - k) * 80 + (i === 1 ? -20 : 20), 330); g.restore(); });
  ["Home", "Safety journal", "Assistant"].forEach((s2, i) => { if (lt > 1.6) text(s2, 720 + i * 390 + 175, 925 + (i === 1 ? -40 : 0), "#9a9aa3", 20, 700, BODY, "center"); });
  captions([[0.4, d, "Real screens from the MOTHER:001 prototype."]], lt);
};

S.fakecall = (lt, d) => {
  g.drawImage(world.render("busstop", lt), 0, 0); vignette(0.5);
  chip("01", "Shield · Fake incoming call", lt - 0.2);
  headline(["A polite", "way out."], 110, 300, 96, lt - 0.3, "#fff");
  if (lt > 2.5) { const k = out((lt - 2.5) / 0.5) * clamp((d - lt) / 0.3), s2 = (g.save(), g.globalAlpha = k, phone(1430, 160 + (1 - k) * 60, 360, 720, "#1d2a24"));
    text("Incoming call", s2.x + s2.w / 2, s2.y + 150, "rgba(255,255,255,.7)", 22, 600, BODY, "center"); text("Amma", s2.x + s2.w / 2, s2.y + 210, "#fff", 52, 800, BODY, "center");
    text(lt < 3.4 ? "mobile · ringing…" : "00:0" + Math.min(9, Math.floor(lt - 3.4)), s2.x + s2.w / 2, s2.y + 252, "rgba(255,255,255,.7)", 20, 500, BODY, "center");
    [[-1, "#e5484d", "✕"], [1, C.teal, "✓"]].forEach(([sd, c, l]) => { g.beginPath(); g.arc(s2.x + s2.w / 2 + sd * 80, s2.y + s2.h - 120, 40, 0, Math.PI * 2); g.fillStyle = c; g.fill(); text(l, s2.x + s2.w / 2 + sd * 80, s2.y + s2.h - 108, "#fff", 32, 800, BODY, "center"); });
    g.restore(); }
  captions([[0.3, 2.5, "A stranger at the bus stop won't stop asking questions."], [2.5, d, "One tap: “Amma” calls with a real Telugu voice. She answers and walks away."]], lt);
};

S.codeword = (lt, d) => {
  g.drawImage(world.render("busstop", 6 + lt), 0, 0); vignette(0.5);
  chip("01", "Shield · Code-word SOS", lt - 0.2);
  headline(["Help, without", "him knowing."], 110, 300, 92, lt - 0.3, "#fff");
  if (lt > 1.2 && lt < 5.5) { const p = world.project("girl", 1.8); bubble(p.x + 50, p.y - 70, "Amma, perugu teesukuravali.", "“Mom, I'll bring curd.”", 1, lt - 1.2, "#2a2a33"); }
  if (lt > 3.0) { const k = back((lt - 3.0) / 0.45); g.save(); g.translate(110, 560); g.scale(k, k); fillRR(0, 0, 660, 200, 22, "rgba(16,16,20,.9)");
    text("CODE WORD HEARD", 34, 52, C.rose, 20, 850); tick(54, 104, 18, (lt - 3.2) / 0.4, C.teal); text("Silent SOS sent to Anna and 112", 86, 112, "#fff", 26, 700);
    tick(54, 158, 18, (lt - 3.6) / 0.4, C.teal); text("Live location shared · nothing shown on screen", 86, 166, "#fff", 24, 600); g.restore(); }
  captions([[0.3, d, "Her everyday sentence is the secret alarm. The man hears nothing unusual."]], lt);
};

S.cab = (lt, d) => {
  g.drawImage(world.render("cab", lt), 0, 0); vignette(0.5); shade(0, 860, 0.8);
  chip("02", "Safe Map · Cab & auto watch", lt - 0.2);
  headline(["Know the", "vehicle."], 110, 300, 96, lt - 0.3, "#fff");
  const p = world.projectObj("plate");
  if (lt > 0.8 && lt < 4.2) { const k = out((lt - 0.8) / 0.4), w = 210, h = 90; g.save(); g.strokeStyle = C.saffron; g.lineWidth = 4; g.globalAlpha = k; g.strokeRect(p.x - w / 2, p.y - h / 2, w, h);
    const sy = p.y - h / 2 + ((lt * 1.6) % 1) * h; g.fillStyle = "rgba(255,176,32,.35)"; g.fillRect(p.x - w / 2, sy, w, 4);
    fillRR(p.x - w / 2, p.y + h / 2 + 10, w, 40, 8, C.saffron); text(lt > 1.8 ? "AP 31 TX 4417" : "Reading…", p.x, p.y + h / 2 + 38, "#111", 22, 850, BODY, "center"); g.restore(); }
  const rows = [[1.9, "Plate read: AP 31 TX 4417", C.teal], [2.6, "Trip shared with Anna · ETA 11:18 PM", C.teal], [4.4, "Off route by 300 m · stopped 2 min", C.rose], [5.2, "Check-in sent: “Are you okay?”", C.saffron]];
  rows.forEach(([t0, s2, c], i) => { if (lt <= t0) return; const y = 470 + i * 84; g.save(); g.globalAlpha = clamp((lt - t0) / 0.3); fillRR(110, y, 640, 68, 16, "rgba(20,20,26,.9)"); g.beginPath(); g.arc(146, y + 34, 10, 0, Math.PI * 2); g.fillStyle = c; g.fill(); text(s2, 172, y + 43, "#fff", 25, 650); g.restore(); });
  captions([[0.3, 4.3, "She scans the number plate; her trip and route are shared."], [4.3, d, "If the auto leaves the route or stops too long, the app steps in."]], lt);
};

S.mother = (lt, d) => {
  g.drawImage(world.render("mother", lt), 0, 0); vignette(0.45); shade(W, 960, 0.85);
  chip("03", "Mother · MatruKavach danger-sign check", lt - 0.2);
  headline(["Is this", "urgent?"], 1040, 200, 80, lt - 0.3, "#fff");
  if (lt > 1.0) bubble(1040, 360, "Baby is not feeding since morning.", "voice · Telugu", 1, lt - 1.0, C.violet);
  const signs = [["Not feeding for 6+ hours", true], ["Fever / feels very hot", true], ["Fits or stiff body", false], ["Breathing fast", false]];
  signs.forEach(([s2, on], i) => { const t = lt - 2.4 - i * 0.35; if (t <= 0) return; const y = 500 + i * 70; g.save(); g.globalAlpha = clamp(t / 0.3); fillRR(1040, y, 700, 58, 14, "rgba(26,26,32,.9)"); on ? tick(1074, y + 29, 16, t / 0.4, C.rose) : cross(1074, y + 29, 16, t / 0.4, "#4a4a52"); text(s2, 1104, y + 38, "#fff", 23, 600); g.restore(); });
  if (lt > 4.6) { const k = back((lt - 4.6) / 0.45); g.save(); g.translate(1040, 800); g.scale(k, k); fillRR(0, 0, 700, 150, 22, C.rose); text("DANGER SIGN · see a doctor now", 30, 52, "#fff", 28, 850); fillRR(30, 74, 300, 54, 27, "#fff"); text(lt > 6.2 ? "✓ 108 called" : "Call 108", 180, 110, C.rose, 24, 850, BODY, "center"); text("Nearest 24×7 PHC · 2.1 km", 350, 110, "rgba(255,255,255,.9)", 21, 600); g.restore(); }
  captions([[0.3, 5.5, "Lakshmi describes what worries her, in her own words."], [5.5, d, "The app doesn't diagnose. It says when it can't wait, and calls 108."]], lt);
};

S.yojana = (lt, d) => {
  dots(C.paper, "rgba(0,0,0,.06)", lt); chip("04", "Yojana · Scheme finder", lt - 0.1, false);
  headline(["Benefits she", "already has."], 110, 215, 74, lt - 0.1, C.ink, C.saffron);
  const qs = [["Are you pregnant?", "Yes, 5th month"], ["Do you have a daughter?", "Yes, age 4"], ["Family income?", "Below ₹2 lakh / year"]];
  qs.forEach(([q, a], i) => { const t = lt - 0.9 - i * 0.7; if (t <= 0) return; const y = 380 + i * 150; bubble(110, y, q, null, 1, t, "#fff", C.ink); bubble(760, y + 72, a, null, -1, t - 0.35, C.saffron); });
  const sch = [["PMMVY maternity benefit", "Eligible"], ["Janani Suraksha Yojana", "Eligible"], ["Sukanya Samriddhi (daughter)", "Eligible"], ["NALSA free legal aid", "If needed"]];
  const t0 = lt - 3.0; if (t0 > 0) { const k = out(t0 / 0.5); g.save(); g.globalAlpha = k; fillRR(980 + (1 - k) * 80, 300, 830, 640, 26, "#fff"); g.restore(); }
  sch.forEach(([n, st], i) => { const t = lt - 3.4 - i * 0.3; if (t <= 0) return; const y = 360 + i * 84; g.save(); g.globalAlpha = clamp(t / 0.3); tick(1030, y + 20, 18, t / 0.4, C.teal); text(n, 1064, y + 30, C.ink, 27, 750); text(st, 1760, y + 30, "#0e8a73", 21, 750, BODY, "right"); g.restore(); });
  if (lt > 5.0) { g.save(); g.globalAlpha = clamp((lt - 5) / 0.3); text("DOCUMENTS FOR PMMVY", 1030, 720, C.muted, 18, 850);
    [["Aadhaar", true], ["MCP card", true], ["Bank passbook", false], ["LMP date proof", false]].forEach(([n, ok], i) => { const x = 1030 + (i % 2) * 380, y = 770 + Math.floor(i / 2) * 60; ok ? tick(x + 14, y - 8, 14, (lt - 5.2) / 0.4, C.teal) : cross(x + 14, y - 8, 14, (lt - 5.2) / 0.4, C.rose); text(n + (ok ? "" : " · missing"), x + 40, y, ok ? C.ink : C.rose, 22, 650); });
    if (lt > 6.4) { fillRR(1030, 880, 330, 46, 23, C.ink); text("Fill form · తెలుగు / English", 1195, 911, "#fff", 19, 750, BODY, "center"); } g.restore(); }
  captions([[0.4, d, "Three questions, and she sees every scheme she qualifies for and what papers to bring."]], lt);
};

S.vault = (lt, d) => {
  dots("#101013", "rgba(255,255,255,.06)", lt); chip("05", "Sakhi & Vault · Hidden in plain sight", lt - 0.1);
  headline(["It looks like", "a calculator."], 110, 300, 92, lt - 0.1, "#fff", C.violet);
  const open = lt > 3.2, s2 = phone(1240, 110, 440, 880, open ? "#141420" : "#1c1c1c");
  if (!open) {
    const typed = "1234+".slice(0, Math.max(0, Math.floor((lt - 1.0) * 3))) + (lt > 2.8 ? "=" : "");
    text(typed || "0", s2.x + s2.w - 40, s2.y + 260, "#fff", 76, 300, BODY, "right");
    const keys = ["C", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];
    keys.forEach((k2, i) => { const x = s2.x + 30 + (i % 4) * 100, y = s2.y + 330 + Math.floor(i / 4) * 100; g.beginPath(); g.arc(x + 40, y + 40, 40, 0, Math.PI * 2); g.fillStyle = i % 4 === 3 ? "#ff9f0a" : i < 3 ? "#a5a5a5" : "#333"; g.fill(); text(k2, x + 40, y + 52, i < 3 ? "#000" : "#fff", 30, 500, BODY, "center"); });
  } else {
    text("Vault", s2.x + 36, s2.y + 120, "#fff", 40, 800);
    const items = [["Voice journal · 12 Nov", "SHA-256 · 9f2c…e81a"], ["SOS recording · 10:52 PM", "SHA-256 · 41bd…07c3"], ["MCP card scan", "Encrypted on phone"], ["PMMVY form (draft)", "Encrypted on phone"]];
    items.forEach(([a, b], i) => { const t = lt - 3.4 - i * 0.25; if (t <= 0) return; const y = s2.y + 170 + i * 110; g.save(); g.globalAlpha = clamp(t / 0.3); fillRR(s2.x + 24, y, s2.w - 48, 92, 16, "#22222e"); text(a, s2.x + 48, y + 40, "#fff", 23, 700); text(b, s2.x + 48, y + 72, "#a99cff", 18, 600); g.restore(); });
    if (lt > 5.0) { fillRR(s2.x + 24, s2.y + 640, s2.w - 48, 64, 32, C.violet); text("Export court-ready dossier", s2.x + s2.w / 2, s2.y + 680, "#fff", 22, 800, BODY, "center"); }
  }
  const pts = [[1.4, "Real PIN opens the hidden vault"], [2.2, "Duress PIN shows harmless data and silently alerts"], [3.6, "Every file gets a tamper-proof fingerprint"], [4.6, "Export as one dossier for court (BSA 2023, §63)"]];
  pts.forEach(([t0, s3], i) => { if (lt <= t0) return; g.save(); g.globalAlpha = clamp((lt - t0) / 0.3); tick(130, 552 + i * 70, 15, (lt - t0) / 0.4, C.violet); text(s3, 160, 561 + i * 70, "#e8e8ec", 26, 600); g.restore(); });
  captions([[0.4, d, "For women facing abuse at home, a safety app that can be found is a danger in itself."]], lt);
};

S.sakhi = (lt, d) => {
  dots(C.paper, "rgba(0,0,0,.06)", lt); chip("05", "Sakhi · Answers with sources", lt - 0.1, false);
  headline(["Rights,", "explained."], 110, 215, 80, lt - 0.1, C.ink, C.violet);
  bubble(W - 110, 300, "My husband hits me. What can I do?", null, -1, lt - 0.8, C.violet);
  if (lt > 1.8) { const k = out((lt - 1.8) / 0.5); g.save(); g.globalAlpha = k; fillRR(110, 410, 1100, 330, 26, "#fff");
    wrap(type("You can ask a magistrate for a Protection Order. A Protection Officer can help you apply, and legal aid is free. You can also call 181 any time.", lt - 2.1, 60), 150, 480, 1020, 29, 600, C.ink, 1.4, BODY, 4);
    if (lt > 4.4) { fillRR(150, 640, 520, 52, 12, "#efeafe"); text("Source · PWDVA 2005, Sections 12 & 18", 410, 674, C.violet, 20, 750, BODY, "center"); }
    g.restore(); }
  if (lt > 5.0) { const k = back((lt - 5.0) / 0.45); g.save(); g.translate(1280, 410); g.scale(k, k); fillRR(0, 0, 530, 330, 26, C.ink); text("DRAFT COMPLAINT", 34, 56, C.saffron, 18, 850);
    wrap(type("To the Protection Officer, Visakhapatnam. I, Lakshmi R., wish to report repeated violence at home since March 2026…", lt - 5.3, 50), 34, 104, 460, 22, 500, "#fff", 1.45, BODY, 6);
    text("తెలుగు · English", 34, 300, "rgba(255,255,255,.6)", 18, 700); g.restore(); }
  captions([[0.4, d, "Every answer shows the law it comes from, and turns into a complaint draft in one tap."]], lt);
};

S.future = (lt, d) => {
  dots("#101013", "rgba(255,255,255,.06)", lt); chip("+", "Coming next", lt - 0.1);
  headline(["Built for every", "woman in Bharat."], 110, 260, 92, lt - 0.1, "#fff", C.saffron);
  const ideas = [["Missed-call SOS", "for basic phones"], ["Sakhi volunteers", "verified women within 500 m"], ["Low-literacy mode", "icons and voice only"], ["Watch & earbud trigger", "triple-tap to SOS"], ["ASHA dashboard", "mothers who need a visit"], ["Safety trends for police", "anonymous hotspots"], ["Child-marriage reports", "anonymous, to 1098"]];
  ideas.forEach(([a, b], i) => { const t = lt - 1.0 - i * 0.28; if (t <= 0) return; const k = back(t / 0.45), x = 110 + (i % 4) * 430, y = 520 + Math.floor(i / 4) * 190;
    g.save(); g.translate(x, y); g.scale(k, k); fillRR(0, 0, 405, 160, 22, "#1d1d23"); text(a, 30, 66, "#fff", 28, 800); text(b, 30, 110, "#a0a0aa", 22, 550); g.restore(); });
  captions([[0.4, d, "The same idea, reaching women without smartphones, without reading, without signal."]], lt);
};

S.shieldgrid = gridScene("01", "Shield · More ways to stay safe", ["Every second counts."], [
  [C.rose, "Quick-dial helplines", "112, 181, 1098, 1930, 108 and 14416 on one screen.", "Most people only know 100.", "demo"],
  [C.rose, "Silent tap replies", "Answer “Are you hurt?” with taps: 1 for yes, 2 for no.", "She may be hiding or overheard.", "plan"],
  [C.rose, "Snatch-proof evidence", "Audio and video upload every few seconds during SOS.", "The phone is often grabbed first.", "plan"],
  [C.rose, "Shake / power-button SOS", "Shake hard or press power 5 times, no unlocking.", "Works from a pocket or bag.", "plan"],
  [C.rose, "Battery last-gasp", "At 5% battery, last location and route go out.", "A dead phone shouldn't end the trail.", "plan"],
  [C.rose, "Night-drop & shelter", "Request a safe drop or a shelter bed at night.", "Missing the last bus shouldn't be a risk.", "plan"],
  [C.rose, "Accessibility SOS", "Vibration and text SOS for deaf users; voice-guided for blind users.", "Highest risk, least designed for.", "plan"],
  [C.rose, "Silent decoy PIN", "Looks like it cancels the alert, but sends SOS.", "When someone forces her to cancel.", "now"],
], "Eight more Shield features, each built for a real moment.");

S.mapgrid = gridScene("02", "Safe Map · Where help is", ["The map that looks out for her."], [
  [C.violet, "Help-point layers, offline", "One Stop Centre, shelters, police, 24×7 PHCs, Anganwadis, check-posts.", "“Where is help?” must work offline.", "demo"],
  [C.violet, "Reached-safely alerts", "Family gets “reached home”; long late-night stops trigger a check-in.", "Ends the anxious “did you reach?” calls.", "plan"],
  [C.violet, "Safer route", "Prefers lit main roads and routes past help-points.", "At 11 PM, safer beats shorter.", "plan"],
  [C.violet, "24×7 safe spaces", "Pharmacies, petrol bunks and shops that open their doors.", "A lit shop is often the nearest refuge.", "plan"],
  [C.violet, "Cyclone & flood mode", "Coastal alerts and shelters; mothers and babies get priority.", "Visakhapatnam is cyclone-prone.", "plan"],
  [C.violet, "Lost-child QR", "A QR tag on the school bag pings the parent with the scan location.", "Children get lost in festival crowds.", "plan"],
  [C.violet, "Fake report & GPS checks", "Reports count only from people who were there; fake GPS is caught.", "A safety map must not be gamed.", "plan"],
  [C.violet, "Fading crowd heatmap", "Anonymous reports that fade with time.", "No street is labelled “bad” forever.", "now"],
], "Every layer is saved on the phone, so it still works without internet.");

S.mothergrid = gridScene("03", "Mother · Every day", ["A reason to open it every day."], [
  [C.teal, "MCP card scan", "Scan the Mother & Child Protection card to build the vaccine timeline.", "Paper cards get lost in drawers.", "demo"],
  [C.teal, "Vaccination reminders", "Voice reminders in Telugu or Hindi before each due date.", "Fewer missed vaccines.", "demo"],
  [C.teal, "Manasu mood check-in", "Gentle questions on sleep and mood; offers Tele-MANAS 14416.", "Postpartum stress is rarely said aloud.", "demo"],
  [C.teal, "Poshan Thali", "Low-cost local meals for pregnancy and breastfeeding.", "Diet charts people can actually follow.", "plan"],
  [C.teal, "ASHA link", "Share check-up status with her ASHA worker in one tap.", "Works with the system that exists.", "plan"],
  [C.teal, "Kids' safety mode", "Safe-touch stories, a “safe adults” list, a simple child SOS.", "Children need words for what happened.", "plan"],
], "Daily care is what keeps the app installed, set up and trusted.", 3);

S.sakhigrid = gridScene("05", "Sakhi & Vault · Rights and evidence", ["Ready for the hard days."], [
  [C.violet, "AI safety journal", "Write or speak how she feels; the AI reads the tone. Dated and private.", "Harassment is a pattern; records prove it.", "now"],
  [C.violet, "Scam call checker", "“I'm from CBI, pay to stop your arrest” → this is a scam, call 1930.", "Scammers rely on panic.", "demo"],
  [C.violet, "Missing-child pack", "Photo, clothes and last location, ready for police and 1098.", "The first hour matters most.", "demo"],
  [C.violet, "Morphed-photo help", "Save evidence, report on cybercrime.gov.in, request takedown.", "Shame shouldn't stop action.", "plan"],
  [C.violet, "Hidden tracker scan", "Finds unknown Bluetooth trackers that move with her.", "Cheap trackers help stalkers.", "plan"],
  [C.violet, "Domestic violence plan", "Escape-bag checklist, Protection Officer, shelters, hidden in the vault.", "Leaving is the most dangerous moment.", "plan"],
], "Sakhi turns fear and confusion into clear next steps.", 3);

// ---------------------------------------------------------------- timeline
function renderAt(t) {
  const sc = CFG.scenes.find(([, a, b]) => t >= a && t < b) || CFG.scenes[CFG.scenes.length - 1];
  const [name, a, b] = sc, lt = t - a, d = b - a;
  g.save(); g.clearRect(0, 0, W, H); S[name](lt, d); g.restore();
  const fin = clamp(1 - lt / 0.28), fo = name === "end" ? 0 : clamp(1 - (d - lt) / 0.18); // cut through black
  if (fin > 0 || fo > 0) { g.fillStyle = `rgba(0,0,0,${Math.max(fin, fo)})`; g.fillRect(0, 0, W, H); }
  if (t > CFG.duration - 0.6) { g.fillStyle = `rgba(0,0,0,${clamp((t - (CFG.duration - 0.6)) / 0.6)})`; g.fillRect(0, 0, W, H); }
}

const ready = (async () => {
  CFG = await (await fetch("../config/film.json")).json();
  await Promise.all([document.fonts.load(`850 40px ${DISPLAY}`), document.fonts.load(`600 40px ${BODY}`), document.fonts.load(`600 40px ${TE}`, "కాపాడండి")]);
  await Promise.all(["home", "microjournal", "assistant"].map((n) => new Promise((r) => { const im = new Image(); im.onload = () => { IMG[n] = im; r(); }; im.onerror = r; im.src = `../assets/ui/${n}.png`; })));
  world = createWorld();
  for (const s of ["open", "zero", "voice", "walk", "tv", "busstop", "cab", "mother", "end"]) world.render(s, 1); // compile every shader once
  return true;
})();
window.FILM = { canvas, get duration() { return CFG.duration; }, get fps() { return CFG.fps; }, ready, renderAt, info: () => world.info() };
