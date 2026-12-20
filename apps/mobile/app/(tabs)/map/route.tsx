// Safer Routes. For a chosen destination:
//   • road routes from the maps service (Apple Maps on iPhone; Mappls / TomTom / public OSM via our server elsewhere):
//     distance, time and alternatives; "live traffic" is shown ONLY when the provider's live-traffic routing answered
//   • when no road route is available (key not set, offline, limit reached) the screen says why and keeps the
//     straight-line distance and direction, labelled as an estimate
//   • the safety check (same formula as the map) at the start, the middle and the destination for the current hour,
//     and how many 24×7 help points lie near the route (the road route when there is one, else the straight line)
import { useEffect, useMemo, useState } from 'react';
import { data, haversine, bearing, compassPoint, formatDistance, computeScore, distanceToPolyline, mapsFailureText, trafficLabel, type Fix, type RouteResult, type TravelMode } from '@mother/core';
import { route as roadRoute } from '../../../src/map/service';
import { Group, GroupRow, StatusChip } from '../../../src/ui/premium';
import { View } from 'react-native';
import { Card, T, Row, Button, TickBar } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider } from '../../../src/nav/kit';
import { useStore } from '../../../src/state/store';
import { quickFix } from '../../../src/platform/location';
import { useNearHelp, asHelpPoints } from '../../../src/map/near-help';
import { useT } from '../../../src/theme';

