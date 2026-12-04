// More tab: everything in the app in one calm directory, the same inventory as the ☰ drawer and the web sidebar
// (src/nav/config.ts). Profile at the top, a search field, then Protect · Locate · Nurture · Empower · Account.
import { useState } from 'react';
import { TextInput, View, Pressable } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Screen, Card, T, Icon } from '../../../src/ui';
import { Pill } from '../../../src/nav/kit';
import { NavGroupCard } from '../../../src/nav/nav-list';
import { NAV, searchNav } from '../../../src/nav/config';
import { useStore } from '../../../src/state/store';
import { useSession } from '../../../src/platform/auth';
import { useTheme, useT, radii, space } from '../../../src/theme';

export default function More() {
  const router = useRouter();
  const { c } = useTheme();
  const { t, tr } = useT();
  const [q, setQ] = useState('');
  const name = useStore((s) => s.profile.name);
  const demo = useStore((s) => s.settings.demo);
  const session = useSession();
  const groups = (q.trim() ? searchNav(q) : NAV).filter((g) => g.id !== 'dashboard');
  return (
    <>
      <Stack.Screen options={{ title: t('tabMore') }} />
      <Screen>
        <Card onPress={() => router.push('/(tabs)/more/account')} a11y={tr('Your account', 'మీ ఖాతా', 'आपका खाता')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <T v="h2" color={c.accent}>{(name || 'M').trim().charAt(0).toUpperCase()}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T w="bold">{name || tr('Your profile', 'మీ ప్రొఫైల్', 'आपकी प्रोफ़ाइल')}</T>
              <T v="small" muted>{session ? tr(`Signed in · ${session.user.email}`, `సైన్ ఇన్ · ${session.user.email}`, `साइन इन · ${session.user.email}`) : tr('Guest · data stays on this phone · tap to sign in', 'అతిథి · డేటా ఈ ఫోన్‌లోనే', 'अतिथि · डेटा इसी फ़ोन पर')}</T>
            </View>
            {demo ? <Pill tone="warn" text="DEMO" /> : null}
            <Icon name="chevron.right" size={12} color={c.muted} />
          </View>
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.md, height: 44, borderRadius: radii.md, backgroundColor: c.surface2 }}>
          <Icon name="magnifyingglass" size={15} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tr('Search features', 'ఫీచర్లు వెతకండి', 'फ़ीचर खोजें')} placeholderTextColor={c.muted}
            style={{ flex: 1, color: c.ink, fontSize: 16 }} returnKeyType="search" clearButtonMode="while-editing" accessibilityLabel={tr('Search features', 'ఫీచర్లు వెతకండి', 'फ़ीचर खोजें')} />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel={tr('Clear', 'తొలగించు', 'साफ़ करें')}><Icon name="xmark.circle.fill" size={16} color={c.muted} /></Pressable> : null}
        </View>
        {groups.length ? groups.map((g) => <NavGroupCard key={g.id} group={g} />) : (
          <T muted center style={{ marginTop: 24 }}>{tr('Nothing matches. Try another word.', 'ఏదీ సరిపోలలేదు. ఇంకో మాట ప్రయత్నించండి.', 'कुछ नहीं मिला। कोई और शब्द आज़माएँ।')}</T>
        )}
      </Screen>
    </>
  );
}
