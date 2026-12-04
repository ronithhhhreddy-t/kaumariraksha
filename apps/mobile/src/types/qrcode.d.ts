// Pure-JS QR encoder from the 'qrcode' package (no Node / DOM APIs), used to draw child-safety tags.
declare module 'qrcode/lib/core/qrcode' {
  export function create(text: string, opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): { modules: { size: number; data: Uint8Array } };
}
