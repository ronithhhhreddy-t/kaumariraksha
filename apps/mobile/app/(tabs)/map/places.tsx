// Nearby Help Points and Safe Spaces (one screen, two filters — no second map). Sorted by distance from her
// position; every row says whether the pin is verified or an approximate demo pin, and where it came from.
import { useEffect, useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { data, haversine, formatDistance, type Fix } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider, useDial } from '../../../src/nav/kit';
import { currentFix } from '../../../src/platform/location';
import { useT } from '../../../src/theme';

type HP = { id: string; type: string; name: { en: string; te: string; hi: string }; lat: number; lng: number; staffed24x7?: boolean; hours?: string; verified?: boolean | string; source?: string; phone?: string };
const ICON: Record<string, 'shield.fill' | 'heart.fill' | 'house.fill' | 'cross.case.fill' | 'building.2.fill' | 'antenna.radiowaves.left.and.right' | 'storefront.fill' | 'lifepreserver.fill'> =
  { police: 'shield.fill', osc: 'heart.fill', shelter: 'house.fill', phc: 'cross.case.fill', anganwadi: 'building.2.fill', checkpost: 'antenna.radiowaves.left.and.right', safe: 'storefront.fill', relief: 'lifepreserver.fill' };

export default function Places() {
  const params = useLocalSearchParams<{ type?: string }>();
  const router = useRouter();
  const { tr, L } = useT();
  const dial = useDial();
  const [fix, setFix] = useState<Fix | null>(null);
  const [type, setType] = useState<string>(params.type ?? 'all');
  useEffect(() => { currentFix(4000).then(setFix).catch(() => {}); }, []);
  const types = data.HP_TYPES as Record<string, { label: { en: string; te: string; hi: string } }>;
  const rows = useMemo(() => (data.HELP_POINTS as HP[]).filter((p) => type === 'all' || p.type === type)
    .map((p) => ({ p, d: fix ? haversine(fix, p) : NaN })).sort((a, b) => (a.d || 0) - (b.d || 0)), [type, fix]);
  const safeOnly = params.type === 'safe';
  return (
    <Page title={safeOnly ? tr('Safe Spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित स्थान') : tr('Nearby Help Points', 'దగ్గరి సహాయ కేంద్రాలు', 'पास के सहायता केंद्र')}
      intro={safeOnly ? tr('Shops, pharmacies and hospitals open 24×7 where you can wait safely.', '24×7 తెరిచి ఉండే షాపులు, ఫార్మసీలు — సురక్షితంగా వేచి ఉండవచ్చు.', '24×7 खुली दुकानें, फ़ार्मेसी — जहाँ सुरक्षित रुक सकती हैं।') : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {['all', ...Object.keys(types)].map((k) => <Button key={k} small kind={type === k ? 'primary' : 'soft'} title={k === 'all' ? tr('All', 'అన్నీ', 'सभी') : L(types[k].label)} onPress={() => setType(k)} />)}
      </ScrollView>
      {fix?.demo ? <Note icon="location" text={tr('Distances use the simulated demo location (Visakhapatnam).', 'దూరాలు డెమో స్థానం ఆధారంగా.', 'दूरी डेमो स्थान से है।')} /> : null}
      <Card>
        {rows.length ? rows.map(({ p, d }, i) => (
          <Row key={p.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
            {i ? <Divider /> : null}
            <Line icon={ICON[p.type] ?? 'mappin'} title={L(p.name)} sub={[Number.isFinite(d) ? formatDistance(d) : null, p.staffed24x7 ? '24×7' : p.hours, L(types[p.type]?.label ?? { en: p.type, te: p.type, hi: p.type })].filter(Boolean).join(' · ')}
              right={<Pill tone={p.verified === true ? 'ok' : 'warn'} text={p.verified === true ? tr('Verified', 'ధృవీకరించబడింది', 'सत्यापित') : tr('Unverified', 'ధృవీకరించలేదు', 'असत्यापित')} />}
              onPress={() => router.push(`/(tabs)/map?q=${encodeURIComponent(p.name.en)}` as never)} />
            {p.phone ? <Button small kind="soft" icon="phone.fill" title={p.phone} onPress={() => dial(p.phone!, L(p.name))} /> : null}
          </Row>
        )) : <T muted>{tr('Nothing of this kind in the offline pack.', 'ఈ రకం ఏదీ లేదు.', 'इस तरह का कुछ नहीं।')}</T>}
      </Card>
      <Note text={tr('Most pins are approximate demo locations and are marked “Unverified” until a field check confirms them. Source for each place is kept with the data pack.', 'చాలా పిన్‌లు అంచనా డెమో స్థానాలు — క్షేత్ర తనిఖీ తర్వాతే “ధృవీకరించబడింది”.', 'ज़्यादातर पिन अनुमानित डेमो स्थान हैं — फ़ील्ड जाँच के बाद ही “सत्यापित”।')} />
    </Page>
  );
}
