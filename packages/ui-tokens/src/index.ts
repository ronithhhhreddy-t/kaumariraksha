// MOTHER:001 design tokens — one source for the web (CSS variables), React Native (StyleSheet) and the
// Apple Watch (generated Theme.swift: `npm run tokens:swift`). Values come from apps/web/src/styles/tokens.css.
// Look: warm off-white canvas, white cards with hairline borders, black pill controls, gradient "material"
// hero cards (dusk / ember / sky / peach / rose / mint), big numbers with grey decimals, tick bars, dials.

export const light = {
  bg: '#f2f0ed', canvas: '#f7f6f4', surface: '#ffffff', surface2: '#f5f4f2', surface3: '#ebe9e6',
  ink: '#111114', ink2: '#4a4a52', muted: '#94949c', line: 'rgba(17,17,20,0.07)', line2: 'rgba(17,17,20,0.13)',
  accent: '#e5254f', accentInk: '#ffffff', accentSoft: '#fde7ec',
  success: '#12a06a', successSoft: '#e2f5ec', warning: '#e98a0c', warningSoft: '#fdf0db',
  info: '#6e56cf', infoSoft: '#eeebfb', sky: '#2f7bff', skySoft: '#e5efff',
  darkCard: '#111114', onDark: '#ffffff', scrim: 'rgba(10,10,14,0.38)',
} as const;

export const dark: Record<keyof typeof light, string> = {
  bg: '#0b0b10', canvas: '#101017', surface: '#17171f', surface2: '#1d1d27', surface3: '#262632',
  ink: '#f4f3f7', ink2: '#c4c3cc', muted: '#7d7c88', line: 'rgba(255,255,255,0.07)', line2: 'rgba(255,255,255,0.14)',
  accent: '#ff3d67', accentInk: '#ffffff', accentSoft: 'rgba(255,61,103,0.16)',
  success: '#2fd08f', successSoft: 'rgba(47,208,143,0.14)', warning: '#ffad3b', warningSoft: 'rgba(255,173,59,0.14)',
  info: '#a08bff', infoSoft: 'rgba(160,139,255,0.16)', sky: '#5a9bff', skySoft: 'rgba(90,155,255,0.16)',
  darkCard: '#000000', onDark: '#ffffff', scrim: 'rgba(0,0,0,0.55)',
};

export type Palette = typeof light;

/** Gradient materials: [start, mid, end] colours + a glow colour, at ~165° (top-left → bottom-right). */
export const gradients = {
  dusk: { stops: ['#06060d', '#15113a', '#3c30b8'], glow: '#8a7bff' },
  ember: { stops: ['#2b0704', '#8e1f0a', '#ef6c25'], glow: '#ffb04a' },
  sky: { stops: ['#03071a', '#0b2785', '#2c78ff'], glow: '#53c8ff' },
  peach: { stops: ['#b4470c', '#e5731d', '#f7a54c'], glow: '#ffffff' },
  rose: { stops: ['#1d040c', '#7d1033', '#e5254f'], glow: '#ff7aa0' },
  mint: { stops: ['#02110c', '#0a4f3b', '#1fae7c'], glow: '#5ef0b8' },
  violet: { stops: ['#241a5e', '#5b4bd6', '#a99bff'], glow: '#c9bfff' },
} as const;
export type GradientName = keyof typeof gradients;

/** Tick-bar colours (the reference dashboard's colour bar). */
export const ticks = ['#e5254f', '#ff7a45', '#ffb020', '#ffd84a', '#7bd67b', '#2fc4a0', '#3aa0ff', '#6e56cf'] as const;

export const radii = { xs: 8, sm: 12, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const fonts = {
  ui: 'PlusJakartaSans_500Medium', uiSemi: 'PlusJakartaSans_600SemiBold', uiBold: 'PlusJakartaSans_700Bold', uiXBold: 'PlusJakartaSans_800ExtraBold',
  num: 'InterTight_600SemiBold', numBold: 'InterTight_700Bold',
  telugu: 'NotoSansTelugu_500Medium', teluguBold: 'NotoSansTelugu_700Bold',
  devanagari: 'NotoSansDevanagari_500Medium', devanagariBold: 'NotoSansDevanagari_700Bold',
} as const;

/** Type scale (pt). Multiply by the user's text-size setting. */
export const type = {
  hero: { size: 44, line: 46, track: -1.2 }, title: { size: 28, line: 32, track: -0.6 }, h2: { size: 21, line: 26, track: -0.3 },
  body: { size: 16, line: 22, track: 0 }, small: { size: 14, line: 19, track: 0 }, caption: { size: 12, line: 16, track: 0.1 },
  bigNumber: { size: 56, line: 58, track: -2 },
} as const;
export const textScales = { normal: 1, large: 1.15, xlarge: 1.3 } as const;

/** Springs: Apple's response + damping-ratio model. Critically damped for normal UI (no bounce). */
export const motion = {
  ui: { response: 0.4, dampingRatio: 1 }, sheet: { response: 0.35, dampingRatio: 0.9 }, press: { response: 0.22, dampingRatio: 1 }, ring: { response: 0.5, dampingRatio: 0.85 },
  holdSosMs: 3000, countdownMs: 10_000,
} as const;

export const minTouch = 48;

/** Flatten a palette into CSS custom properties (web / admin). */
export function cssVars(p: Record<string, string>): string {
  return Object.entries(p).map(([k, v]) => `--${k.replace(/[A-Z0-9]/g, (m) => '-' + m.toLowerCase())}: ${v};`).join('\n');
}
