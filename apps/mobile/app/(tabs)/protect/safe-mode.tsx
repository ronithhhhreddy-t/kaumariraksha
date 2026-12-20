// Safe Mode live view: what the on-device models hear, the fusion decision and why. Includes scene
// simulators (scream at night, TV scream, crackers, baby crying) that run the REAL fusion engine.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Screen, T, Card, Button, Row, Tag, TickBar, Banner, ListRow } from '../../../src/ui';
import { onSafeMode, startSafeMode, stopSafeMode, safeModeState, simulateScene, type Scene } from '../../../src/sos/safemode';
import type { sound } from '@mother/core';
import { listener } from '../../../modules/mother-native';
import { useStore, setSettings } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';
import { AskSakhi } from '../../../src/nav/kit';
import { ListeningCard, EvidenceCard } from '../../../src/ui/listening-card';

export default function SafeMode() {
  const router = useRouter();
  const { tr, t } = useT();
  const { c } = useTheme();
  const [sm, setSm] = useState(safeModeState());
  const [sim, setSim] = useState<({ k: Scene; label: string } & ReturnType<typeof simulateScene>) | null>(null);
  const festival = useStore((s) => s.settings.festivalMode);
  useEffect(() => onSafeMode(setSm), []);
  const info = listener.info();
  const cls = Object.entries(sm.frame?.classes ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <>
      <Stack.Screen options={{ title: tr('Scream & Voice Alert', 'అరుపు & వాయిస్ హెచ్చరిక', 'चीख़ और आवाज़ अलर्ट'), headerLargeTitle: false }} />
      <Screen>
        <ListeningCard />
        <EvidenceCard />
        <Banner tone="info" text={!IOS ? tr('Safe Mode listens the whole time you leave it on, also with the screen on: help words, your code word, a hard shake or a fall. It cannot recognise a wordless scream on Android yet. Nothing is recorded or uploaded.', 'సేఫ్ మోడ్ ఆన్‌లో ఉన్నంతసేపు, స్క్రీన్ ఆన్‌లో ఉన్నా వింటుంది: సహాయ పదాలు, కోడ్ పదం, గట్టిగా ఊపడం, పడిపోవడం. మాటలు లేని అరుపును Androidలో ఇంకా గుర్తించలేదు. ఏదీ రికార్డ్ కాదు.', 'सेफ़ मोड चालू रहने तक सुनता है, स्क्रीन चालू हो तब भी: मदद के शब्द, कोड शब्द, ज़ोर से हिलाना या गिरना। बिना शब्दों की चीख़ Android पर अभी नहीं पहचानता। कुछ रिकॉर्ड नहीं होता।') : tr('iPhone limit: listening works while MOTHER:001 is open or its audio session is active (orange mic dot). Audio never leaves the phone.', 'iPhone పరిమితి: యాప్ తెరిచి ఉన్నప్పుడే వింటుంది. ఆడియో ఫోన్ దాటదు.', 'iPhone सीमा: ऐप खुला रहने पर ही सुनता है। आवाज़ फ़ोन से बाहर नहीं जाती।')} />
        <Button title={sm.running ? t('stop') : t('start')} kind={sm.running ? 'soft' : 'primary'} icon={sm.running ? 'stop.fill' : 'ear.fill'} onPress={() => (sm.running ? stopSafeMode() : startSafeMode())} />
        {sm.error ? <Banner tone="bad" text={sm.error} /> : null}
        {sm.running && sm.explanation ? <ExplanationCard e={sm.explanation} title={tr('What Safe Mode heard', 'సేఫ్ మోడ్ విన్నది', 'सेफ़ मोड ने क्या सुना')} /> : null}
        {listener.available ? (<>
        <Card>
          <T w="bold">{tr('Distress score', 'ప్రమాద శబ్ద స్కోరు', 'खतरे की आवाज़ स्कोर')}</T>
          <TickBar value={sm.frame?.scream ?? 0} />
          <Row><Tag text={`${tr('Sound', 'శబ్దం', 'आवाज़')}: ${sm.frame?.label ?? '—'}`} tone="muted" /><Tag text={`${tr('Voice nearby', 'దగ్గర మాట', 'पास में आवाज़')}: ${Math.round((sm.frame?.speaker ?? 0) * 100)}%`} tone={(sm.frame?.speaker ?? 0) >= 0.3 ? 'warn' : 'muted'} /><Tag text={sm.decision === 'countdown' ? tr('Countdown', 'కౌంట్‌డౌన్', 'काउंटडाउन') : sm.decision === 'checkin' ? tr('Check-in', 'చెక్-ఇన్', 'चेक-इन') : tr('All quiet', 'అంతా ప్రశాంతం', 'सब शांत')} tone={sm.decision === 'countdown' ? 'bad' : sm.decision === 'checkin' ? 'warn' : 'ok'} /></Row>
          {cls.map(([k, v]) => <Row key={k}><T v="small" style={{ width: 90 }}>{k}</T><View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.surface3 }}><View style={{ width: `${Math.round(v * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} /></View></Row>)}
          {sm.frame?.keyword ? <Tag text={`keyword model: ${sm.frame.keyword} ${Math.round((sm.frame.keywordConf ?? 0) * 100)}%`} tone="bad" /> : null}
          <T v="caption" muted>{sm.reasons.join(' · ') || tr('Nothing unusual', 'అసాధారణం ఏమీ లేదు', 'कुछ असामान्य नहीं')}</T>
        </Card>
        <Card>
          <T w="bold">{tr('Heard (on-device speech)', 'విన్నది', 'सुना गया')}</T>
          <T v="small" muted>{sm.transcript || '…'}</T>
          <T v="caption" muted>{sm.speech ? (sm.onDevice ? tr('Words are recognised on this phone ✓', 'మాటలు ఈ ఫోన్‌లోనే గుర్తిస్తుంది ✓', 'शब्द इसी फ़ोन पर पहचाने जाते हैं ✓') : tr('Offline speech pack recommended for airplane mode; motion detection active', 'పూర్తి ఆఫ్‌లైన్ కోసం స్పీచ్ ప్యాక్ డౌన్‌లోడ్ చేయండి; మోషన్ డిటెక్షన్ ఆన్‌లో ఉంది', 'पूर्ण ऑफ़लाइन के लिए स्पीच पैक डाउनलोड करें; मोशन डिटेक्शन चालू है')) : tr('Word listening is off', 'మాటలు వినడం ఆఫ్', 'शब्द सुनना बंद')}</T>
        </Card>
        </>) : (
        <Card>
          <T w="bold">{tr('Heard (Android offline voice SOS)', 'విన్నది (Android వాయిస్ SOS)', 'सुना गया (Android वॉइस SOS)')}</T>
          <T v="small" muted>{sm.transcript || '…'}</T>
          <T v="caption" muted>{sm.speech ? (sm.onDevice ? tr('On-device speech engine active ✓', 'ఆన్-డివైస్ స్పీచ్ ఇంజిన్ ఆన్ ✓', 'ऑन-डिवाइस स्पीच इंजन चालू ✓') : tr('SpeechRecognizer active (install te-IN/hi-IN offline pack for airplane mode)', 'SpeechRecognizer ఆన్ (ఆఫ్‌లైన్ ప్యాక్ ఇన్‌స్టాల్ చేయండి)', 'SpeechRecognizer चालू (ऑफ़लाइन पैक इंस्टॉल करें)')) : tr('Tap Start to listen for SOS words & secret code word', 'SOS పదాలు వినడానికి Start నొక్కండి', 'SOS शब्द सुनने के लिए Start दबाएँ')}</T>
        </Card>
        )}
        <Card>
          <ListRow icon="waveform" title={tr('Help words & secret code word', 'సహాయ పదాలు & రహస్య కోడ్ పదం', 'मदद के शब्द और गुप्त कोड शब्द')} sub={tr('Choose what starts an SOS when you say it', 'ఏ మాట అంటే SOS మొదలవాలో ఎంచుకోండి', 'कौन-सा शब्द बोलने पर SOS शुरू हो, चुनें')} onPress={() => router.navigate('/(tabs)/protect/voice', { withAnchor: true })} />
          <ListRow icon="sparkles" title={tr('Festival mode', 'పండుగ మోడ్', 'त्योहार मोड')} sub={tr('Crackers and drums alone never count (Diwali, Sankranti, weddings)', 'టపాసులు, డ్రమ్స్ మాత్రమే లెక్కకు రావు', 'पटाखे और ढोल अकेले नहीं गिने जाते')} right={<Button small kind={festival ? 'primary' : 'soft'} title={festival ? tr('On', 'ఆన్', 'चालू') : tr('Off', 'ఆఫ్', 'बंद')} onPress={() => setSettings({ festivalMode: !festival })} />} />
          {listener.available ? <ListRow icon="cpu" title={tr('On-device models', 'ఫోన్‌లోని మోడళ్లు', 'फ़ोन पर मॉडल')} sub={`${tr('Sound classifier', 'శబ్ద గుర్తింపు', 'आवाज़ पहचान')} ${info.builtinClassifier ? '✓' : '—'} · ${tr('Help-word detector', 'సహాయ పదం గుర్తింపు', 'मदद-शब्द पहचान')} ${info.kwsModel ? '✓' : '—'}`} /> : null}
        </Card>
        <Card>
          <T w="bold">{tr('Try a scene (no SOS is sent)', 'దృశ్యం ప్రయత్నించండి', 'एक दृश्य आज़माएँ')}</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {([['scream-night', tr('Scream + jolt at night', 'రాత్రి అరుపు + కుదుపు', 'रात में चीख + झटका')], ['tv', tr('TV serial scream', 'టీవీ అరుపు', 'टीवी चीख')], ['comedy', tr('Comedy show', 'కామెడీ షో', 'कॉमेडी शो')], ['crackers', tr('Festival crackers', 'పండుగ టపాసులు', 'त्योहार पटाखे')]] as const).map(([k, label]) => (
              <Button key={k} small kind={sim?.k === k ? 'primary' : 'soft'} title={label} onPress={() => setSim({ k, label, ...simulateScene(k) })} />
            ))}
          </Row>
        </Card>
        {sim ? <ExplanationCard e={sim.explanation} title={tr(`Scene: ${sim.label}`, `దృశ్యం: ${sim.label}`, `दृश्य: ${sim.label}`)} /> : null}
        <AskSakhi feature="safe-mode" />
      </Screen>
    </>
  );
}

/** Plain-language explanation of one Safe Mode decision (core sound.explain): what was heard, how sure the models
 *  are (never proof), which signals counted for or against, what happened, and what she can do. */
function ExplanationCard({ e, title }: { e: sound.Explanation; title: string }) {
  const { c } = useTheme();
  return (
    <Card>
      <T w="bold">{title}</T>
      <T>{e.headline}</T>
      {e.confidence ? <T v="small" muted>{e.confidence}</T> : null}
      {e.signals.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {e.signals.map((x) => (
            <Row key={x.label} gap={8}>
              <T v="small" w="bold" color={!x.present ? c.muted : x.effect === 'raises' ? c.accent : c.success} style={{ width: 18, textAlign: 'center' }}>{!x.present ? '–' : x.effect === 'raises' ? '↑' : '↓'}</T>
              <T v="small" color={x.present ? c.ink : c.muted} style={{ flex: 1 }}>{x.label}{x.present ? '' : ' (no)'}</T>
            </Row>
          ))}
        </View>
      ) : null}
      <Banner tone={e.outcome.includes('countdown started') ? 'bad' : e.outcome.includes('check-in') ? 'warn' : 'ok'} icon="info.circle" text={e.outcome} />
      <T v="small" w="semi">{e.next}</T>
    </Card>
  );
}
