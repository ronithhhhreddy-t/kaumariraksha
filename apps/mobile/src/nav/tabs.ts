// The five primary tabs, shared by the iOS native tab bar and the Android glass bar so both platforms have the
// same destinations, order, labels and icons.
import type { SFSymbol } from 'expo-symbols';
import type { i18n } from '@mother/core';

export type TabDef = { name: 'home' | 'protect' | 'map' | 'sakhi' | 'more'; label: i18n.StringKey; icon: SFSymbol; selected: SFSymbol };
export const TABS: TabDef[] = [
  { name: 'home', label: 'tabHome', icon: 'house', selected: 'house.fill' },
  { name: 'protect', label: 'tabProtect', icon: 'shield', selected: 'shield.lefthalf.filled' },
  { name: 'map', label: 'tabMap', icon: 'map', selected: 'map.fill' },
  { name: 'sakhi', label: 'tabSakhi', icon: 'sparkles', selected: 'sparkles' },
  { name: 'more', label: 'tabMore', icon: 'square.grid.2x2', selected: 'square.grid.2x2.fill' },
];

/** Which tab a pathname belongs to ("/protect/walk" → protect). Unknown paths fall back to home. */
export function tabForPath(path: string): TabDef['name'] {
  const first = path.split('/').filter(Boolean)[0];
  return (TABS.find((t) => t.name === first)?.name ?? 'home');
}
