// Tiny linear model runtime (multiclass softmax or multi-label sigmoid) over hashed features.
// Weights are int8-quantised per class and stored base64 in JSON (a few hundred KB in total), so the
// models ship inside the web bundle, the React Native bundle and the content pack — no native runtime.
import { featurize, type SparseVec } from './featurize.ts';

export interface LinearModelFile {
  name: string;
  version: string;
  task: 'multiclass' | 'multilabel';
  dim: number;
  classes: string[];
  bias: number[];
  /** per-class dequantisation scale */
  scales: number[];
  /** base64 of Int8Array(classes × dim), row-major by class */
  weights: string;
  /** multilabel only: per-class decision threshold tuned on the validation set */
  thresholds?: number[];
  trainedOn?: string;
  metrics?: Record<string, number>;
}

function b64ToInt8(s: string): Int8Array {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (A.indexOf(clean[i]) << 18) | (A.indexOf(clean[i + 1]) << 12) | ((A.indexOf(clean[i + 2] ?? 'A') & 63) << 6) | (A.indexOf(clean[i + 3] ?? 'A') & 63);
    out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return new Int8Array(out.buffer, 0, o);
}

export class LinearModel {
  readonly file: LinearModelFile;
  private w: Int8Array;
  constructor(file: LinearModelFile) {
    this.file = file;
    this.w = b64ToInt8(file.weights);
    if (this.w.length !== file.classes.length * file.dim) throw new Error(`${file.name}: weight size mismatch`);
  }
  logits(x: SparseVec): number[] {
    const { classes, dim, bias, scales } = this.file;
    return classes.map((_, c) => {
      let s = bias[c];
      const off = c * dim;
      for (const [k, v] of x) s += this.w[off + k] * scales[c] * v;
      return s;
    });
  }
  /** Probabilities per class (softmax for multiclass, sigmoid for multilabel). */
  predictProba(text: string): { label: string; p: number }[] {
    const z = this.logits(featurize(text, this.file.dim));
    let p: number[];
    if (this.file.task === 'multiclass') {
      const m = Math.max(...z);
      const e = z.map((v) => Math.exp(v - m));
      const sum = e.reduce((a, b) => a + b, 0);
      p = e.map((v) => v / sum);
    } else p = z.map((v) => 1 / (1 + Math.exp(-v)));
    return this.file.classes.map((label, i) => ({ label, p: p[i] })).sort((a, b) => b.p - a.p);
  }
  /** Top label (multiclass) */
  predict(text: string): { label: string; p: number } { return this.predictProba(text)[0]; }
  /** Labels above their tuned thresholds (multilabel) */
  predictLabels(text: string): { label: string; p: number }[] {
    const th = this.file.thresholds || this.file.classes.map(() => 0.5);
    const z = this.logits(featurize(text, this.file.dim));
    return this.file.classes.map((label, i) => ({ label, p: 1 / (1 + Math.exp(-z[i])), th: th[i] })).filter((x) => x.p >= x.th).map(({ label, p }) => ({ label, p })).sort((a, b) => b.p - a.p);
  }
}

export function int8ToB64(a: Int8Array): string {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const x = bytes[i]; const y = bytes[i + 1]; const z = bytes[i + 2];
    const n = (x << 16) | ((y ?? 0) << 8) | (z ?? 0);
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (y === undefined ? '=' : A[(n >> 6) & 63]) + (z === undefined ? '=' : A[n & 63]);
  }
  return out;
}
