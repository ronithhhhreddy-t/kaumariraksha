// MOTHER:001 film: the 3D world. Stylised people, a rounded 3D phone and five sets, all built from primitives (no
// downloaded models), with bloom and studio lighting. Every shot is a pure function of local time.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const W = 1920, H = 1080;
let seed = 20261123;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const ramp = (t, a, b) => ease((t - a) / (b - a));

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.85, metalness: o.m ?? 0, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, flatShading: !!o.flat, side: o.side ?? THREE.FrontSide });
const B = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: o.fog ?? true, side: o.side ?? THREE.FrontSide, toneMapped: o.tm ?? true });
const fabric = (c, side = THREE.FrontSide) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.8, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.45), side });
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; }
function ball(r, mat, x, y, z, sx = 1, sy = 1, sz = 1, segs = 18) { const m = mesh(new THREE.SphereGeometry(r, segs, Math.round(segs * 0.75)), mat, x, y, z); m.scale.set(sx, sy, sz); return m; }
function lathe(pts, mat, segs = 30, depth = 0.78) { const m = mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs), mat); m.scale.z = depth; return m; }
function seg(len, r0, r1, mat) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(r0, r1, len, 16), mat, 0, -len / 2, 0)); g.add(ball(r0 * 1.02, mat, 0, 0, 0)); return g; }
function ribbon(points, width, mat) { // flat fabric strip whose width lies in the body's front plane
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = 40, pos = [], idx = [], z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), b = new THREE.Vector3().crossVectors(t, z).normalize(); [-1, 1].forEach((s) => pos.push(p.x + (b.x * s * width) / 2, p.y + (b.y * s * width) / 2, p.z + (b.z * s * width) / 2)); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, mat);
}
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function sign(lines, w, h, bg, fg, fonts) { return canvasTex(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; lines.forEach((l, i) => { g.font = fonts[i] || fonts[0]; g.fillText(l, w / 2, (h * (i + 1)) / (lines.length + 1)); }); }); }
function sky(scene, top, bottom) { const tex = canvasTex(8, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.62, bottom); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); }); scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }))); }

// ---------------------------------------------------------------- people
function person(o) {
  const skin = M(o.skin, { r: 0.55 }), top = fabric(o.top), bottom = fabric(o.bottom), shoe = M(o.shoe ?? 0x2a2522, { r: 0.6 }), hair = M(o.hair ?? 0x111111, { r: 0.42 });
  const P = { root: new THREE.Group(), arms: [], legs: [], eyes: [], phase0: rnd() * 10 };
  const wide = o.wide ?? 1;
  const hips = new THREE.Group(); hips.position.y = 0.86; P.root.add(hips); P.hips = hips;
  const torso = new THREE.Group(); hips.add(torso); P.torso = torso;
  const body = lathe([[0.001, 0.585], [0.05, 0.58], [0.12, 0.555], [0.165, 0.505], [0.172, 0.43], [0.16, 0.32], [0.136, 0.18], [0.128, 0.06], [0.135, -0.04]], top, 30, o.depth ?? 0.72); body.scale.x = wide; torso.add(body);
  hips.add(lathe([[0.136, 0.02], [0.145, -0.05], [0.115, -0.11], [0.001, -0.125]], bottom, 24, 0.8));
  if (o.kurti) hips.add(lathe([[0.135, 0.03], [0.152, -0.08], [0.19, -0.26], [o.kurti, -(o.kurtiLen ?? 0.5)]], fabric(o.top, THREE.DoubleSide), 32, 0.84));
  if (o.border) { const hem = mesh(new THREE.TorusGeometry(o.kurti, 0.012, 6, 40), M(o.border, { r: 0.5, m: 0.3 }), 0, -(o.kurtiLen ?? 0.5), 0); hem.rotation.x = Math.PI / 2; hem.scale.set(1, 0.84, 1); hips.add(hem); }
  const head = new THREE.Group(); head.position.y = 0.575; torso.add(head); P.head = head;
  head.add(mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.1, 12), skin, 0, 0.005, 0));
  head.add(ball(0.1, skin, 0, 0.125, 0, 0.88, 1.05, 0.96, 28), ball(0.078, skin, 0, 0.08, 0.018, 0.84, 0.95, 0.92, 22));
  head.add(ball(0.016, skin, 0, 0.115, 0.097, 0.7, 1.35, 1, 12), ball(0.018, M(o.lip ?? 0x8b3b3b, { r: 0.5 }), 0, 0.073, 0.088, 1.55, 0.5, 0.6, 12));
  [-1, 1].forEach((s) => {
    const eye = new THREE.Group(); eye.position.set(s * 0.032, 0.13, 0.082); head.add(eye);
    eye.add(ball(0.013, B(0xf1ece6), 0, 0, 0, 1.25, 0.8, 0.55, 12), ball(0.0085, B(0x1a0f0a), 0, 0, 0.006, 1, 1, 0.6, 10)); P.eyes.push(eye);
    const brow = mesh(new THREE.BoxGeometry(0.032, 0.005, 0.006), hair, s * 0.034, 0.153, 0.088); brow.rotation.z = s * -0.12; head.add(brow);
    head.add(ball(0.021, skin, s * 0.087, 0.115, -0.002, 0.45, 1, 0.8, 10));
    if (o.earrings) head.add(ball(0.009, M(0xd4a017, { r: 0.3, m: 0.9 }), s * 0.088, 0.088, 0.005, 1, 1, 1, 8));
  });
  if (o.hair !== undefined) {
    const cap = mesh(new THREE.SphereGeometry(0.106, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.6), hair, 0, 0.13, -0.008); cap.scale.set(0.94, 1.08, 1.02); cap.rotation.x = -0.5; head.add(cap);
    head.add(ball(0.1, hair, 0, 0.105, -0.035, 0.92, 1.02, 0.95, 24));
    [-1, 1].forEach((s) => head.add(ball(0.05, hair, s * 0.07, 0.11, -0.025, 0.55, 1.2, 1, 14)));
    if (o.braid) { for (let i = 0; i < 11; i++) head.add(ball(0.035 - i * 0.0014, hair, i % 2 ? 0.009 : -0.009, 0.05 - i * 0.058, -0.105 - Math.min(i, 3) * 0.016, 1, 1.15, 0.9, 12)); head.add(ball(0.02, M(0xd6243e), 0, 0.05 - 11 * 0.058, -0.155, 1, 1.6, 1, 10)); }
    if (o.bun) { head.add(ball(0.056, hair, 0, 0.11, -0.112, 1, 0.9, 0.9, 16)); head.add(mesh(new THREE.TorusGeometry(0.056, 0.011, 8, 26), M(0xfbf8ef, { r: 0.7 }), 0, 0.11, -0.11)); }
    if (o.bindi) head.add(ball(0.0075, B(0xc8102e), 0, 0.165, 0.096, 1, 1, 0.5, 10));
  }
  if (o.hood) { const hood = mesh(new THREE.SphereGeometry(0.128, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.64), top, 0, 0.13, -0.02); hood.rotation.x = -0.55; hood.scale.set(1, 1.05, 1.05); head.add(hood); }
  if (o.dupatta) {
    const dm = fabric(o.dupatta, THREE.DoubleSide);
    torso.add(ribbon([[-0.12, 0.53, 0.04], [-0.1, 0.4, 0.13], [0.0, 0.26, 0.135], [0.11, 0.12, 0.12], [0.15, 0.02, 0.06]], 0.13, dm));
    torso.add(ribbon([[0.12, 0.53, 0.02], [0.13, 0.42, -0.1], [0.1, 0.12, -0.13], [0.07, -0.3, -0.15]], 0.15, dm));
  }
  const sh = 0.168 * wide;
  [-1, 1].forEach((s) => { // index 0 = her right side (-x when facing +z)
    const shoulder = new THREE.Group(); shoulder.position.set(s * sh, 0.49, 0); torso.add(shoulder);
    shoulder.add(ball(0.05 * wide, top, 0, 0.01, 0, 1, 0.9, 1, 14));
    const upper = seg(0.27, 0.042 * wide, 0.036 * wide, o.sleeve === false ? skin : top); shoulder.add(upper);
    const fore = seg(0.24, 0.034 * wide, 0.027 * wide, skin); fore.position.y = -0.27; upper.add(fore);
    const hand = ball(0.031, skin, 0, -0.262, 0.004, 0.8, 1.35, 0.55, 12); fore.add(hand);
    if (o.bangles) [0, 1].forEach((k) => { const b = mesh(new THREE.TorusGeometry(0.031, 0.0055, 6, 20), M(k ? 0xc8102e : 0xd4a017, { r: 0.3, m: 0.6 }), 0, -0.2 - k * 0.014, 0); b.rotation.x = Math.PI / 2; fore.add(b); });
    P.arms.push({ upper, fore, hand, s });
  });
  [-1, 1].forEach((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.08, -0.03, 0); hips.add(hip);
    const thigh = seg(0.42, 0.066, 0.05, bottom); hip.add(thigh);
    const shin = seg(0.41, 0.048, 0.035, bottom); shin.position.y = -0.42; thigh.add(shin);
    shin.add(ball(0.046, shoe, 0, -0.425, 0.045, 1, 0.55, 2.3, 14));
    P.legs.push({ thigh, shin, s });
  });
  if (o.phone) {
    const ph = new THREE.Group();
    ph.add(mesh(new RoundedBoxGeometry(0.072, 0.15, 0.009, 3, 0.008), M(0x1a1a1e, { r: 0.35, m: 0.6 }), 0, 0, 0, false));
    P.screen = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.14), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false }));
    P.screen.position.z = 0.0052; ph.add(P.screen);
    P.glow = new THREE.PointLight(0x9fd8ff, 0.3, 1.0, 2); P.glow.position.z = 0.12; ph.add(P.glow);
    ph.position.set(0, -0.29, 0.02); P.arms[0].fore.add(ph); P.phone = ph;
  }
  P.root.scale.setScalar(o.scale ?? 1);
  P.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return P;
}

