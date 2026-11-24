// Interruptible, velocity-aware springs (Apple's damping-ratio + response model).
// stiffness = (2π / response)², damping coefficient = 4π·ζ / response, mass = 1.

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function spring({ from, to, velocity = 0, response = 0.4, damping = 1, precision = 0.3, onUpdate, onComplete }) {
  const k = (2 * Math.PI / response) ** 2;
  const c = (4 * Math.PI * damping) / response;
  let x = from;
  let v = velocity;
  let last = performance.now();
  let raf = 0;
  let done = false;

  if (reduced()) {
    onUpdate?.(to);
    queueMicrotask(() => onComplete?.());
    return { stop() {}, get value() { return to; }, get velocity() { return 0; } };
  }

  const step = (now) => {
    const dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    const n = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -k * (x - to) - c * v;
      v += a * h;
      x += v * h;
    }
    if (Math.abs(v) < precision * 2 && Math.abs(x - to) < precision) {
      x = to;
      onUpdate?.(x);
      done = true;
      onComplete?.();
      return;
    }
    onUpdate?.(x);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return {
    stop() { cancelAnimationFrame(raf); done = true; },
    get value() { return x; },
    get velocity() { return v; },
    get done() { return done; },
  };
}

/** Where a flick would come to rest (Apple's projection, exponential deceleration). */
export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Progressive resistance past a boundary. */
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Tracks pointer samples to compute release velocity (px/s). */
export class VelocityTracker {
  constructor() { this.samples = []; }
  add(v, t = performance.now()) {
    this.samples.push({ v, t });
    while (this.samples.length > 2 && t - this.samples[0].t > 100) this.samples.shift();
  }
  velocity() {
    const s = this.samples;
    if (s.length < 2) return 0;
    const a = s[0];
    const b = s[s.length - 1];
    const dt = (b.t - a.t) / 1000;
    return dt > 0 ? (b.v - a.v) / dt : 0;
  }
  reset() { this.samples = []; }
}
