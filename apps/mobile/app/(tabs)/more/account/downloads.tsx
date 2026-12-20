// Offline Downloads: the map packs (MapLibre offline regions) — what is downloaded, its real size and progress,
// download on Wi-Fi only, delete. The Sakhi library, helplines and danger signs are built into the app and need
// no download.
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import * as Network from 'expo-network';
import { OfflineManager } from '@maplibre/maplibre-react-native';
import { Card, T, Row, Button } from '../../../../src/ui';
import { Page, Line, Pill, Note, Divider } from '../../../../src/nav/kit';
import { STYLES, PACKS } from '../../../../src/platform/mappacks';
import { useT } from '../../../../src/theme';
import { log } from '../../../../src/platform/log';
import { VoiceMatrix } from '../../../../src/ui/voice-matrix';

type Info = { state: string; percentage: number; bytes: number };
const mb = (b: number) => `${(b / 1048576).toFixed(b > 10 * 1048576 ? 0 : 1)} MB`;
export default function Downloads() {
  const { tr } = useT();
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const refresh = useCallback(async () => {
    try {
      const packs = await OfflineManager.getPacks();
      const out: Record<string, Info> = {};
      for (const p of packs) { const st = await p.status(); const name = String((p.metadata as { name?: string })?.name ?? ''); if (name) out[name] = { state: String(st.state), percentage: st.percentage, bytes: st.completedResourceSize }; }
      setInfo(out);
    } catch (e) { log.warn('map', 'packs list failed', e); setErr(tr('Could not read the downloaded map packs.', 'డౌన్‌లోడ్ చేసిన మ్యాప్ ప్యాక్‌లు చదవలేకపోయాం.', 'डाउनलोड किए मैप पैक पढ़ नहीं पाए।')); }
  }, [tr]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 2500); return () => clearInterval(t); }, [refresh]);
  const download = async (p: (typeof PACKS)[number]) => {
    const n = await Network.getNetworkStateAsync();
    if (n.type !== Network.NetworkStateType.WIFI) { Alert.alert(tr('Wi-Fi needed', 'Wi-Fi కావాలి', 'वाई-फ़ाई चाहिए'), tr('Map packs download on Wi-Fi only to save your data.', 'డేటా ఆదా కోసం Wi-Fiలో మాత్రమే.', 'डेटा बचाने के लिए सिर्फ़ वाई-फ़ाई पर।')); return; }
    setBusy(p.id);
    try { await OfflineManager.createPack({ mapStyle: STYLES.light, bounds: p.bounds, minZoom: 10, maxZoom: 15, metadata: { name: p.id } }, () => {}, (_pk, e) => { log.warn('map', 'pack failed', e.message); setErr(tr('Could not download this map pack. Check Wi-Fi and free space, then try again.', 'ఈ మ్యాప్ ప్యాక్ డౌన్‌లోడ్ కాలేదు. Wi-Fi, ఖాళీ స్థలం చూసి మళ్లీ ప్రయత్నించండి.', 'यह मैप पैक डाउनलोड नहीं हुआ। वाई-फ़ाई और जगह देखकर फिर कोशिश करें।')); }); }
    catch (e) { log.warn('map', 'pack failed', e); setErr(tr('Could not download this map pack. Check Wi-Fi and free space, then try again.', 'ఈ మ్యాప్ ప్యాక్ డౌన్‌లోడ్ కాలేదు. Wi-Fi, ఖాళీ స్థలం చూసి మళ్లీ ప్రయత్నించండి.', 'यह मैप पैक डाउनलोड नहीं हुआ। वाई-फ़ाई और जगह देखकर फिर कोशिश करें।')); } finally { setBusy(null); refresh(); }
  };
  const remove = (id: string) => Alert.alert(tr('Delete this map pack?', 'ఈ మ్యాప్ ప్యాక్ తొలగించాలా?', 'यह मैप पैक हटाएँ?'), undefined, [
    { text: tr('Cancel', 'రద్దు', 'रद्द'), style: 'cancel' },
    { text: tr('Delete', 'తొలగించు', 'हटाएँ'), style: 'destructive', onPress: async () => { const packs = await OfflineManager.getPacks(); const pk = packs.find((x) => (x.metadata as { name?: string })?.name === id); if (pk) await OfflineManager.deletePack(pk.id); refresh(); } },
  ]);
  const total = Object.values(info).reduce((a, x) => a + x.bytes, 0);
  return (
    <Page title={tr('Offline Downloads', 'ఆఫ్‌లైన్ డౌన్‌లోడ్‌లు', 'ऑफ़लाइन डाउनलोड')}>
      <Card>
        <Row><T w="bold" style={{ flex: 1 }}>{tr('Map packs', 'మ్యాప్ ప్యాక్‌లు', 'मैप पैक')}</T><Pill tone="info" text={mb(total)} /></Row>
        {PACKS.map((p, i) => { const x = info[p.id]; const done = x && x.percentage >= 100; return (
          <View key={p.id}>{i ? <Divider /> : null}
            <Line icon={done ? 'checkmark.circle.fill' : 'map'} title={p.name} sub={x ? (done ? `${tr('Downloaded', 'డౌన్‌లోడ్ అయింది', 'डाउनलोड हुआ')} · ${mb(x.bytes)}` : `${Math.round(x.percentage)}% · ${mb(x.bytes)}`) : tr('Not downloaded · ≈ 15–60 MB', 'డౌన్‌లోడ్ కాలేదు', 'डाउनलोड नहीं')}
              right={x ? <Button small kind="ghost" title={tr('Delete', 'తొలగించు', 'हटाएँ')} onPress={() => remove(p.id)} /> : <Button small kind="soft" title={busy === p.id ? '…' : tr('Download', 'డౌన్‌లోడ్', 'डाउनलोड')} disabled={Boolean(busy)} onPress={() => download(p)} />} />
          </View>); })}
        {err ? <T v="caption" muted>{err}</T> : null}
      </Card>
      <Card>
        <T w="bold">{tr('Built into the app (no download)', 'యాప్‌లోనే ఉన్నవి', 'ऐप में पहले से')}</T>
        <Line icon="sparkles" title={tr('Sakhi and its legal / scheme library', 'సఖి, చట్టాలు, పథకాల గ్రంథాలయం', 'सखी और कानून / योजना पुस्तकालय')} right={<Pill tone="ok" text="✓" />} />
        <Line icon="phone.fill" title={tr('Verified helplines', 'ధృవీకరించిన హెల్ప్‌లైన్లు', 'सत्यापित हेल्पलाइन')} right={<Pill tone="ok" text="✓" />} />
        <Line icon="exclamationmark.triangle.fill" title={tr('MCP danger signs and vaccine schedule', 'MCP ప్రమాద సంకేతాలు, టీకాలు', 'MCP खतरे के संकेत, टीके')} right={<Pill tone="ok" text="✓" />} />
      </Card>
      <VoiceMatrix />
      <Note text={tr('Downloads continue if you leave this screen and resume after an interruption. Map data © OpenStreetMap contributors, styles by OpenFreeMap.', 'ఈ స్క్రీన్ వదిలినా డౌన్‌లోడ్ కొనసాగుతుంది. మ్యాప్ డేటా © OpenStreetMap.', 'स्क्रीन छोड़ने पर भी डाउनलोड चलता रहता है। मैप डेटा © OpenStreetMap।')} />
    </Page>
  );
}
