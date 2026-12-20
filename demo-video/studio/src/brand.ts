// Everything project-specific except colours (theme.ts), fonts (fonts.ts) and the scenes (timeline.json).
export const BRAND = {
  // Small wordmark top-left during content scenes; the accent part is drawn in the accent colour.
  wordmark: 'KAUMARI RAKSHA',
  wordmarkAccent: 'MOTHER:001',
  // The app icon (berry shield) on the title cards.
  logo: 'logo.png',
  consoleLabel: 'admin.mother001 · Control room (demo data)',
  // Height / width of the iPhone recordings (iPhone 18 Pro Max: 956 x 440 pt).
  screenAspect: 2868 / 1320,
  // One entry per device. A clip picks one with "d" in timeline.json; the first is the default.
  // finish: graphite | gold | silver | blue | rose | plum.  kind: phone (default) | watch
  devices: {
    user: { label: 'Sravani  ·  iPhone 18 Pro Max', finish: 'plum', kind: 'phone' },
    contact: { label: 'Amma, trusted contact  ·  iPhone 17', finish: 'silver', kind: 'phone' },
    watch: { label: 'Apple Watch Series 12', finish: 'plum', kind: 'watch' },
  },
} as const;