type HP = { lat: number; lng: number; staffed24x7?: boolean; type?: string };
export default function SaferRoute() {
  const { tr, lang } = useT();
  const [mode, setMode] = useState<TravelMode>('walk');
  const [road, setRoad] = useState<RouteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const demo = useStore((x) => x.settings.demo);
  const mine = useStore((x) => x.reports);
  const [fix, setFix] = useState<Fix | null>(null);
  const [to, setTo] = useState<{ id: string; name: string; lat: number; lng: number } | null>(null);
  useEffect(() => { quickFix(setFix).catch(() => {}); }, []);
  useEffect(() => {
    if (!fix || !to) { setRoad(null); return; }
    let live = true; setLoading(true); setRoad(null);
    roadRoute({ from: fix, to, mode, alternatives: true }).then((r) => { if (live) { setRoad(r); setLoading(false); } });
    return () => { live = false; };
  }, [fix?.lat, fix?.lng, to?.id, mode]);
  const mins = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
  const reports = useMemo(() => [...mine, ...(demo ? (data.demoReports() as never[]) : [])] as { lat: number; lng: number; severity: number; category: string; createdAt: number }[], [mine, demo]);
  const near = useNearHelp(fix);
  const help = asHelpPoints(near.places) as HP[];
  const profile = useStore((x) => x.profile);
  // somewhere with people on duty first: the nearest police stations and hospitals, then shops that are open late
  const pick = (kind: string, n: number) => near.places.filter((p) => p.kind === kind).slice(0, n);
  const safeStops = [...pick('police', 3), ...pick('hospital', 3), ...pick('other', 2), ...pick('pharmacy', 2)];
  const choices = [...(profile.home ? [{ id: 'home', name: profile.home.label || 'Home', lat: profile.home.lat, lng: profile.home.lng }] : []), ...(profile.work ? [{ id: 'work', name: profile.work.label || 'Work', lat: profile.work.lat, lng: profile.work.lng }] : []), ...safeStops];
  const r = useMemo(() => {
    if (!fix || !to) return null;
    const mid = { lat: (fix.lat + to.lat) / 2, lng: (fix.lng + to.lng) / 2 };
    const sc = (at: { lat: number; lng: number }) => computeScore({ at, reports, helpPoints: help as never[] }).score;
    const line = road?.ok ? road.routes[0].geometry : [fix, to];
    const along = help.filter((p) => p.staffed24x7 && p.type !== 'relief' && distanceToPolyline(p, line) < 600).length;
    return { dist: haversine(fix, to), dir: compassPoint(bearing(fix, to)), scores: [sc(fix), sc(mid), sc(to)], along };
  }, [fix, to, reports, road, near.places]);
  const tone = (s: number) => (s >= 70 ? 'ok' : s >= 45 ? 'warn' : 'bad') as 'ok' | 'warn' | 'bad';
  return (
    <Page title={tr('Safer Routes', 'సురక్షిత మార్గాలు', 'सुरक्षित रास्ते')} intro={tr('Check how safe the way looks right now before you go.', 'వెళ్ళే ముందు మార్గం ఇప్పుడు ఎంత సురక్షితమో చూడండి.', 'जाने से पहले देखें कि रास्ता अभी कितना सुरक्षित लगता है।')}>
      <Card>
        <T w="bold">{tr('Where to?', 'ఎక్కడికి?', 'कहाँ?')}</T>
        <Row style={{ flexWrap: 'wrap' }}>{choices.map((p) => <Button key={p.id} small kind={to?.id === p.id ? 'primary' : 'soft'} title={p.name} onPress={() => setTo(p)} />)}</Row>
      </Card>
      {to ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([['walk', tr('Walk', 'నడక', 'पैदल')], ['drive', tr('Cab / auto / car', 'క్యాబ్ / ఆటో / కారు', 'कैब / ऑटो / कार')], ['two_wheeler', tr('Two-wheeler', 'బైక్', 'दोपहिया')]] as const).map(([m, label]) => (
            <Button key={m} small kind={mode === m ? 'primary' : 'soft'} title={label} onPress={() => setMode(m)} style={{ flexGrow: 1 }} />
          ))}
        </View>
      ) : null}
      {to ? (
        loading ? <Note text={tr('Finding road routes…', 'రోడ్ మార్గాలు వెతుకుతున్నాం…', 'सड़क रास्ते खोज रहे हैं…')} />
          : road?.ok ? (
            <Group title={tr('Road routes', 'రోడ్ మార్గాలు', 'सड़क रास्ते')} footer={`${trafficLabel(road.provider, road.traffic, lang)}. ${road.attribution ?? road.provider}.`}>
              {road.routes.map((rt, i) => (
                <GroupRow key={i} icon={mode === 'walk' ? 'figure.walk' : mode === 'two_wheeler' ? 'scooter' : 'car.fill'} title={`${mins(rt.durationS)} · ${formatDistance(rt.distanceM)}`}
                  sub={rt.summary || (i === 0 ? tr('Fastest route', 'వేగమైన మార్గం', 'सबसे तेज़ रास्ता') : tr(`Alternative ${i}`, `ప్రత్యామ్నాయం ${i}`, `विकल्प ${i}`))}
                  right={i === 0 ? <StatusChip tone={road.traffic === 'live' ? 'ok' : 'off'} text={road.traffic === 'live' ? tr('Live traffic', 'లైవ్ ట్రాఫిక్', 'लाइव ट्रैफ़िक') : tr('No traffic data', 'ట్రాఫిక్ డేటా లేదు', 'ट्रैफ़िक डेटा नहीं')} /> : undefined} />
              ))}
            </Group>
          ) : road ? <Note icon="exclamationmark.triangle" text={mapsFailureText(road.reason, lang)} /> : null
      ) : null}
      {r ? (
        <Card>
          <Row><T w="bold" style={{ flex: 1 }}>{tr('Straight line', 'నేరుగా', 'सीधी दूरी')}: {formatDistance(r.dist)} {r.dir}</T>{fix?.demo ? <Pill tone="warn" text={tr('Demo location', 'డెమో స్థానం', 'डेमो स्थान')} /> : null}</Row>
          {([tr('Start', 'మొదలు', 'शुरुआत'), tr('Halfway', 'మధ్యలో', 'बीच में'), tr('Destination', 'గమ్యం', 'मंज़िल')] as const).map((lab, i) => (
            <Row key={lab} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>{i ? <Divider /> : null}
              <Row><T style={{ flex: 1 }}>{lab}</T><Pill tone={tone(r.scores[i])} text={`${r.scores[i]}/100`} /></Row>
              <TickBar value={r.scores[i] / 100} height={14} />
            </Row>
          ))}
          <Line icon="cross.case.fill" title={tr('24×7 help near the way', 'మార్గం దగ్గర 24×7 సహాయం', 'रास्ते के पास 24×7 मदद')} right={<Pill tone={r.along ? 'ok' : 'warn'} text={String(r.along)} />} />
        </Card>
      ) : <Note text={tr('Pick a destination to see the check.', 'చెక్ కోసం గమ్యం ఎంచుకోండి.', 'जाँच के लिए मंज़िल चुनें।')} />}
      <Note text={tr('Safety scores come from time of day, moderated reports and nearby help. They are not a live feed and no guarantee.', 'భద్రత స్కోర్లు సమయం, నివేదికలు, దగ్గరి సహాయం ఆధారంగా. ఇవి లైవ్ కాదు, హామీ కాదు.', 'सुरक्षा स्कोर समय, रिपोर्ट और पास की मदद पर आधारित हैं। ये लाइव नहीं हैं और गारंटी नहीं।')} />
    </Page>
  );
}
