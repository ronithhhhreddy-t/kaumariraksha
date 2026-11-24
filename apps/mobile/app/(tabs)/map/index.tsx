// Safe Map — MapLibre with open vector tiles (OpenFreeMap, OSM data, attribution shown). Modes: Explore,
// Safety (heat + staffed help + score), 2D / 3D (pitch 60°, building extrusions). Satellite / Transit are
// shown as unavailable: no imagery or APSRTC feed with a licence that allows app use was found.
// Bottom sheet with search, nearest staffed help, the "Am I safe here?" score and offline packs.
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, TextInput, ScrollView, Linking } from 'react-native';
import { Stack } from 'expo-router';
import { Map, Camera, GeoJSONSource, Layer, OfflineManager, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Network from 'expo-network';
import { computeScore, nearest, haversine, bearing, compassPoint, formatDistance, data, type Fix } from '@mother/core';
import { T, Card, Row, Icon, Tag, Button, Dial, ListRow, Banner } from '../../../src/ui';
import { BottomSheet } from '../../../src/ui/sheet';
import { useStore } from '../../../src/state/store';
import { currentFix, setSimulated, usingDemo } from '../../../src/platform/location';
import { useT, useTheme } from '../../../src/theme';

const STYLES = { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'https://tiles.openfreemap.org/styles/dark' };
type HP = { id: string; type: string; name: { en: string; te?: string; hi?: string }; lat: number; lng: number; phone?: string; staffed24x7?: boolean; verified?: boolean | string };
const HELP = data.HELP_POINTS as unknown as HP[];
const PACKS = [
  { id: 'vizag', name: 'Visakhapatnam city', bounds: [83.15, 17.62, 83.42, 17.85] as [number, number, number, number] },
  { id: 'araku', name: 'Araku & Ananthagiri ghats', bounds: [82.78, 18.15, 83.05, 18.4] as [number, number, number, number] },
  { id: 'paderu', name: 'Paderu', bounds: [82.6, 17.98, 82.75, 18.12] as [number, number, number, number] },
  { id: 'anakapalli', name: 'Anakapalli', bounds: [82.95, 17.63, 83.06, 17.73] as [number, number, number, number] },
];

export default function SafeMap() {
  const { t, tr, L } = useT();
  const { c, dark } = useTheme();
  const cam = useRef<CameraRef>(null);
  const [mode, setMode] = useState<'explore' | 'safety'>('safety');
  const [threeD, setThreeD] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [q, setQ] = useState('');
  const [hour, setHour] = useState(new Date().getHours());
  const [packs, setPacks] = useState<Record<string, number>>({});
  const [packMsg, setPackMsg] = useState<string | null>(null);
  const reports = useStore((s) => s.reports);
  const demo = useStore((s) => s.settings.demo);
  useEffect(() => { currentFix().then(setFix); }, []);

  const allReports = useMemo(() => [...reports, ...(demo ? (data.demoReports() as never[]) : [])] as { lat: number; lng: number; severity: number; category: string; createdAt: number }[], [reports, demo]);
  const score = useMemo(() => {
    if (!fix) return null;
    const d = new Date(); d.setHours(hour, 0, 0, 0);
    return computeScore({ at: fix, date: d, reports: allReports, helpPoints: HELP });
  }, [fix, hour, allReports]);
  const helpGeo = useMemo(() => ({ type: 'FeatureCollection' as const, features: HELP.map((p) => ({ type: 'Feature' as const, id: p.id, properties: { name: p.name.en, type: p.type, staffed: p.staffed24x7 ? 1 : 0 }, geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] } })) }), []);
  const heatGeo = useMemo(() => ({ type: 'FeatureCollection' as const, features: allReports.map((r, i) => ({ type: 'Feature' as const, id: i, properties: { w: r.severity }, geometry: { type: 'Point' as const, coordinates: [r.lng, r.lat] } })) }), [allReports]);
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = HELP.filter((p) => !needle || `${p.name.en} ${p.type}`.toLowerCase().includes(needle) || (needle.includes('police') && p.type === 'police') || ((needle.includes('phc') || needle.includes('hospital')) && (p.type === 'phc' || p.type === 'hospital')));
    return fix ? list.map((p) => ({ p, d: haversine(fix, p) })).sort((a, b) => a.d - b.d).slice(0, 12) : list.slice(0, 12).map((p) => ({ p, d: NaN }));
  }, [q, fix]);
  const staffed = fix ? nearest(fix, HELP, (p) => Boolean(p.staffed24x7) && p.type !== 'relief') : null;

  const fly = (lng: number, lat: number, zoom = 15) => cam.current?.flyTo({ center: [lng, lat], zoom, pitch: threeD ? 60 : 0, duration: 1200 });
  const toggle3D = () => { setThreeD(!threeD); cam.current?.easeTo({ center: [fix?.lng ?? 83.2185, fix?.lat ?? 17.6868], pitch: threeD ? 0 : 60, zoom: threeD ? 13 : 16, duration: 900 }); };
  const download = async (p: typeof PACKS[number]) => {
    const n = await Network.getNetworkStateAsync();
    if (n.type !== Network.NetworkStateType.WIFI) { setPackMsg(tr('Map packs download on Wi-Fi only.', 'మ్యాప్ ప్యాక్‌లు Wi-Fiలో మాత్రమే.', 'मैप पैक सिर्फ़ Wi-Fi पर।')); return; }
    try {
      await OfflineManager.createPack({ mapStyle: STYLES.light, bounds: p.bounds, minZoom: 10, maxZoom: 15, metadata: { name: p.id } },
        (_pack, status) => setPacks((x) => ({ ...x, [p.id]: Math.round(status.percentage) })),
        (_pack, err) => setPackMsg(err.message));
    } catch (e) { setPackMsg(String((e as Error).message)); }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flex: 1 }}>
        <Map style={{ flex: 1 }} mapStyle={dark ? STYLES.dark : STYLES.light} compass compassPosition={{ top: 110, right: 12 }} attribution attributionPosition={{ bottom: 200, left: 8 }} logo={false}
          onLongPress={(e) => { const [lng, lat] = (e.nativeEvent as unknown as { lngLat: [number, number] }).lngLat ?? [0, 0]; if (usingDemo() && lng) { setSimulated({ lat, lng }); setFix({ lat, lng, acc: 15, demo: true }); } }}>
          <Camera ref={cam} initialViewState={{ center: [83.2185, 17.6868], zoom: 12.5 }} />
          {mode === 'safety' ? (
            <GeoJSONSource id="reports" data={heatGeo}>
              <Layer id="heat" type="heatmap" paint={{ 'heatmap-weight': ['/', ['get', 'w'], 5], 'heatmap-radius': 28, 'heatmap-opacity': 0.65, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.3, '#ffd84a', 0.6, '#ff7a45', 1, '#e5254f'] }} />
            </GeoJSONSource>
          ) : null}
          <GeoJSONSource id="help" data={helpGeo}>
            <Layer id="help-dot" type="circle" paint={{ 'circle-radius': ['case', ['==', ['get', 'staffed'], 1], 8, 6], 'circle-color': ['match', ['get', 'type'], 'police', '#2f7bff', 'osc', '#e5254f', 'phc', '#12a06a', 'hospital', '#12a06a', '#6e56cf'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 }} />
            <Layer id="help-label" type="symbol" minzoom={13} layout={{ 'text-field': ['get', 'name'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top' }} paint={{ 'text-color': dark ? '#fff' : '#111', 'text-halo-color': dark ? '#000' : '#fff', 'text-halo-width': 1.2 }} />
          </GeoJSONSource>
          {fix ? (
            <GeoJSONSource id="me" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [fix.lng, fix.lat] } }}>
              <Layer id="me-halo" type="circle" paint={{ 'circle-radius': 18, 'circle-color': '#2f7bff', 'circle-opacity': 0.18 }} />
              <Layer id="me-dot" type="circle" paint={{ 'circle-radius': 7, 'circle-color': '#2f7bff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 }} />
            </GeoJSONSource>
          ) : null}
        </Map>

        {/* floating controls */}
        <View style={{ position: 'absolute', top: 60, left: 12, right: 12, gap: 8 }}>
          <Row style={{ backgroundColor: c.surface + 'ee', borderRadius: 14, padding: 4, alignSelf: 'flex-start' }}>
            {(['explore', 'safety'] as const).map((m) => <Pressable key={m} onPress={() => setMode(m)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: mode === m ? c.ink : 'transparent' }} accessibilityRole="button"><T v="small" w="semi" color={mode === m ? c.bg : c.ink}>{m === 'explore' ? tr('Explore', 'అన్వేషణ', 'देखें') : tr('Safety', 'భద్రత', 'सुरक्षा')}</T></Pressable>)}
            <Pressable onPress={() => setPackMsg(tr('Satellite and Transit are off: no imagery or APSRTC feed with a licence that allows app use is connected.', 'శాటిలైట్, ట్రాన్సిట్ అందుబాటులో లేవు (లైసెన్స్ ఉన్న డేటా లేదు).', 'सैटेलाइट और ट्रांज़िट बंद हैं (लाइसेंस वाला डेटा नहीं)।'))} style={{ paddingHorizontal: 12, paddingVertical: 7 }}><T v="small" color={c.muted}>Satellite · Transit</T></Pressable>
          </Row>
          <Row style={{ alignSelf: 'flex-end', flexDirection: 'column', gap: 8 }}>
            <Pressable onPress={toggle3D} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={threeD ? '2D' : '3D'}><T w="bold">{threeD ? '2D' : '3D'}</T></Pressable>
            <Pressable onPress={() => fix && fly(fix.lng, fix.lat, 15.5)} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="My location"><Icon name="location.fill" color={c.sky} /></Pressable>
          </Row>
        </View>

        <BottomSheet>
          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 200 }} keyboardShouldPersistTaps="handled">
            <Row style={{ backgroundColor: c.surface2, borderRadius: 14, paddingHorizontal: 12 }}>
              <Icon name="magnifyingglass" color={c.muted} size={16} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr('Search help points: police, PHC, One Stop Centre', 'సహాయ కేంద్రాలు వెతకండి', 'मदद केंद्र खोजें')} placeholderTextColor={c.muted} style={{ flex: 1, paddingVertical: 12, fontSize: 16, color: c.ink }} accessibilityLabel="Search" />
            </Row>
            {score ? (
              <Card>
                <Row>
                  <Dial value={score.score} size={110} label={t('amISafe')} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Tag text={score.band === 'green' ? t('safe') : score.band === 'amber' ? t('careful') : t('unsafe')} tone={score.band === 'green' ? 'ok' : score.band === 'amber' ? 'warn' : 'bad'} />
                    {score.reasons.slice(0, 4).map((r) => <T key={r.text} v="caption" muted>{r.delta ? `${r.delta} · ` : ''}{r.text}</T>)}
                  </View>
                </Row>
                <Row>{[8, 13, 18, 21, 23].map((h) => <Button key={h} small kind={hour === h ? 'primary' : 'soft'} title={`${h}:00`} onPress={() => setHour(h)} />)}</Row>
                {demo ? <T v="caption" muted>{tr('Demo: reports are synthetic. Long-press the map to move.', 'డెమో: రిపోర్టులు కల్పితం. మ్యాప్‌పై ఎక్కువసేపు నొక్కి కదలండి.', 'डेमो: रिपोर्ट नकली हैं। मैप पर देर तक दबाकर हिलें।')}</T> : null}
              </Card>
            ) : null}
            {staffed?.item && fix ? (
              <Card onPress={() => fly(staffed.item!.lng, staffed.item!.lat)}>
                <T w="bold">{tr('Nearest staffed 24×7 help', 'దగ్గరి 24×7 సహాయం', 'नज़दीकी 24×7 मदद')}</T>
                <Row><View style={{ transform: [{ rotate: `${bearing(fix, staffed.item)}deg` }] }}><Icon name="location.north.fill" color={c.accent} size={24} /></View><T style={{ flex: 1 }}>{L(staffed.item.name)}</T><T w="semi">{formatDistance(staffed.dist)} {compassPoint(bearing(fix, staffed.item))}</T></Row>
                <T v="caption" muted>{tr('Routing server not connected — straight-line compass guidance (works offline).', 'రూటింగ్ సర్వర్ లేదు — నేరుగా దిశ (ఆఫ్‌లైన్).', 'रूटिंग सर्वर नहीं — सीधी दिशा (ऑफ़लाइन)।')}</T>
              </Card>
            ) : null}
            {results.map(({ p, d }) => (
              <ListRow key={p.id} icon={p.type === 'police' ? 'shield.fill' : p.type === 'osc' ? 'heart.circle.fill' : p.type === 'phc' || p.type === 'hospital' ? 'cross.case.fill' : 'mappin.circle.fill'} title={L(p.name)}
                sub={`${p.type}${p.staffed24x7 ? ' · 24×7' : ''}${Number.isFinite(d) ? ` · ${formatDistance(d)}` : ''}${p.verified === true ? ' · verified' : ' · unverified'}`} onPress={() => fly(p.lng, p.lat)}
                right={p.phone ? <Pressable onPress={() => Linking.openURL(`tel:${p.phone}`)} hitSlop={10} accessibilityLabel={`Call ${L(p.name)}`}><Icon name="phone.fill" color={c.success} /></Pressable> : undefined} />
            ))}
            <Card>
              <T w="bold">{tr('Offline map packs', 'ఆఫ్‌లైన్ మ్యాప్‌లు', 'ऑफ़लाइन मैप')}</T>
              {PACKS.map((p) => <ListRow key={p.id} icon="square.and.arrow.down" title={p.name} sub={packs[p.id] != null ? `${packs[p.id]}%` : tr('≈ 15–60 MB · Wi-Fi only · resumable', '≈ 15–60 MB · Wi-Fi మాత్రమే', '≈ 15–60 MB · सिर्फ़ Wi-Fi')} onPress={() => download(p)} />)}
              {packMsg ? <Banner tone="info" text={packMsg} /> : null}
              <T v="caption" muted>© OpenStreetMap contributors · OpenFreeMap. Help points, helplines and the score work without any map pack.</T>
            </Card>
          </ScrollView>
        </BottomSheet>
      </View>
    </>
  );
}