// pose: phase, amp (0 idle .. 1 walk), run, phone (hold up), ear (phone to ear), cradle (baby), sit, yaw, pitch, lean, sway, fear, t (idle clock)
function pose(P, s) {
  const ph = s.phase ?? 0, a = s.amp ?? 0, run = s.run ?? 0, sit = s.sit ?? 0, phone = s.phone ?? 0, fear = s.fear ?? 0, ear = s.ear ?? 0, cradle = s.cradle ?? 0, t = (s.t ?? 0) + P.phase0;
  P.legs.forEach((l, i) => { const p = ph + (i ? Math.PI : 0);
    l.thigh.rotation.x = -Math.sin(p) * (0.42 + 0.38 * run) * a - sit * 1.5;
    l.shin.rotation.x = Math.max(0, Math.cos(p)) * (0.75 + 0.7 * run) * a + 0.04 + sit * 1.5; });
  const breath = Math.sin(t * 2.3);
  P.arms.forEach((m, i) => { const p = ph + (i ? 0 : Math.PI);
    let ux = -Math.sin(p) * (0.32 + 0.5 * run) * a + breath * 0.012, fx = -(0.18 + 1.1 * run) * Math.max(a, 0.25), uz = -m.s * 0.07;
    if (sit) { ux = lerp(ux, -0.5, sit); fx = lerp(fx, -0.9, sit); }
    if (i === 0 && phone) { ux = lerp(ux, -0.55, phone); fx = lerp(fx, -1.55, phone); uz = lerp(uz, 0.32, phone); }
    if (i === 0 && ear) { ux = lerp(ux, -0.25, ear); uz = lerp(uz, -1.05, ear); fx = lerp(fx, -2.25, ear); }
    if (cradle) { ux = lerp(ux, -0.75, cradle); fx = lerp(fx, -1.35, cradle); uz = lerp(uz, -m.s * 0.42, cradle); }
    if (fear) { ux = lerp(ux, -0.9, fear); fx = lerp(fx, -1.9, fear); uz = lerp(uz, m.s * 0.25, fear); }
    m.upper.rotation.set(ux, 0, uz); m.fore.rotation.set(fx, 0, 0); });
  if (P.phone) P.phone.rotation.set(-0.35 - 0.9 * phone + ear * 0.6, ear * 1.2, 0);
  P.hips.position.y = 0.86 - 0.028 * a * Math.abs(Math.sin(ph)) * (1 + run) - sit * 0.36;
  P.torso.rotation.set((s.lean ?? 0) + run * 0.22 + sit * -0.05 + breath * 0.008, 0, s.sway ?? 0);
  P.torso.scale.set(1, 1 + breath * 0.006, 1);
  P.head.rotation.set((s.pitch ?? 0) + phone * 0.32 + Math.sin(t * 0.7) * 0.02, (s.yaw ?? 0) + Math.sin(t * 0.43) * 0.04, Math.sin(t * 0.51) * 0.015);
  const blink = (t * 0.29) % 1 < 0.035 ? 0.12 : 1; P.eyes.forEach((e) => (e.scale.y = blink));
}
const STRIDE = 1.45;

