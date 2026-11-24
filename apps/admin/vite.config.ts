import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Security headers are also set by the static host in production (see apps/admin/README.md):
// CSP (index.html), HSTS, X-Frame-Options DENY / frame-ancestors 'none', Referrer-Policy no-referrer.
// Strict CSP for production builds (dev needs Vite's inline HMR preamble). frame-ancestors is sent as a header.
const CSP = "default-src 'self'; script-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' https://tiles.openfreemap.org https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:; base-uri 'self'; form-action 'self'";
const csp = { name: 'mother-csp', apply: 'build' as const, transformIndexHtml: (html: string) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`) };

export default defineConfig({
  plugins: [react(), csp],
  optimizeDeps: { exclude: ['maplibre-gl'] }, // keeps MapLibre's web-worker URL intact in dev
  server: { port: 5174, host: '127.0.0.1', headers: { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
