// Grouped list of menu items read from src/nav/config.ts: the More tab shows every group, the Protect tab shows its
// own tools. One card per group with hairline dividers (no card-in-card), honest status notes, PIN lock icon.
import { Fragment } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Icon } from '../ui';
import { Line, Divider, Pill } from './kit';
import { useTheme, useT } from '../theme';
import type { NavGroup } from './config';

const TINT: Record<NavGroup['id'], 'accent' | 'info' | 'sky' | 'success' | 'warning' | 'ink2'> = {
  dashboard: 'ink2', emergency: 'accent', travel: 'sky', private: 'info', support: 'success', account: 'ink2',
};

export function NavGroupCard({ group, showTitle = true }: { group: NavGroup; showTitle?: boolean }) {
  const router = useRouter();
  const { c } = useTheme();
  const { lang, tr } = useT();
  const tint = c[TINT[group.id]];
  return (
    <View style={{ gap: 8 }}>
      {showTitle ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginTop: 6 }}>
          <Icon name={group.icon} size={14} color={tint} />
          <T v="caption" w="bold" color={c.muted} style={{ letterSpacing: 0.8 }}>{group.title[lang].toUpperCase()}</T>
        </View>
      ) : null}
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {group.items.map((i, n) => (
          <Fragment key={i.id}>
            {n ? <Divider /> : null}
            <Line icon={i.icon} tint={tint} title={i.label[lang]} sub={i.status !== 'ready' ? i.note : i.hint?.[lang]}
              right={i.status === 'blocked' ? <Pill tone="muted" text={tr('Limited', 'పరిమితం', 'सीमित')} /> : i.pin ? <Icon name="lock.fill" size={12} color={c.muted} /> : undefined}
              onPress={() => router.navigate(i.route as never, { withAnchor: true })} />
          </Fragment>
        ))}
      </Card>
    </View>
  );
}