// ---------------------------------------------------------------- world
export function createWorld() {
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.05, 600);
  const pmrem = new THREE.PMREMGenerator(renderer), envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
  const renderPass = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.55, 0.82);
  composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());

  const girl = person({ skin: 0xa86f4c, top: 0xc2185b, bottom: 0xf1e6d6, hair: 0x15100d, braid: true, bindi: true, earrings: true, bangles: true, kurti: 0.25, border: 0xe9b949, dupatta: 0xf2b632, phone: true, scale: 0.95, shoe: 0x6b3a22 });
  const man = person({ skin: 0x5d4030, top: 0x1b1d22, bottom: 0x24272d, hood: true, wide: 1.18, depth: 0.78, scale: 1.07, lip: 0x5a3328 });
  const amma = person({ skin: 0x9a6444, top: 0x7a1f2b, bottom: 0x7a1f2b, hair: 0x8d8780, bun: true, bindi: true, earrings: true, bangles: true, kurti: 0.3, kurtiLen: 0.82, border: 0xd9a441, dupatta: 0xd9a441, scale: 0.92, sleeve: false });
  const mum = person({ skin: 0x9b6a48, top: 0x2f7d6d, bottom: 0xe9dcc6, hair: 0x15100d, bun: true, bindi: true, earrings: true, bangles: true, kurti: 0.26, border: 0xf0c75e, dupatta: 0xe58a3a, scale: 0.94 });
  { const baby = new THREE.Group(); baby.position.set(0, 0.2, 0.2); baby.rotation.z = 0.25;
    baby.add(ball(0.13, fabric(0xf5ead8), 0, 0, 0, 1.7, 0.85, 0.9), ball(0.072, M(0xb07a56, { r: 0.6 }), 0.2, 0.05, 0.03), ball(0.06, fabric(0xf7c6d4), 0.22, 0.09, 0.0, 1, 0.7, 1)); mum.torso.add(baby); }
  const driver = person({ skin: 0x6b4630, top: 0x9aa6b2, bottom: 0x3a3f4a, hair: 0x111111, wide: 1.12 });
  const PEOPLE = [girl, man, amma, mum, driver];

  const auto = new THREE.Group();
  { const green = M(0x1f7a3a, { r: 0.4, m: 0.2 }), yellow = M(0xf2c230, { r: 0.45, m: 0.1 }), blk = M(0x111111, { r: 0.9 });
    auto.add(mesh(new RoundedBoxGeometry(1.3, 0.45, 2.3, 3, 0.08), green, 0, 0.55, 0), mesh(new RoundedBoxGeometry(1.38, 0.1, 2.05, 3, 0.04), yellow, 0, 1.78, -0.1));
    [[-0.64, -1.0], [0.64, -1.0], [-0.64, 0.75], [0.64, 0.75]].forEach(([x, z]) => auto.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 8), blk, x, 1.25, z)));
    auto.add(mesh(new RoundedBoxGeometry(1.3, 0.9, 0.06, 2, 0.02), yellow, 0, 1.3, -1.1));
    const cowl = mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.0, 16, 1, false, 0, Math.PI), yellow, 0, 1.0, 1.05); cowl.rotation.x = 0.25; auto.add(cowl);
    auto.add(mesh(new THREE.BoxGeometry(1.0, 0.12, 0.55), M(0x3b2a1e), 0, 0.85, -0.55));
    [[0, 1.2], [-0.55, -0.85], [0.55, -0.85]].forEach(([x, z]) => { const w = mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 24), blk, x, 0.26, z); w.rotation.y = Math.PI / 2; auto.add(w); });
    auto.add(ball(0.08, B(0xfff4c8, { tm: false }), 0, 1.0, 1.42, 1, 1, 0.6, 12));
    [-0.5, 0.5].forEach((x) => auto.add(mesh(new THREE.BoxGeometry(0.16, 0.1, 0.02), B(0xff2a2a, { tm: false }), x, 0.7, -1.16, false)));
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshBasicMaterial({ map: sign(["AP 31 TX 4417"], 512, 160, "#f5c518", "#111111", ["bold 82px Arial"]) }));
    plate.position.set(0, 0.5, -1.17); plate.rotation.y = Math.PI; auto.add(plate); auto.userData.plate = plate; }

  function moonRig(scene, color, intensity) {
    const moon = new THREE.DirectionalLight(color, intensity); moon.position.set(-8, 14, 6); moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 50 }); moon.shadow.bias = -0.0006;
    scene.add(moon, moon.target); scene.userData.moon = moon;
  }
  function stars(scene, n = 700) {
    const pos = []; for (let i = 0; i < n; i++) { const th = rnd() * Math.PI * 2, ph = 0.15 + rnd() * 1.2, r = 250; pos.push(r * Math.cos(ph) * Math.cos(th), r * Math.sin(ph), r * Math.cos(ph) * Math.sin(th)); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, fog: false })));
  }
  const nightEnv = (scene, k) => { scene.environment = envTex; scene.environmentIntensity = k; };

  // ----- set 1: ghat road through the forest
  const ghat = new THREE.Scene(); ghat.fog = new THREE.FogExp2(0x0a1020, 0.03); nightEnv(ghat, 0.1);
  const fx = (z) => 2.6 * Math.sin(z * 0.055), dfx = (z) => 2.6 * 0.055 * Math.cos(z * 0.055);
  {
    sky(ghat, "#050814", "#1a2848"); stars(ghat);
    ghat.add(new THREE.HemisphereLight(0x3a5080, 0x0a0e0c, 1.2)); moonRig(ghat, 0xa9c0ff, 1.9);
    const ground = mesh(new THREE.PlaneGeometry(400, 400), M(0x0c1712), 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; ghat.add(ground);
    const pts = [], idx = []; let k = 0;
    for (let z = -120; z <= 60; z += 1) { const x = fx(z); pts.push(x - 3, 0.02, z, x + 3, 0.02, z); if (k) idx.push(2 * k - 2, 2 * k, 2 * k - 1, 2 * k - 1, 2 * k, 2 * k + 1); k++; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); rg.setIndex(idx); rg.computeVertexNormals();
    const road = new THREE.Mesh(rg, M(0x23252a, { r: 0.6, m: 0.1, side: THREE.DoubleSide })); road.receiveShadow = true; ghat.add(road);
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.01, 1.4), B(0xd9d2b8), 64); let d = 0;
    for (let z = -118; z < 60 && d < 64; z += 3.2, d++) { const o = new THREE.Object3D(); o.position.set(fx(z), 0.035, z); o.rotation.y = Math.atan(dfx(z)); o.updateMatrix(); dash.setMatrixAt(d, o.matrix); }
    ghat.add(dash);
    const N = 560, cone = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), M(0xffffff, { flat: true }), N), cone2 = new THREE.InstancedMesh(new THREE.ConeGeometry(0.8, 1, 8), M(0xffffff, { flat: true }), N), trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 1, 6), M(0x2a1d14), N);
    const o = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
    while (n < N) {
      const z = -120 + rnd() * 180, side = rnd() < 0.5 ? -1 : 1, x = fx(z) + side * (4.6 + rnd() * 34), h = 3 + rnd() * 5, r = 0.9 + rnd() * 1.3;
      o.position.set(x, 1.0 + h / 2, z); o.scale.set(r, h, r); o.rotation.set(0, rnd() * 6, 0); o.updateMatrix(); cone.setMatrixAt(n, o.matrix);
      c.setHSL(0.36 + rnd() * 0.08, 0.38, 0.13 + rnd() * 0.09); cone.setColorAt(n, c);
      o.position.set(x, 1.4 + h * 0.85, z); o.scale.set(r * 0.7, h * 0.55, r * 0.7); o.updateMatrix(); cone2.setMatrixAt(n, o.matrix); cone2.setColorAt(n, c.offsetHSL(0, 0, 0.03));
      o.position.set(x, 0.6, z); o.scale.set(1, 1.2, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); trunk.setMatrixAt(n, o.matrix); n++;
    }
    cone.castShadow = cone2.castShadow = true; ghat.add(cone, cone2, trunk);
    for (let i = 0; i < 7; i++) ghat.add(mesh(new THREE.ConeGeometry(40 + rnd() * 30, 30 + rnd() * 25, 9), M(0x0b1611, { flat: true }), -120 + i * 40, 10, -150 - rnd() * 40, false));
    ghat.add(ball(5, B(0xe8edff, { fog: false, tm: false }), -60, 70, -170, 1, 1, 1, 24));
    const cp = new THREE.Group(), cz = 26; cp.position.set(fx(cz) + 4.2, 0, cz);
    cp.add(mesh(new RoundedBoxGeometry(2.4, 2.6, 2.2, 2, 0.05), M(0xb8a888), 0, 1.3, 0), mesh(new THREE.BoxGeometry(2.8, 0.2, 2.6), M(0x6b2b22), 0, 2.7, 0));
    const win = mesh(new THREE.PlaneGeometry(1.0, 0.8), B(0xffb259, { tm: false }), -1.21, 1.5, 0, false); win.rotation.y = -Math.PI / 2; cp.add(win);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: sign(["FOREST CHECK POST"], 512, 128, "#1f5a33", "#f4f1e4", ["bold 52px Arial"]) })); sg.position.set(-1.25, 2.3, 0); sg.rotation.y = -Math.PI / 2; cp.add(sg);
    const bar = new THREE.Group(); bar.position.set(-1.5, 1.0, -1.2); cp.add(bar);
    for (let i = 0; i < 8; i++) bar.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.55), M(i % 2 ? 0xf2f2f2 : 0xd02020), 0, 0, -i * 0.55 - 0.3));
    const cl = new THREE.PointLight(0xffa64d, 40, 30, 1.6); cl.position.set(-2, 2.4, 0); cp.add(cl);
    ghat.add(cp);
  }

  // ----- set 2: city street at night (Visakhapatnam)
  const city = new THREE.Scene(); city.fog = new THREE.FogExp2(0x0d1120, 0.022); nightEnv(city, 0.14);
  const cityLamps = [];
  {
    sky(city, "#05070f", "#1c2340"); stars(city, 300);
    city.add(new THREE.HemisphereLight(0x33406a, 0x0b0b0e, 0.8)); moonRig(city, 0x9fb4ff, 0.7);
    const ground = mesh(new THREE.PlaneGeometry(60, 260), M(0x1b1d23, { r: 0.55, m: 0.15 }), 0, 0, -30, false); ground.rotation.x = -Math.PI / 2; city.add(ground);
    [-1, 1].forEach((s) => { city.add(mesh(new THREE.BoxGeometry(3.2, 0.14, 260), M(0x4a4a50, { r: 0.8 }), s * 5.6, 0.07, -30, false)); city.add(mesh(new THREE.BoxGeometry(0.18, 0.16, 260), M(0x9a9a9e), s * 4.0, 0.08, -30, false)); });
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.01, 2), B(0xcfc8a8), 50);
    for (let i = 0; i < 50; i++) { const o = new THREE.Object3D(); o.position.set(0, 0.02, -150 + i * 4.5); o.updateMatrix(); dash.setMatrixAt(i, o.matrix); } city.add(dash);
    const NB = 60, box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M(0xffffff, { r: 0.9 }), NB), NW = 2400, win = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 1.1), B(0xffffff, { tm: false }), NW);
    const o = new THREE.Object3D(), c = new THREE.Color(); let b = 0, w = 0;
    [-1, 1].forEach((s) => { for (let z = -150; z < 50 && b < NB; b++) {
      const d = 7 + rnd() * 5, h = 6 + rnd() * 16, x = s * (7.3 + d / 2);
      o.position.set(x, h / 2, z + d / 2); o.scale.set(d, h, d - 0.4); o.rotation.set(0, 0, 0); o.updateMatrix(); box.setMatrixAt(b, o.matrix);
      c.setHSL([0.07, 0.55, 0.1, 0.95][b % 4], 0.18, 0.16 + rnd() * 0.08); box.setColorAt(b, c);
      for (let fy = 3; fy < h - 1 && w < NW; fy += 2.6) for (let fz = z + 0.9; fz < z + d - 0.9 && w < NW; fz += 1.9) {
        o.position.set(x - s * (d / 2 + 0.02), fy, fz); o.scale.set(1, 1, 1); o.rotation.set(0, (-s * Math.PI) / 2, 0); o.updateMatrix(); win.setMatrixAt(w, o.matrix);
        win.setColorAt(w, rnd() < 0.38 ? c.setHSL(0.09 + rnd() * 0.05, 0.85, 0.5 + rnd() * 0.15) : c.setHSL(0.62, 0.2, 0.07)); w++; }
      z += d; } });
    box.count = b; win.count = w; box.receiveShadow = true; city.add(box, win);
    const NT = 18, crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), M(0xffffff, { flat: true }), NT), tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 6), M(0x3a2a1e), NT);
    for (let i = 0; i < NT; i++) { const s = i % 2 ? 1 : -1, z = -80 + Math.floor(i / 2) * 13 + 6; o.position.set(s * 6.8, 1.3, z); o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); tr.setMatrixAt(i, o.matrix);
      o.position.set(s * 6.8, 3.4, z); o.scale.setScalar(1.3 + rnd() * 0.4); o.rotation.set(rnd(), rnd(), 0); o.updateMatrix(); crown.setMatrixAt(i, o.matrix); crown.setColorAt(i, c.setHSL(0.3, 0.35, 0.12 + rnd() * 0.05)); }
    crown.castShadow = true; city.add(crown, tr);
    const poleM = M(0x3a3d44, { m: 0.6, r: 0.4 }), bulbM = B(0xffe2b0, { tm: false });
    for (let z = -84; z <= 28; z += 14) [-1, 1].forEach((s) => {
      const x = s * 4.5, g = new THREE.Group(); g.position.set(x, 0, z + (s > 0 ? 0 : 7));
      g.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 10), poleM, 0, 2.2, 0), mesh(new THREE.BoxGeometry(1.2, 0.08, 0.1), poleM, -s * 0.55, 4.35, 0));
      const bulb = mesh(new RoundedBoxGeometry(0.45, 0.08, 0.22, 2, 0.03), bulbM, -s * 1.05, 4.28, 0, false); g.add(bulb);
      city.add(g); cityLamps.push({ x: x - s * 1.05, z: g.position.z, bulb, s });
    });
    city.userData.lights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffc98a, 70, 22, 1.7); city.add(l); return l; });
    const shopfront = (x, z, title, sub, bg, face) => { const shop = new THREE.Group(); shop.position.set(x, 0, z);
      const front = mesh(new THREE.PlaneGeometry(4.2, 2.6), B(face, { tm: false }), 0, 1.45, 0, false); front.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2; shop.add(front);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshBasicMaterial({ map: sign([title, sub], 768, 164, bg, "#ffffff", ["bold 62px 'Nirmala UI', Arial", "600 44px Arial"]) }));
      sg.position.set(x > 0 ? -0.01 : 0.01, 3.25, 0); sg.rotation.y = front.rotation.y; shop.add(sg);
      const sl = new THREE.PointLight(0xfff2d6, 26, 11, 1.6); sl.position.set(x > 0 ? -1.5 : 1.5, 2.2, 0); shop.add(sl); city.add(shop); };
    shopfront(7.25, 3, "+ MEDICAL 24×7", "Open all night", "#0e7a4f", 0xfff0cf);
    shopfront(-7.25, 16, "శ్రీ లక్ష్మి టిఫిన్స్", "Sri Lakshmi Tiffins", "#b3261e", 0xffd9a0);
    const bs = new THREE.Group(); bs.position.set(-6.2, 0.14, -12);
    bs.add(mesh(new RoundedBoxGeometry(1.5, 0.08, 3.4, 2, 0.03), M(0x3e6f8f, { r: 0.4, m: 0.3 }), 0, 2.4, 0)); [-1.6, 1.6].forEach((z) => bs.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), poleM, 0.5, 1.2, z)));
    bs.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 2.8), M(0x6b4a2a), 0.2, 0.5, 0));
    const bsign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: sign(["BUS STOP · Siripuram"], 512, 128, "#1d4ed8", "#ffffff", ["bold 46px Arial"]) })); bsign.position.set(0.76, 2.2, 0); bsign.rotation.y = Math.PI / 2; bs.add(bsign);
    city.add(bs);
  }
  function placeCityLights(zc) {
    const near = cityLamps.slice().sort((a, b) => Math.abs(a.z - zc) - Math.abs(b.z - zc)).slice(0, 4);
    cityLamps.forEach((p) => (p.bulb.visible = true));
    city.userData.lights.forEach((l, i) => { const p = near[i]; l.position.set(p.x, 4.1, p.z); l.intensity = 70; });
    return near;
  }

  // ----- set 3: living room
  const room = new THREE.Scene(); room.background = new THREE.Color(0x0d0f14); room.environment = envTex; room.environmentIntensity = 0.12;
  const tvCanvas = document.createElement("canvas"); tvCanvas.width = 512; tvCanvas.height = 288;
  const tvTex = new THREE.CanvasTexture(tvCanvas); tvTex.colorSpace = THREE.SRGBColorSpace;
  {
    room.add(new THREE.HemisphereLight(0x8090b0, 0x201a14, 0.35));
    const lamp = new THREE.PointLight(0xffb870, 9, 9, 1.6); lamp.position.set(-2.6, 1.9, -1.6); lamp.castShadow = true; room.add(lamp);
    room.userData.tvLight = new THREE.PointLight(0x9ab8ff, 6, 8, 1.6); room.userData.tvLight.position.set(1.4, 1.1, 0); room.add(room.userData.tvLight);
    const floor = mesh(new THREE.PlaneGeometry(10, 10), M(0x5b3f2c, { r: 0.5 }), 0, 0, 0, false); floor.rotation.x = -Math.PI / 2; room.add(floor);
    const rug = mesh(new THREE.PlaneGeometry(2.4, 1.8), new THREE.MeshStandardMaterial({ map: canvasTex(256, 192, (g) => { g.fillStyle = "#7a2333"; g.fillRect(0, 0, 256, 192); g.strokeStyle = "#e0b14a"; g.lineWidth = 8; g.strokeRect(14, 14, 228, 164); g.strokeStyle = "#e9dcc6"; g.lineWidth = 3; g.strokeRect(30, 30, 196, 132); }), roughness: 0.95 }), -0.9, 0.005, -0.6, false); rug.rotation.x = -Math.PI / 2; room.add(rug);
    const wallM = M(0xd8cdb8);
    room.add(mesh(new THREE.PlaneGeometry(10, 4), wallM, 0, 2, -2.6, false)); const left = mesh(new THREE.PlaneGeometry(10, 4), wallM, -3.2, 2, 0, false); left.rotation.y = Math.PI / 2; room.add(left);
    room.add(mesh(new THREE.PlaneGeometry(1.4, 1.2), B(0x1b2a4e), 0.4, 2.1, -2.59, false));
    const frame = mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshStandardMaterial({ map: canvasTex(140, 180, (g) => { g.fillStyle = "#c9a45c"; g.fillRect(0, 0, 140, 180); g.fillStyle = "#2b2b2b"; g.fillRect(10, 10, 120, 160); g.fillStyle = "#d77a3c"; g.beginPath(); g.arc(70, 80, 34, 0, Math.PI * 2); g.fill(); }) }), -3.18, 2.1, -1.2, false); frame.rotation.y = Math.PI / 2; room.add(frame);
    const sofaM = fabric(0x8a3b2f);
    room.add(mesh(new RoundedBoxGeometry(1.0, 0.42, 2.2, 3, 0.08), sofaM, -2.1, 0.21, -0.6), mesh(new RoundedBoxGeometry(0.25, 0.9, 2.2, 3, 0.08), sofaM, -2.62, 0.45, -0.6));
    [-1.62, 0.42].forEach((z) => room.add(mesh(new RoundedBoxGeometry(1.0, 0.62, 0.22, 3, 0.08), sofaM, -2.1, 0.31, z)));
    room.add(mesh(new RoundedBoxGeometry(0.3, 0.3, 0.12, 3, 0.05), fabric(0xe9b949), -2.45, 0.62, -1.2));
    room.add(mesh(new RoundedBoxGeometry(0.7, 0.05, 1.0, 2, 0.02), M(0x3b2a1e, { r: 0.4 }), -0.9, 0.4, -0.6), mesh(new THREE.BoxGeometry(0.6, 0.38, 0.9), M(0x2e2118), -0.9, 0.19, -0.6));
    room.add(mesh(new RoundedBoxGeometry(0.5, 0.5, 2.0, 2, 0.03), M(0x2b2420), 1.9, 0.25, -0.6), mesh(new RoundedBoxGeometry(0.08, 0.95, 1.65, 2, 0.02), M(0x0c0c0e, { r: 0.3 }), 1.9, 1.05, -0.6));
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.87), new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false })); tv.position.set(1.855, 1.05, -0.6); tv.rotation.y = -Math.PI / 2; room.add(tv);
    const tphone = new THREE.Group(); tphone.position.set(-0.85, 0.43, -0.5); tphone.rotation.set(-Math.PI / 2, 0, 0.4);
    tphone.add(mesh(new RoundedBoxGeometry(0.075, 0.15, 0.01, 2, 0.008), M(0x111114), 0, 0, 0, false));
    const ts = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ color: 0x2b3550, toneMapped: false })); ts.position.z = 0.006; tphone.add(ts); room.userData.tableScreen = ts;
    room.add(tphone);
    room.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), M(0x222222), -2.6, 0.8, -1.9), mesh(new THREE.ConeGeometry(0.25, 0.3, 24, 1, true), M(0xf1d9a8, { e: 0xffb060, ei: 0.8 }), -2.6, 1.7, -1.9));
  }
  function drawTV(lt) {
    const g = tvCanvas.getContext("2d"), scream = lt > 1.2 && lt < 3.6, f = scream ? 0.6 + 0.4 * Math.abs(Math.sin(lt * 23)) : 0.4;
    const grd = g.createLinearGradient(0, 0, 0, 288); grd.addColorStop(0, scream ? `rgba(${150 * f + 60},20,30,1)` : "#1e2c4a"); grd.addColorStop(1, "#0a0a12"); g.fillStyle = grd; g.fillRect(0, 0, 512, 288);
    g.fillStyle = "#1a0d0a"; g.beginPath(); g.ellipse(256, 150, 62, 78, 0, 0, Math.PI * 2); g.fill(); g.fillRect(196, 210, 120, 90);
    g.fillStyle = scream ? "#ff3b3b" : "#3a2a26"; g.beginPath(); g.ellipse(256, 178, scream ? 16 : 10, scream ? 22 : 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,.85)"; g.font = "bold 26px Arial"; g.textAlign = "center"; if (scream) g.fillText("AAAAAAH!", 256, 270);
    g.font = "bold 16px Arial"; g.textAlign = "left"; g.fillText("SERIAL · EP 214", 14, 24);
    tvTex.needsUpdate = true; room.userData.tvLight.color.set(scream ? 0xff5a4a : 0x9ab8ff); room.userData.tvLight.intensity = scream ? 9 * f : 5;
  }

  // ----- set 4: home at night
  const home = new THREE.Scene(); home.fog = new THREE.FogExp2(0x0d1122, 0.03); nightEnv(home, 0.12);
  {
    sky(home, "#05070f", "#22294a"); stars(home, 400);
    home.add(new THREE.HemisphereLight(0x3a4a78, 0x0c0c0c, 0.7)); moonRig(home, 0x9fb4ff, 0.6);
    const ground = mesh(new THREE.PlaneGeometry(80, 80), M(0x2a2620), 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; home.add(ground);
    home.add(mesh(new THREE.BoxGeometry(1.6, 0.02, 7), M(0x6e6a62), 0, 0.01, -2.5, false));
    const wallM = M(0xe2d3b3);
    home.add(mesh(new THREE.BoxGeometry(4.0, 3.4, 0.3), wallM, -2.6, 1.7, -6.2), mesh(new THREE.BoxGeometry(4.0, 3.4, 0.3), wallM, 2.6, 1.7, -6.2), mesh(new THREE.BoxGeometry(1.2, 1.2, 0.3), wallM, 0, 2.8, -6.2));
    home.add(mesh(new THREE.BoxGeometry(9.5, 0.35, 1.6), M(0x8a3a24), 0, 3.5, -5.8));
    home.add(mesh(new THREE.PlaneGeometry(1.2, 2.2), B(0xffcf8a, { tm: false }), 0, 1.1, -6.6, false));
    [-2.6, 2.6].forEach((x) => home.add(mesh(new THREE.PlaneGeometry(1.0, 0.9), B(0xffc977, { tm: false }), x, 1.9, -6.04, false)));
    for (let i = 0; i < 9; i++) home.add(ball(0.06, M(i % 2 ? 0x2f7d32 : 0xf59e0b), -0.6 + i * 0.15, 2.25 - Math.sin((i / 8) * Math.PI) * 0.1, -6.02, 0.6, 1.3, 0.4, 8));
    const porch = new THREE.PointLight(0xffc27a, 35, 14, 1.6); porch.position.set(0, 2.6, -5.2); porch.castShadow = true; home.add(porch);
    const tk = new THREE.Group(); tk.position.set(-2.2, 0, -3.2);
    tk.add(mesh(new RoundedBoxGeometry(0.6, 0.9, 0.6, 2, 0.04), M(0xd77a3c), 0, 0.45, 0), mesh(new THREE.IcosahedronGeometry(0.32, 1), M(0x2f6b33, { flat: true }), 0, 1.1, 0)); home.add(tk);
    for (let i = 0; i < 9; i++) { const k = rnd(); home.add(mesh(new THREE.ConeGeometry(1.2, 4 + k * 3, 8), M(0x0f2016, { flat: true }), -10 + i * 2.5 + (i > 3 ? 4 : 0), 2 + k * 1.5, -9 - rnd() * 3)); }
  }

  // ----- set 5: studio for the 3D phone
  const studio = new THREE.Scene(); studio.environment = envTex; studio.environmentIntensity = 0.9;
  const heroCam = new THREE.PerspectiveCamera(28, W / H, 0.1, 50); heroCam.position.set(0, 0, 4.6); heroCam.lookAt(0, 0, 0);
  const heroPhone = new THREE.Group(), screenMats = new Map();
  {
    studio.background = canvasTex(4, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#f6f5f2"); gr.addColorStop(1, "#e6e4df"); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); });
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2.5, 4, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); studio.add(key);
    const rim = new THREE.DirectionalLight(0xffe0ea, 1.0); rim.position.set(-4, 2, -3); studio.add(rim);
    const floor = mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.1 }), 0, -1.05, 0, false); floor.rotation.x = -Math.PI / 2; studio.add(floor);
    heroPhone.add(mesh(new RoundedBoxGeometry(0.78, 1.6, 0.085, 8, 0.11), new THREE.MeshPhysicalMaterial({ color: 0x2b2b30, metalness: 0.85, roughness: 0.28, clearcoat: 0.6 })));
    heroPhone.add(mesh(new RoundedBoxGeometry(0.76, 1.58, 0.01, 8, 0.1), new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.08, clearcoat: 1 }), 0, 0, 0.039, false));
    const shape = new THREE.Shape(), w = 0.71, h = 1.53, r = 0.085;
    shape.moveTo(-w / 2 + r, -h / 2); shape.lineTo(w / 2 - r, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); shape.lineTo(w / 2, h / 2 - r); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2); shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); shape.lineTo(-w / 2, -h / 2 + r); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const sg = new THREE.ShapeGeometry(shape, 12), uv = sg.attributes.uv, p = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    const screen = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); screen.position.z = 0.0445; heroPhone.add(screen); heroPhone.userData.screen = screen;
    heroPhone.add(mesh(new RoundedBoxGeometry(0.2, 0.055, 0.004, 4, 0.027), B(0x000000), 0, 0.69, 0.047, false));
    [[0.39, 0.3, 0.16], [0.39, 0.05, 0.12], [-0.39, 0.32, 0.1]].forEach(([x, y, hh]) => heroPhone.add(mesh(new RoundedBoxGeometry(0.012, hh, 0.03, 2, 0.005), M(0x3a3a40, { m: 0.8, r: 0.3 }), x, y, 0)));
    studio.add(heroPhone);
  }

  // ---------------------------------------------------------------- shots
  let active = ghat, bloomK = 0.6;
  const look = (p, t) => { camera.position.set(...p); camera.lookAt(...t); };
  function moonFollow(scene, x, z) { const m = scene.userData.moon; if (!m) return; m.position.set(x - 8, 14, z + 6); m.target.position.set(x, 0, z); m.target.updateMatrixWorld(); }
  function put(P, scene, x, z, yaw) { scene.add(P.root); P.root.position.set(x, 0, z); P.root.rotation.y = yaw; }
  function only(...keep) { PEOPLE.forEach((P) => { if (!keep.includes(P) && P.root.parent) P.root.parent.remove(P.root); }); if (!keep.includes(auto) && auto.parent) auto.parent.remove(auto); }

  const shots = {
    open(lt) {
      active = ghat; only(girl); bloomK = 0.7;
      const z = -16 + lt * 1.05, x = fx(z) + 1.6;
      put(girl, ghat, x, z, Math.atan(dfx(z)));
      pose(girl, { phase: ((lt * 1.05) / STRIDE) * Math.PI * 2, amp: 0.85, phone: 1, pitch: 0.1, t: lt });
      girl.screen.material.color.set(lt > 4.0 ? 0xff7a7a : 0x9fd8ff);
      const k = ease(lt / 6.5);
      look([x + lerp(0.6, 1.8, k), lerp(4.2, 1.55, k), z + lerp(13, 4.2, k)], [x, lerp(0.9, 1.25, k), z]);
      moonFollow(ghat, x, z);
    },
    zero(lt) {
      active = ghat; only(girl); bloomK = 0.8;
      const z = 9 + Math.min(lt, 1.4) * 0.6, x = fx(z) + 1.2;
      put(girl, ghat, x, z, Math.atan(dfx(z)) + 0.25 * ramp(lt, 2, 3.5));
      pose(girl, { phase: ((Math.min(lt, 1.4) * 0.6) / STRIDE) * Math.PI * 2, amp: lerp(0.7, 0, ramp(lt, 0, 1.4)), phone: 1, yaw: 0.3 * ramp(lt, 2.2, 3.4), t: lt });
      girl.screen.material.color.set(0x9fd8ff);
      look([x - 1.25 - lt * 0.12 + Math.sin(lt * 0.6) * 0.1, 1.85 + lt * 0.03, z - 2.4 - lt * 0.15], [x + 2.6, 1.0, z + 12]);
      moonFollow(ghat, x, z + 6);
    },
    voice(lt) {
      active = city; only(girl, man); bloomK = 0.7;
      const stopA = 3.0, runA = 4.4;
      const dist = lt < stopA ? lt * 1.15 : lt < runA ? stopA * 1.15 + (lt - stopA) * 0.15 : stopA * 1.15 + 0.2 + (lt - runA) * 3.4;
      const gz = -18 + dist, gx = 5.4, running = clamp((lt - runA) / 0.6);
      put(girl, city, gx, gz, 0);
      pose(girl, { phase: (dist / (STRIDE * (1 + running * 0.5))) * Math.PI * 2, amp: lt < stopA ? 0.85 : lt < runA ? 0.15 : 1.0, run: running, phone: ramp(lt, 3.0, 3.5) * (1 - running * 0.4), yaw: lt < runA ? Math.PI * 0.62 * ramp(lt, 2.0, 2.7) * (1 - ramp(lt, 3.6, 4.2)) : 0, fear: ramp(lt, 3.0, 3.3) * (1 - ramp(lt, 3.6, 4.2)) * 0.3, t: lt });
      girl.screen.material.color.set(lt > 3.3 ? 0xff4d6d : 0x9fd8ff);
      const mdist = Math.min(lt, 6) * 1.25 + Math.max(0, lt - 6) * 0.2;
      put(man, city, 5.6, -25.5 + mdist, 0); pose(man, { phase: (mdist / 1.6) * Math.PI * 2, amp: lt < 6 ? 0.8 : lerp(0.8, 0, clamp(lt - 6)), lean: 0.05, t: lt });
      placeCityLights(gz);
      const shake = lt > 3.2 && lt < 3.9 ? Math.sin(lt * 70) * 0.04 * (3.9 - lt) : 0;
      look([4.2 + shake, 1.55 + shake, gz + lerp(5.2, 7.5, running)], [gx - 0.2, 1.1, gz - 3]);
      moonFollow(city, gx, gz);
    },
    run(lt) { shots.voice(4.4 + lt * 0.8); },
    walk(lt) {
      active = city; only(girl); bloomK = 0.7;
      const stop = 5.0, d = lt < stop ? lt * 1.1 : stop * 1.1 + 0.3 * ease((lt - stop) / 0.8), gz = -30 + d, gx = 5.2;
      put(girl, city, gx, gz, 0);
      pose(girl, { phase: (d / STRIDE) * Math.PI * 2, amp: lt < stop ? 0.85 : lerp(0.85, 0, ramp(lt, stop, stop + 0.8)), yaw: lt > 5.6 ? 0.7 * Math.sin((lt - 5.6) * 1.3) : 0, pitch: -0.05, t: lt });
      const near = placeCityLights(gz + 2), flick = lt > 5.2 ? (Math.sin(lt * 41) > 0.2 || lt > 6.0 ? 0 : 1) : 1;
      city.userData.lights[0].intensity = 70 * flick; near[0].bulb.visible = flick > 0;
      look([gx - 4.6, 1.45, gz + 0.8 + lt * 0.08], [gx, 1.15, gz + 0.6]);
      moonFollow(city, gx, gz);
    },
    tv(lt) {
      active = room; only(girl); bloomK = 0.35;
      put(girl, room, -1.95, -0.6, Math.PI / 2); pose(girl, { sit: 1, yaw: -0.05, pitch: 0.05, t: lt }); girl.phone.visible = false;
      drawTV(lt); room.userData.tableScreen.material.color.set(lt > 1.4 && lt < 4 ? 0x5a7bd6 : 0x2b3550);
      const k = ease(lt / 5);
      look([lerp(0.9, 0.5, k), 1.55, lerp(3.4, 2.6, k)], [-0.3, 0.85, -0.6]);
    },
    busstop(lt) {
      active = city; only(girl, man); bloomK = 0.7;
      const walkT = 4.2, d = Math.max(0, lt - walkT), gz = -12.6 + d, gx = -5.5, ear = ramp(lt, 3.2, 3.8);
      put(girl, city, gx, gz, lt < walkT ? (Math.PI / 2) * (1 - ramp(lt, 3.6, walkT)) : 0);
      pose(girl, { phase: (d / STRIDE) * Math.PI * 2, amp: lt < walkT ? 0 : 0.8, phone: lt < 3.2 ? ramp(lt, 2.6, 3.0) * (1 - ear) : 0, ear, yaw: lt < 2.4 ? -0.5 * ramp(lt, 0.8, 1.6) : 0, t: lt });
      girl.screen.material.color.set(lt > 2.5 && lt < 3.3 ? 0x7dffb0 : 0x9fd8ff);
      const near = lt < walkT, md = near ? Math.min(lt, 1.6) : Math.max(0, lt - 6.5) * 0.7;
      put(man, city, near ? -4.4 : -5.0, near ? -15.0 + md : -13.4 + md, near ? -0.9 : 0);
      pose(man, { phase: md * 4, amp: (near && lt < 1.6) || lt > 6.5 ? 0.7 : 0, lean: 0.08, t: lt });
      placeCityLights(gz);
      const k = ease(lt / 9);
      look([gx + 1.8 - k * 0.6, 1.6, gz + 5.5 - k * 0.4], [gx, 1.15, gz - 0.6]);
      moonFollow(city, gx, gz);
    },
    cab(lt) {
      active = city; only(girl, driver, auto); bloomK = 0.75;
      const z = -40 + lt * 4.2, x = 2.0;
      city.add(auto); auto.position.set(x, 0, z);
      auto.add(driver.root); driver.root.position.set(0, -0.32, 0.55); driver.root.rotation.y = 0; pose(driver, { sit: 1, t: lt });
      auto.add(girl.root); girl.root.position.set(0.15, -0.16, -0.55); girl.root.rotation.y = 0; pose(girl, { sit: 1, phone: 1, t: lt });
      placeCityLights(z);
      look([x - 1.4 + Math.sin(lt * 0.4) * 0.3, 2.5 + Math.sin(lt * 9) * 0.01, z - 8.5 + ramp(lt, 0, 3) * 1.2], [x + 0.2, 0.7, z + 2]);
      moonFollow(city, x, z);
    },
    mother(lt) {
      active = room; only(mum); bloomK = 0.35;
      put(mum, room, -1.95, -0.6, Math.PI / 2);
      pose(mum, { sit: 1, cradle: 1, pitch: 0.25 - 0.3 * ramp(lt, 1.0, 1.6) * (1 - ramp(lt, 5, 5.6)), yaw: 0.25 * ramp(lt, 1.0, 1.6) * (1 - ramp(lt, 5, 5.6)), sway: Math.sin(lt * 1.7) * 0.035, t: lt });
      drawTV(-10); room.userData.tableScreen.material.color.set(lt > 1 ? 0xff6b8a : 0x2b3550);
      const k = ease(lt / 7);
      look([lerp(-0.2, -0.65, k), 1.35 - k * 0.05, lerp(1.9, 1.25, k)], [-1.95, 0.95, -0.6]);
    },
    end(lt) {
      active = home; only(girl, amma); bloomK = 0.65;
      const d = Math.min(lt, 3.6) * 1.05, gz = 1.2 - d;
      put(girl, home, 0.15, gz, Math.PI); pose(girl, { phase: (d / STRIDE) * Math.PI * 2, amp: lerp(0.85, 0, ramp(lt, 3.2, 3.8)), t: lt });
      put(amma, home, 0, -5.9, 0); pose(amma, { t: lt });
      amma.arms.forEach((m) => m.upper.rotation.set(-0.5 * ramp(lt, 2.4, 3.4), 0, m.s * -0.5 * ramp(lt, 2.4, 3.4)));
      look([1.6, 1.7, 5.4 - lt * 0.25], [0, 1.3, -4]);
      moonFollow(home, 0, -2);
    },
  };
  const _v = new THREE.Vector3();
  function draw(scene, cam, k) { renderPass.scene = scene; renderPass.camera = cam; bloom.strength = k; bloom.enabled = k > 0; composer.render(); }
  return {
    canvas,
    render(shot, lt) { girl.phone.visible = true; shots[shot](lt); draw(active, camera, bloomK); return canvas; },
    // the 3D phone in the studio, showing a 2D canvas as its screen
    hero(o) {
      let mat = screenMats.get(o.screen);
      if (!mat) { const t = new THREE.CanvasTexture(o.screen); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); screenMats.set(o.screen, mat); }
      mat.map.needsUpdate = true; heroPhone.userData.screen.material = mat;
      heroPhone.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0); heroPhone.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); heroPhone.scale.setScalar(o.s ?? 1);
      draw(studio, heroCam, 0); return canvas;
    },
    project(who, y = 1.7) { const P = who === "man" ? man : girl; P.root.updateMatrixWorld(); _v.set(0, y, 0).applyMatrix4(P.root.matrixWorld).project(camera); return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H }; },
    projectObj() { const o = auto.userData.plate; o.updateMatrixWorld(); _v.setFromMatrixPosition(o.matrixWorld).project(camera); return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H }; },
    info: () => renderer.getContext().getParameter(renderer.getContext().VERSION),
  };
}
