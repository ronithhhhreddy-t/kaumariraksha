import type { CSSProperties } from 'react';

// From the app's v5 "Mulberry & Blush" theme (packages/ui-tokens): the deep `plum` gradient for the canvas,
// the berry accent (#c2185b) for the glow, blush from the `orchid` gradient for kickers and lines.
export const C = {
  bg: '#3a1744', // plum mid
  bgMid: '#23102b',
  bgDeep: '#140a19', // outro fade
  accent: '#c2185b', // berry: glow behind the device
  accentLight: '#f3bfd3', // blush: kickers, lines, chips, progress
  orchid: '#a2477f',
  text: '#fbf1f6',
};

export const cssVars = {
  '--accent': C.accent,
  '--accent-light': C.accentLight,
  '--orchid': C.orchid,
  '--text': C.text,
} as CSSProperties;

// A translucent version of a theme colour, e.g. tint('accent-light', 40).
export const tint = (variable: 'accent' | 'accent-light' | 'orchid' | 'text', pct: number) =>
  `color-mix(in srgb, var(--${variable}) ${pct}%, transparent)`;
