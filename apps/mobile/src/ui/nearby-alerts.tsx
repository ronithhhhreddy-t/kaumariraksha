// Home → "Near you now": real alerts only, each with its trigger, source, distance, time, verification and what to
// do. Empty is shown as empty ("No alerts near you"), never filled with examples. In demo mode the location is
// simulated, so the card says so; demo reports are NOT used here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { nearby, formatDistance, type Fix } from '@mother/core';
import { T, Card, Row, Button } from './index';
import { Pill, Divider } from '../nav/kit';
import { useStore } from '../state/store';
import { refreshNearby } from '../platform/nearby';
import { backendConfigured } from '../platform/backend';
import { useT } from '../theme';

const ago = (ms: number) => (ms < 3600_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : ms < 86400_000 ? `${Math.round(ms / 3600_000)} h` : `${Math.round(ms / 86400_000)} d`);

export function NearbyAlertsCard({ fix, allowed = false }: { fix: Fix | null; /** location permission is on: no position yet means "still looking", not "off" */ allowed?: boolean }) {
  const { tr } = useT();
  const cache = useStore((s) => s.nearbyCache);
  const sensitivity = useStore((s) => s.settings.sensitivity);
  const watcher = useRef(new nearby.NearbyWatcher());
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (fix) void refreshNearby(fix); }, [fix?.lat, fix?.lng]);
  const res = useMemo(() => nearby.evaluateNearby(cache.records, fix ? { lat: fix.lat, lng: fix.lng, acc: fix.acc ?? null, t: fix.t ?? 0 } : null, Date.now(), { sensitivity, fetchedAt: cache.fetchedAt }), [cache, fix, sensitivity]);
  useEffect(() => {
    if (res.status !== 'ok' && res.status !== 'none_nearby') return; // a bad fix never counts as entering or leaving
    const e = watcher.current.update(res.alerts, Date.now());
    if (e.entered.length) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); setFresh(e.entered[0].id); }
  }, [res]);
  if (!backendConfigured()) return null;

  const trig = (a: nearby.NearbyAlert) => a.trigger === 'inside' ? `${tr('You are in this area', 'మీరు ఈ ప్రాంతంలో ఉన్నారు', 'आप इस इलाके में हैं')}${a.distanceM != null ? ` · ${formatDistance(a.distanceM)}` : ''}`
    : a.trigger === 'approaching' ? `${tr('Ahead', 'ముందు', 'आगे')} · ${formatDistance(a.distanceM ?? 0)}` : tr('Your district', 'మీ జిల్లా', 'आपका ज़िला');
  const src = (a: nearby.NearbyAlert) => a.verification === 'official' ? tr('District bulletin (official)', 'జిల్లా బులెటిన్ (అధికారిక)', 'ज़िला बुलेटिन (आधिकारिक)')
    : tr('Reported by users, reviewed by a moderator — not police information', 'వినియోగదారులు నివేదించారు, మోడరేటర్ సమీక్షించారు — పోలీసు సమాచారం కాదు', 'उपयोगकर्ताओं ने बताया, मॉडरेटर ने जाँचा — पुलिस जानकारी नहीं');
  const act = (a: nearby.NearbyAlert) => a.action === 'read_bulletin' ? tr('Read and follow the advice', 'చదివి సూచన పాటించండి', 'पढ़ें और सलाह मानें')
    : a.action === 'stay_alert_or_reroute' ? tr('Stay alert; take a busier route if you can', 'జాగ్రత్తగా ఉండండి; వీలైతే రద్దీ మార్గంలో వెళ్ళండి', 'सतर्क रहें; हो सके तो भीड़ वाला रास्ता लें') : tr('For your information', 'మీ సమాచారం కోసం', 'आपकी जानकारी के लिए');
  const empty = {
    ok: '', none_nearby: tr('No alerts near you.', 'మీ దగ్గర హెచ్చరికలు లేవు.', 'आपके पास कोई अलर्ट नहीं।'),
    no_data: tr('Alerts not downloaded yet — connect to the internet once.', 'హెచ్చరికలు ఇంకా డౌన్‌లోడ్ కాలేదు — ఒకసారి ఇంటర్నెట్‌కు కనెక్ట్ అవ్వండి.', 'अलर्ट अभी डाउनलोड नहीं हुए — एक बार इंटरनेट से जुड़ें।'),
    no_location: tr('Location is off, so nearby alerts can’t be checked.', 'లొకేషన్ ఆఫ్‌లో ఉంది, దగ్గరి హెచ్చరికలు చూడలేము.', 'लोकेशन बंद है, पास के अलर्ट नहीं देखे जा सकते।'),
    old_location: tr('Waiting for a fresh location…', 'తాజా లొకేషన్ కోసం వేచి ఉంది…', 'ताज़ा लोकेशन का इंतज़ार…'),
    poor_gps: tr('Location is not precise enough to check nearby areas.', 'దగ్గరి ప్రాంతాలు చూడటానికి లొకేషన్ తగినంత ఖచ్చితంగా లేదు.', 'पास के इलाके जाँचने लायक सटीक लोकेशन नहीं।'),
  }[res.status === 'no_location' && allowed ? 'old_location' : res.status];
  return (
    <Card>
      <Row><T w="bold" style={{ flex: 1 }}>{tr('Near you now', 'ఇప్పుడు మీ దగ్గర', 'अभी आपके पास')}</T>{fix?.demo ? <Pill tone="muted" text={tr('Demo location', 'డెమో లొకేషన్', 'डेमो लोकेशन')} /> : null}</Row>
      <Row>
        <T v="caption" muted style={{ flex: 1 }}>{cache.fetchedAt ? `${tr('Updated', 'అప్‌డేట్', 'अपडेट')} ${ago(Date.now() - cache.fetchedAt)} ${tr('ago', 'క్రితం', 'पहले')}` : tr('Not downloaded yet', 'ఇంకా డౌన్‌లోడ్ కాలేదు', 'अभी डाउनलोड नहीं')}</T>
        {fix ? <Button small kind="ghost" icon="arrow.clockwise" title={busy ? tr('Checking…', 'చూస్తోంది…', 'जाँच…') : tr('Refresh', 'రిఫ్రెష్', 'रीफ़्रेश')} disabled={busy}
          onPress={() => { setBusy(true); refreshNearby(fix, true).finally(() => setBusy(false)); }} /> : null}
      </Row>
      {res.alerts.slice(0, 4).map((a, i) => (
        <View key={a.id} accessibilityLiveRegion={a.id === fresh ? 'polite' : undefined}>{i ? <Divider /> : null}
          <Row><T w="semi" style={{ flex: 1 }}>{a.title}</T><Pill tone={a.trigger === 'inside' || a.severity === 'red' ? 'bad' : 'warn'} text={trig(a)} /></Row>
          <T v="caption" muted>{src(a)} · {ago(a.ageMs)} {tr('ago', 'క్రితం', 'पहले')}{a.stale ? ` · ${tr('may be out of date (offline)', 'పాతది కావచ్చు (ఆఫ్‌లైన్)', 'पुराना हो सकता है (ऑफ़लाइन)')}` : ''}</T>
          <T v="small">{act(a)}</T>
        </View>
      ))}
      {empty ? <T v="small" muted>{empty}</T> : null}
    </Card>
  );
}
