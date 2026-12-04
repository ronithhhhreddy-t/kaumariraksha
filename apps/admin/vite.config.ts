import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
// Security headers are also set by the static host in production (see apps/admin/README.md):
// CSP (index.html), HSTS, X-Frame-Options DENY / frame-ancestors 'none', Referrer-Policy no-referrer.
// Strict CSP for production builds (dev needs Vite's inline HMR preamble). frame-ancestors is sent as a header.
// connect-src also allows the configured VITE_SUPABASE_URL (a custom domain or a self-hosted project) and its wss.
const cspFor = (supabaseUrl: string) => {
  let extra = '';
  try { const u = new URL(supabaseUrl); if (!u.hostname.endsWith('.supabase.co')) extra = ` ${u.origin} ${u.origin.replace(/^http/, 'ws')}`; } catch { /* not set */ }
  return `default-src 'self'; script-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' https://tiles.openfreemap.org https://*.supabase.co wss://*.supabase.co${extra}; worker-src 'self' blob:; base-uri 'self'; form-action 'self'`;
};
const csp = (policy: string) => ({ name: 'mother-csp', apply: 'build' as const, transformIndexHtml: (html: string) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`) });

export default defineConfig(({ mode }) => ({
  plugins: [react(), csp(cspFor(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? ''))],
  optimizeDeps: { exclude: ['maplibre-gl'] }, // keeps MapLibre's web-worker URL intact in dev
  server: { port: 5174, host: '127.0.0.1', headers: { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
