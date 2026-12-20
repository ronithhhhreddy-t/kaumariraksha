// Nearby help for where she really is: hospitals, police stations and pharmacies (src/map/near-help.ts). Sorted by
// distance, with the source, and from the phone's saved copy when there is no internet. "Safe spaces" is the same list
// without the police filter in front: places with people around, where she can wait.
import { useEffect, useState } from 'react';
import { ScrollView, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { formatDistance, type Fix } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider, useDial } from '../../../src/nav/kit';
import { quickFix } from '../../../src/platform/location';
import { useNearHelp, type HelpKind } from '../../../src/map/near-help';
import { useT } from '../../../src/theme';

const ICON = { hospital: 'cross.case.fill', police: 'shield.fill', pharmacy: 'pills.fill', other: 'heart.fill' } as const;

export default function Places() {
  const params = useLocalSearchParams<{ type?: string }>();
  const { tr } = useT();
  const dial = useDial();
  const [fix, setFix] = useState<Fix | null>(null);
  const [state, setState] = useState<'looking' | 'ok' | 'none'>('looking');
  const [kind, setKind] = useState<HelpKind | 'all'>(params.type === 'police' ? 'police' : params.type === 'phc' || params.type === 'hospital' ? 'hospital' : 'all');
  const locate = () => { setState('looking'); quickFix((f) => { setFix(f); setState(f ? 'ok' : 'none'); }).catch(() => setState('none')); };
  useEffect(locate, []);
  const help = useNearHelp(fix);
  const label: Record<HelpKind | 'all', string> = {
    all: tr('All', 'అన్నీ', 'सभी'), hospital: tr('Hospitals', 'ఆసుపత్రులు', 'अस्पताल'), police: tr('Police', 'పోలీస్', 'पुलिस'),
    pharmacy: tr('Pharmacies', 'ఫార్మసీలు', 'फ़ार्मेसी'), other: tr('Women’s centres', 'మహిళా కేంద్రాలు', 'महिला केंद्र'),
  };
  const rows = help.places.filter((p) => kind === 'all' || p.kind === kind).slice(0, 40);
  const safeOnly = params.type === 'safe';
  const open = (p: { lat: number; lng: number; name: string }) => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`).catch(() => {});
  return (
    <Page title={safeOnly ? tr('Safe Spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित स्थान') : tr('Nearby Help', 'దగ్గరి సహాయం', 'पास की मदद')}
      intro={safeOnly ? tr('Places near you with staff and people around, where you can wait.', 'సిబ్బంది, జనం ఉండే దగ్గరి ప్రదేశాలు; అక్కడ వేచి ఉండవచ్చు.', 'आपके पास की ऐसी जगहें जहाँ स्टाफ़ और लोग होते हैं, जहाँ आप रुक सकती हैं।')
        : tr('Hospitals, police and pharmacies around where you are now.', 'మీరు ఇప్పుడు ఉన్న చోటు చుట్టూ ఆసుపత్రులు, పోలీస్, ఫార్మసీలు.', 'आप अभी जहाँ हैं, उसके आसपास के अस्पताल, पुलिस और फ़ार्मेसी।')}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {(['all', 'hospital', 'police', 'pharmacy', 'other'] as const).map((k) => <Button key={k} small kind={kind === k ? 'primary' : 'soft'} title={label[k]} onPress={() => setKind(k)} />)}
      </ScrollView>
      {state === 'none' ? (
        <Card>
          <T>{tr('Your phone has not given a position yet. Turn on Location, allow it for MOTHER:001, and try again.', 'మీ ఫోన్ ఇంకా స్థానం ఇవ్వలేదు. లొకేషన్ ఆన్ చేసి, MOTHER:001కి అనుమతించి, మళ్లీ ప్రయత్నించండి.', 'फ़ोन ने अभी लोकेशन नहीं दी। लोकेशन चालू करें, MOTHER:001 को अनुमति दें और फिर कोशिश करें।')}</T>
          <Button small kind="soft" title={tr('Try again', 'మళ్లీ ప్రయత్నించు', 'फिर कोशिश करें')} onPress={locate} />
        </Card>
      ) : null}
      {help.from === 'saved' && !help.loading ? <Note icon="arrow.down.circle" text={tr(`Saved on this phone ${help.at ? new Date(help.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}. Distances are from where you are now.`, 'ఈ ఫోన్‌లో సేవ్ చేసినవి. దూరాలు మీరు ఇప్పుడు ఉన్న చోటు నుండి.', 'इस फ़ोन पर सेव की हुई सूची। दूरी आपकी अभी की जगह से है।')} /> : null}
      <Card>
        {rows.length ? rows.map((p, i) => (
          <Row key={p.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
            {i ? <Divider /> : null}
            <Line icon={ICON[p.kind]} title={p.name} sub={[formatDistance(p.dist), p.hours, p.address].filter(Boolean).join(' · ')} right={p.verified ? <Pill tone="ok" text={tr('Verified', 'ధృవీకరించబడింది', 'सत्यापित')} /> : undefined} onPress={() => open(p)} />
            {p.phone ? <Button small kind="soft" icon="phone.fill" title={p.phone} onPress={() => dial(p.phone!, p.name)} /> : null}
          </Row>
        )) : <T muted>{state === 'looking' || help.loading ? tr('Looking around you…', 'మీ చుట్టూ వెతుకుతోంది…', 'आपके आसपास खोज रहे हैं…')
          : help.problem && help.problem !== 'nothing_found' ? tr('Places could not be loaded, and none are saved for this area yet. Connect to the internet once and they stay on your phone. In danger, call 112.', 'ప్రదేశాలు లోడ్ కాలేదు, ఈ ప్రాంతానికి ఏవీ సేవ్ కాలేదు. ఒకసారి ఇంటర్నెట్‌కు కనెక్ట్ అయితే ఫోన్‌లో ఉంటాయి. ప్రమాదంలో 112కి కాల్ చేయండి.', 'जगहें लोड नहीं हुईं और इस इलाके की कोई सेव नहीं है। एक बार इंटरनेट से जुड़ें, फिर वे फ़ोन पर रहेंगी। खतरे में 112 पर कॉल करें।')
            : tr('Nothing of this kind found near you.', 'మీ దగ్గర ఇలాంటివి కనబడలేదు.', 'आपके पास ऐसा कुछ नहीं मिला।')}</T>}
      </Card>
      {fix && !help.loading ? <Button small kind="ghost" icon="arrow.clockwise" title={tr('Look again', 'మళ్లీ వెతుకు', 'फिर खोजें')} onPress={help.refresh} /> : null}
      <Note text={`${tr('Call before you go: opening hours are shown only when the map source has them.', 'వెళ్ళే ముందు కాల్ చేయండి: మ్యాప్‌లో ఉంటేనే సమయాలు చూపిస్తాం.', 'जाने से पहले कॉल करें: समय तभी दिखता है जब मैप में हो।')}${help.attribution ? ` ${help.attribution}` : ''}`} />
    </Page>
  );
}
