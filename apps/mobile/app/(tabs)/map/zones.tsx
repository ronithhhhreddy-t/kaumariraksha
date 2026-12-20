// Safety zones around where she is (Phase 2): nine spots (here and ~900 m in each direction), each rated LOW / MEDIUM /
// HIGHER risk from evidence the app really has: live 24×7 police / hospital locations and moderated incident reports.
// Every zone shows its evidence, source, time and confidence. Thin data is said plainly (packages/core/src/zones.ts).
import { useEffect, useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { nearbyZones, formatDistance, type Fix, type NearbyZone } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Pill, Note } from '../../../src/nav/kit';
import { quickFix } from '../../../src/platform/location';
import { useNearHelp, asHelpPoints } from '../../../src/map/near-help';
import { useStore } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

const DIR: Record<string, string> = { Here: 'Where you are', N: 'North', NE: 'North-east', E: 'East', SE: 'South-east', S: 'South', SW: 'South-west', W: 'West', NW: 'North-west' };

export default function Zones() {
  const { tr } = useT();
  const { c } = useTheme();
  const [fix, setFix] = useState<Fix | null>(null);
  const [looking, setLooking] = useState(true);
  const locate = () => { setLooking(true); quickFix((f) => { setFix(f); setLooking(false); }).catch(() => setLooking(false)); };
  useEffect(locate, []);
  const help = useNearHelp(fix);
  const reports = useStore((s) => s.reports);
  const zones = useMemo<NearbyZone[]>(() => (fix && help.places.length
    ? nearbyZones(fix, { reports: reports as never[], helpPoints: asHelpPoints(help.places) as never[], helpSource: help.attribution ?? (help.from === 'pack' ? 'MOTHER:001 confirmed list' : 'map data'), helpUpdatedAt: help.at ?? Date.now() })
    : []), [fix, help.places, reports]);
  const tone = (r: NearbyZone['risk']) => (r === 'HIGHER RISK' ? 'bad' : r === 'MEDIUM RISK' ? 'warn' : 'ok') as 'bad' | 'warn' | 'ok';
  const label = (r: NearbyZone['risk']) => ({ 'LOW RISK': tr('LOW RISK', 'తక్కువ ప్రమాదం', 'कम जोखिम'), 'MEDIUM RISK': tr('MEDIUM RISK', 'మధ్యస్థ ప్రమాదం', 'मध्यम जोखिम'), 'HIGHER RISK': tr('HIGHER RISK', 'ఎక్కువ ప్రమాదం', 'ज़्यादा जोखिम') }[r]);
  const counts = { high: zones.filter((z) => z.risk === 'HIGHER RISK').length, med: zones.filter((z) => z.risk === 'MEDIUM RISK').length };
  const thin = zones.length > 0 && zones.every((z) => z.confidence === 'low');

  return (
    <Page title={tr('Safety zones near you', 'మీ దగ్గరి భద్రతా జోన్లు', 'आपके पास के सुरक्षा ज़ोन')}
      intro={tr('Nine spots around you, rated from where 24×7 police and hospitals are and from moderated incident reports. Not a guarantee.', 'మీ చుట్టూ తొమ్మిది ప్రదేశాలు: 24×7 పోలీస్ / ఆసుపత్రులు, నివేదికల ఆధారంగా. హామీ కాదు.', 'आपके आसपास नौ जगहें: 24×7 पुलिस / अस्पताल और रिपोर्ट के आधार पर। गारंटी नहीं।')}>
      {looking || help.loading ? <Card><T muted>{tr('Finding where you are and what is nearby…', 'మీ స్థానం, దగ్గరి సహాయం చూస్తున్నాను…', 'आपकी जगह और पास की मदद ढूँढ रही हूँ…')}</T></Card> : null}
      {!looking && !fix ? <Card><T>{tr('Location is off or not found yet.', 'లొకేషన్ అందలేదు.', 'लोकेशन नहीं मिली।')}</T><Button small title={tr('Try again', 'మళ్ళీ', 'फिर कोशिश')} onPress={locate} /></Card> : null}
      {fix && !help.loading && !help.places.length ? <Card><T>{tr('Insufficient verified safety data: no police or hospital locations could be loaded here.', 'తగిన ధృవీకరించిన డేటా లేదు.', 'पर्याप्त सत्यापित सुरक्षा डेटा नहीं है।')}</T></Card> : null}
      {zones.length ? (
        <Card>
          <Row>
            <T w="bold" style={{ flex: 1 }}>{tr(`${counts.high} higher · ${counts.med} medium · ${zones.length - counts.high - counts.med} low`, `${counts.high} ఎక్కువ · ${counts.med} మధ్యస్థ`, `${counts.high} ज़्यादा · ${counts.med} मध्यम`)}</T>
            {fix?.demo ? <Pill tone="muted" text={tr('demo location', 'డెమో స్థానం', 'डेमो लोकेशन')} /> : null}
          </Row>
          {thin ? <T v="small" color={c.warning}>{tr('Insufficient verified safety data: there are no moderated incident reports around you, so these ratings rest only on how far help is.', 'తగిన ధృవీకరించిన డేటా లేదు: రేటింగ్‌లు సహాయం ఎంత దూరంలో ఉందో దాని ఆధారంగానే.', 'पर्याप्त सत्यापित डेटा नहीं: रेटिंग सिर्फ़ मदद की दूरी पर आधारित है।')}</T> : null}
        </Card>
      ) : null}
      {zones.map((z) => (
        <Card key={z.id}>
          <Row>
            <T w="semi" style={{ flex: 1 }}>{`${DIR[z.direction] ?? z.direction}${z.distanceM ? ` · ${formatDistance(z.distanceM)}` : ''}`}</T>
            <Pill tone={tone(z.risk)} text={label(z.risk)} />
          </Row>
          {z.evidence.map((e) => <T key={e} v="small" muted>{`• ${e}`}</T>)}
          <T v="small">{z.explanation}</T>
          <T v="caption" muted>{`${tr('Source', 'మూలం', 'स्रोत')}: ${z.source} · ${tr('updated', 'నవీకరణ', 'अपडेट')} ${new Date(z.updatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${tr('confidence', 'నమ్మకం', 'भरोसा')} ${z.confidence} · ${z.at.lat.toFixed(4)}, ${z.at.lng.toFixed(4)}`}</T>
          <View style={{ alignItems: 'flex-start' }}>
            <Button small kind="ghost" icon="map" title={tr('See on map', 'మ్యాప్‌లో చూడు', 'मैप पर देखें')} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${z.at.lat},${z.at.lng}`).catch(() => {})} />
          </View>
        </Card>
      ))}
      <Note text={tr('No crime figures are made up and no area is judged by who lives there. Report an incident from Safe Map to improve this for everyone; reports are moderated before they count.', 'నేర గణాంకాలు కల్పించలేదు. సేఫ్ మ్యాప్ నుండి నివేదించండి; పరిశీలన తర్వాతే లెక్కిస్తాం.', 'कोई अपराध आँकड़े गढ़े नहीं गए। सेफ़ मैप से रिपोर्ट करें; जाँच के बाद ही गिनी जाती है।')} />
    </Page>
  );
}
