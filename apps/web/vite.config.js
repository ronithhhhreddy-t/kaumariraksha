import { defineConfig, loadEnv } from 'vite';

/** Tighten the Content-Security-Policy for production: the app may only connect to itself, the configured
 *  Supabase project and the legacy n8n origin (no wildcard https:). Dev keeps the Vite HMR websocket and
 *  the local Supabase stack (127.0.0.1:54321). */
function cspPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  let n8nOrigin = '';
  try { if (env.VITE_N8N_URL) n8nOrigin = new URL(env.VITE_N8N_URL).origin; } catch { /* invalid URL: no extra origin */ }
  // Supabase (accounts, live tracking, realtime): https for REST / Auth / Functions, wss for Realtime
  let sbOrigins = '';
  try { if (env.VITE_SUPABASE_URL) { const u = new URL(env.VITE_SUPABASE_URL); sbOrigins = ` ${u.origin} wss://${u.host}`; } } catch { /* invalid URL */ }
  return {
    name: 'mother001-csp',
    transformIndexHtml(html) {
      const connect = mode === 'production'
        ? `connect-src 'self'${n8nOrigin ? ' ' + n8nOrigin : ''}${sbOrigins}`
        : `connect-src 'self'${n8nOrigin ? ' ' + n8nOrigin : ''}${sbOrigins} http://127.0.0.1:54321 ws://localhost:* ws://127.0.0.1:*`;
      return html.replace(/connect-src [^;]+/, connect);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [cspPlugin(mode)],
  server: {
    port: 5173,
    host: '127.0.0.1',
    hmr: { host: '127.0.0.1' },
    watch: { ignored: ['**/film/**', '**/legacy/**', '**/docs/**'] },
  },
  optimizeDeps: { entries: ['index.html'], include: ['leaflet', 'leaflet.heat', 'qrcode', '@supabase/supabase-js'] },
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
}));
