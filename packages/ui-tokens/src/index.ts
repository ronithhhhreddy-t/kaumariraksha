// MOTHER:001 design tokens — one source for the web (CSS variables), React Native (StyleSheet) and the
// Apple Watch (generated Theme.swift: `npm run tokens:swift`). Values come from apps/web/src/styles/tokens.css.
// Look: warm off-white canvas, white cards with hairline borders, black pill controls, gradient "material"
// hero cards (dusk / ember / sky / peach / rose / mint), big numbers with grey decimals, tick bars, dials.

// v5 palette "Mulberry & Blush" (Dec 2026): blush-white canvas, deep aubergine ink instead of black, a berry
// accent that still reads as urgent for SOS, lavender for information. Feminine but calm and professional.
export const light = {
  bg: '#f6eff3', canvas: '#fbf7f9', surface: '#ffffff', surface2: '#f8f1f5', surface3: '#f0e5ec',
  ink: '#2b1a2e', ink2: '#5e4a62', muted: '#9c8aa0', line: 'rgba(43,26,46,0.07)', line2: 'rgba(43,26,46,0.13)',
  accent: '#c2185b', accentInk: '#ffffff', accentSoft: '#fce4ee',
  success: '#1e9e73', successSoft: '#e1f5ed', warning: '#d9822b', warningSoft: '#fcefdf',
  info: '#7e57c2', infoSoft: '#f0eafb', sky: '#4a6fd8', skySoft: '#e8eefc',
  darkCard: '#2b1a2e', onDark: '#ffffff', scrim: 'rgba(43,26,46,0.38)',
} as const;

export const dark: Record<keyof typeof light, string> = {
  bg: '#120b14', canvas: '#181019', surface: '#211723', surface2: '#2a1e2d', surface3: '#352738',
  ink: '#f8eef4', ink2: '#d4c3cf', muted: '#8f7d8e', line: 'rgba(255,255,255,0.07)', line2: 'rgba(255,255,255,0.14)',
  accent: '#f0508a', accentInk: '#ffffff', accentSoft: 'rgba(240,80,138,0.16)',
  success: '#3ccf98', successSoft: 'rgba(60,207,152,0.14)', warning: '#ffb35a', warningSoft: 'rgba(255,179,90,0.14)',
  info: '#b79cff', infoSoft: 'rgba(183,156,255,0.16)', sky: '#7d9bff', skySoft: 'rgba(125,155,255,0.16)',
  darkCard: '#0c070d', onDark: '#ffffff', scrim: 'rgba(0,0,0,0.55)',
};

export type Palette = typeof light;

/** Gradient materials: [start, mid, end] colours + a glow colour, at ~165° (top-left → bottom-right). */
export const gradients = {
  dusk: { stops: ['#06060d', '#15113a', '#3c30b8'], glow: '#8a7bff' },
  ember: { stops: ['#2b0704', '#8e1f0a', '#ef6c25'], glow: '#ffb04a' },
  sky: { stops: ['#03071a', '#0b2785', '#2c78ff'], glow: '#53c8ff' },
  peach: { stops: ['#b4470c', '#e5731d', '#f7a54c'], glow: '#ffffff' },
  rose: { stops: ['#2a0618', '#8a1747', '#d6336c'], glow: '#ff8fb5' },
  mint: { stops: ['#02110c', '#0a4f3b', '#1fae7c'], glow: '#5ef0b8' },
  violet: { stops: ['#241a5e', '#5b4bd6', '#a99bff'], glow: '#c9bfff' },
  /** v5 main atmosphere: aubergine → orchid → blush (Home and Sakhi hero); glow = soft pink progress */
  orchid: { stops: ['#4a1f52', '#a2477f', '#f3bfd3'], glow: '#ffd3e4' },
  /** v5 deep plum for dark score / status cards (Am I safe here?) */
  plum: { stops: ['#1d0d22', '#3f1a4a', '#7a2f6b'], glow: '#e58bbf' },
  /** atmospheric blue (wellness reference): vertical, deep blue top → sky → pale haze; glow = mint progress */
  ocean: { stops: ['#1557d8', '#2f86f2', '#9fcbff'], glow: '#62f0c8' },
  /** emergency: deep wine → SOS red → warm orange (data-visualisation reference, kept in the SOS family) */
  alarm: { stops: ['#3d0612', '#a3122f', '#ef5a3a'], glow: '#ffb38a' },
} as const;

/** Premium surface treatments (selective glass, dark floating controls). */
export const surfaces = {
  glassLight: 'rgba(255,255,255,0.62)', glassDark: 'rgba(22,22,30,0.55)', glassOnColor: 'rgba(255,255,255,0.18)',
  glassEdge: 'rgba(255,255,255,0.55)', glassEdgeDark: 'rgba(255,255,255,0.14)',
  navDark: '#2b1a2e', navDarkInk: '#ffffff', navDarkMuted: 'rgba(255,255,255,0.55)',
  sheetRadius: 30,
} as const;

/** Semantic status tones used by SOS activity, invitations and system states (never ambiguous). */
export const status = {
  completed: 'success', inProgress: 'sky', waiting: 'warning', needsYou: 'warning', unavailable: 'muted', failed: 'accent', simulated: 'info',
} as const;
export type GradientName = keyof typeof gradients;

/** Tick-bar colours (the reference dashboard's colour bar). */
export const ticks = ['#c2185b', '#ff7a45', '#ffb020', '#ffd84a', '#7bd67b', '#2fc4a0', '#3aa0ff', '#6e56cf'] as const;

export const radii = { xs: 8, sm: 12, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const fonts = {
  ui: 'PlusJakartaSans_500Medium', uiSemi: 'PlusJakartaSans_600SemiBold', uiBold: 'PlusJakartaSans_700Bold', uiXBold: 'PlusJakartaSans_800ExtraBold',
  num: 'InterTight_600SemiBold', numBold: 'InterTight_700Bold',
  telugu: 'NotoSansTelugu_500Medium', teluguBold: 'NotoSansTelugu_700Bold',
  devanagari: 'NotoSansDevanagari_500Medium', devanagariBold: 'NotoSansDevanagari_700Bold',
  /** editorial accent (Latin only): serif italic for single words / short phrases inside headlines */
  serif: 'InstrumentSerif_400Regular', serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

/** Type scale (pt). Multiply by the user's text-size setting. */
export const type = {
  hero: { size: 44, line: 46, track: -1.2 }, title: { size: 28, line: 32, track: -0.6 }, h2: { size: 21, line: 26, track: -0.3 },
  body: { size: 16, line: 22, track: 0 }, small: { size: 14, line: 19, track: 0 }, caption: { size: 12, line: 16, track: 0.1 },
  bigNumber: { size: 56, line: 58, track: -2 },
  display: { size: 38, line: 40, track: -1 }, metric: { size: 72, line: 74, track: -3 },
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
