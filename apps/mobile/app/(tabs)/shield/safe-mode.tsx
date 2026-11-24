// Safe Mode live view: what the on-device models hear, the fusion decision and why. Includes scene
// simulators (scream at night, TV scream, crackers, baby crying) that run the REAL fusion engine.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { Screen, T, Card, Button, Row, Tag, TickBar, Banner, ListRow } from '../../../src/ui';
import { onSafeMode, startSafeMode, stopSafeMode, safeModeState, simulateScene } from '../../../src/sos/safemode';
import { listener } from '../../../modules/mother-native';
import { useStore, setSettings } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

export default function SafeMode() {
  const { tr, t } = useT();
  const { c } = useTheme();
  const [sm, setSm] = useState(safeModeState());
  const [sim, setSim] = useState<string | null>(null);
  const festival = useStore((s) => s.settings.festivalMode);
  useEffect(() => onSafeMode(setSm), []);
  const info = listener.info();
  const cls = Object.entries(sm.frame?.classes ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <>
      <Stack.Screen options={{ title: tr('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड'), headerLargeTitle: false }} />
      <Screen>
        <Banner tone="info" text={tr('iPhone limit: listening works while MOTHER:001 is open or its audio session is active (orange mic dot). Audio never leaves the phone.', 'iPhone పరిమితి: యాప్ తెరిచి ఉన్నప్పుడే వింటుంది. ఆడియో ఫోన్ దాటదు.', 'iPhone सीमा: ऐप खुला रहने पर ही सुनता है। आवाज़ फ़ोन से बाहर नहीं जाती।')} />
        <Button title={sm.running ? t('stop') : t('start')} kind={sm.running ? 'soft' : 'primary'} icon={sm.running ? 'stop.fill' : 'ear.fill'} onPress={() => (sm.running ? stopSafeMode() : startSafeMode())} />
        {sm.error ? <Banner tone="bad" text={sm.error} /> : null}
        <Card>
          <T w="bold">{tr('Distress score', 'ప్రమాద శబ్ద స్కోరు', 'खतरे की आवाज़ स्कोर')}</T>
          <TickBar value={sm.frame?.scream ?? 0} />
          <Row><Tag text={`label: ${sm.frame?.label ?? '—'}`} tone="muted" /><Tag text={`speaker: ${Math.round((sm.frame?.speaker ?? 0) * 100)}%`} tone={(sm.frame?.speaker ?? 0) >= 0.3 ? 'warn' : 'muted'} /><Tag text={sm.decision} tone={sm.decision === 'countdown' ? 'bad' : sm.decision === 'checkin' ? 'warn' : 'ok'} /></Row>
          {cls.map(([k, v]) => <Row key={k}><T v="small" style={{ width: 90 }}>{k}</T><View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.surface3 }}><View style={{ width: `${Math.round(v * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} /></View></Row>)}
          {sm.frame?.keyword ? <Tag text={`keyword model: ${sm.frame.keyword} ${Math.round((sm.frame.keywordConf ?? 0) * 100)}%`} tone="bad" /> : null}
          <T v="caption" muted>{sm.reasons.join(' · ') || tr('Nothing unusual', 'అసాధారణం ఏమీ లేదు', 'कुछ असामान्य नहीं')}</T>
        </Card>
        <Card>
          <T w="bold">{tr('Heard (on-device speech)', 'విన్నది', 'सुना गया')}</T>
          <T v="small" muted>{sm.transcript || '…'}</T>
          <T v="caption" muted>{sm.speech ? (sm.onDevice ? 'On-device recognition ✓' : 'Speech recognition (server fallback disabled by design if on-device is unavailable)') : 'Speech off'}</T>
        </Card>
        <Card>
          <ListRow icon="sparkles" title={tr('Festival mode', 'పండుగ మోడ్', 'त्योहार मोड')} sub={tr('Crackers and drums alone never count (Diwali, Sankranti, weddings)', 'టపాసులు, డ్రమ్స్ మాత్రమే లెక్కకు రావు', 'पटाखे और ढोल अकेले नहीं गिने जाते')} right={<Button small kind={festival ? 'primary' : 'soft'} title={festival ? 'On' : 'Off'} onPress={() => setSettings({ festivalMode: !festival })} />} />
          <ListRow icon="cpu" title="Models" sub={`Apple sound classifier ${info.builtinClassifier ? '✓' : '—'} · MotherKWS ${info.kwsModel ? '✓' : '—'}`} />
        </Card>
        <Card>
          <T w="bold">{tr('Try a scene (no SOS is sent)', 'దృశ్యం ప్రయత్నించండి', 'एक दृश्य आज़माएँ')}</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {([['scream-night', 'Scream + shake at night'], ['tv', 'TV serial scream'], ['crackers', 'Festival crackers'], ['baby', 'Baby crying']] as const).map(([k, label]) => (
              <Button key={k} small kind="soft" title={label} onPress={() => { const r = simulateScene(k); setSim(`${label} → ${r.decision.toUpperCase()} (${r.signals} signal${r.signals === 1 ? '' : 's'}) ${r.reasons.join(' · ')}`); }} />
            ))}
          </Row>
          {sim ? <T v="small">{sim}</T> : null}
        </Card>
      </Screen>
    </>
  );
}
