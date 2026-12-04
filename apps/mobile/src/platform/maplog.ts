// MapLibre logs every non-fatal style or network problem (a missing glyph range, a tile that failed while
// offline, an empty native message) with console.error, which opens the red LogBox in development even
// though the map keeps working. This handler keeps real errors visible and turns the known, harmless ones
// into one quiet warning each, so a demo isn't interrupted by a red screen.
import { LogManager } from '@maplibre/maplibre-react-native';

const HARMLESS = [
  /Failed to load glyph range/i, // font range missing on the glyph server: labels fall back, map still draws
  /HTTP status code 404/i,
  /Request failed due to a permanent error/i, // tile fetch cancelled or failed (offline, moving fast)
  /The Internet connection appears to be offline/i,
  /unsupported URL/i,
];
const seen = new Set<string>();
let installed = false;

export function installMapLogFilter(): void {
  if (installed) return;
  installed = true;
  LogManager.setLogLevel('warn');
  LogManager.onLog(({ level, message, tag }) => {
    const text = String(message ?? '').trim();
    if (level !== 'error' && level !== 'warn') return true; // drop info/debug chatter
    if (!text) return true; // MapLibre sometimes sends an empty error line; nothing to act on
    if (HARMLESS.some((re) => re.test(text))) {
      const key = text.replace(/\d+/g, '#').slice(0, 80);
      if (__DEV__ && !seen.has(key)) { seen.add(key); console.warn(`[map] ${tag}: ${text}`); }
      return true;
    }
    return false; // anything else: default logging (real errors stay visible)
  });
}
