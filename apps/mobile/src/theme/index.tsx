// Theme + language hooks. Colours, gradients, radii and springs come from @mother/ui-tokens (shared with the
// web app and the Apple Watch). Telugu / Devanagari text automatically switches to the Noto fonts.
import { useColorScheme, AccessibilityInfo, type TextStyle } from 'react-native';
import { useEffect, useState } from 'react';
import { light, dark, fonts, type, textScales, gradients, radii, space, motion, type Palette } from '@mother/ui-tokens';
import { SPRINGS, toStiffnessDamping, i18n } from '@mother/core';
import { useStore } from '../state/store';

export { gradients, radii, space, motion, fonts };
export type { Palette };

export function useTheme() {
  const sys = useColorScheme();
  const pref = useStore((s) => s.settings.theme);
  const scaleKey = useStore((s) => s.settings.textScale);
  const reduceSetting = useStore((s) => s.settings.reduceMotion);
  const [sysReduce, setSysReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSysReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSysReduce);
    return () => sub.remove();
  }, []);
  const isDark = pref === 'auto' ? sys === 'dark' : pref === 'dark';
  const c: Palette = (isDark ? dark : light) as Palette;
  return { c, dark: isDark, scale: textScales[scaleKey], reduceMotion: reduceSetting || sysReduce };
}

/** Reanimated spring config from Apple's response + damping ratio. */
export const springFor = (name: keyof typeof SPRINGS = 'ui') => {
  const { stiffness, damping, mass } = toStiffnessDamping(SPRINGS[name]);
  return { stiffness, damping, mass, overshootClamping: name === 'ui' };
};

const TELUGU = /[ఀ-౿]/;
const DEVANAGARI = /[ऀ-ॿ]/;
export function fontFor(text: string, weight: 'regular' | 'semi' | 'bold' | 'xbold' = 'regular'): string {
  if (TELUGU.test(text)) return weight === 'regular' ? fonts.telugu : fonts.teluguBold;
  if (DEVANAGARI.test(text)) return weight === 'regular' ? fonts.devanagari : fonts.devanagariBold;
  return weight === 'regular' ? fonts.ui : weight === 'semi' ? fonts.uiSemi : weight === 'bold' ? fonts.uiBold : fonts.uiXBold;
}

export const typeStyle = (k: keyof typeof type, scale = 1): TextStyle => ({ fontSize: type[k].size * scale, lineHeight: type[k].line * scale * (k === 'hero' || k === 'bigNumber' ? 1 : 1.12), letterSpacing: type[k].track });

/** t('key') in the user's language; L({en,te,hi}) picks the right string from data. */
export function useT() {
  const lang = useStore((s) => s.settings.lang);
  return {
    lang,
    t: (k: i18n.StringKey, vars?: Record<string, string | number>) => i18n.t(k, lang, vars),
    L: (o: Parameters<typeof i18n.L>[0]) => i18n.L(o, lang),
    /** inline translation for screen copy: tr('English', 'తెలుగు', 'हिन्दी') */
    tr: (en: string, te: string, hi: string) => (lang === 'te' ? te : lang === 'hi' ? hi : en),
  };
}
