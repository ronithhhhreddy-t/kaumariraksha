// Sharp stills of the admin portal (demo environment, seeded fake data) for the browser scene.
//   node demo-video/capture/admin.mjs [baseUrl=http://127.0.0.1:5176]
// Needs `npm run dev -w @mother/admin` in demo mode (launch config "admin-demo").
// Writes demo-video/studio/public/console-*.png at 1600x1000 CSS px, 2x device pixels.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const here = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(join(here, '..', '..', 'film', 'render', 'cdp.mjs'));
const base = process.argv[2] ?? 'http://127.0.0.1:5176';
const out = join(here, '..', 'studio', 'public');
mkdirSync(out, { recursive: true });

const b = await launch({ port: 9361, profile: join(here, '..', 'work', 'chrome-admin') });
const { send, evaluate, sleep } = b;
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 2, mobile: false });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });

const go = async (path) => {
  await send('Page.navigate', { url: base + path });
  await sleep(1800);
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(out, name), Buffer.from(r.result.data, 'base64'));
  console.log('wrote', name);
};

await go('/');
// Demo sign-in: pick the control-room responder, any 6 digits (demo only).
await evaluate(`(() => {
  const set = (el, v) => { const p = Object.getPrototypeOf(el); Object.getOwnPropertyDescriptor(p, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const sel = document.querySelector('select'); if (sel) set(sel, 'u-super');
  const code = document.querySelector('input[placeholder="6 digits"]'); if (code) set(code, '123456');
  document.querySelector('button[type=submit]')?.click();
  return !!code;
})()`);
await sleep(1500);

const pages = (process.env.PAGES ?? '/:overview,/incidents:incidents,/map:map,/ai:ai').split(',');
for (const p of pages) {
  const [path, name] = p.split(':');
  await go(path);
  await sleep(1200);
  await shot(`console-${name}.png`);
}
b.close();
