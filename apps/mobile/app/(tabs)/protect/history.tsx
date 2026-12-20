// SOS history + post-incident report for police / One Stop Centre (template; the user reviews before sharing).
import { useState } from 'react';
import { Stack } from 'expo-router';
import { Share } from 'react-native';
import { PinPad } from '../../../src/ui/pinpad';
import { verifyPin } from '../../../src/state/pin-core';
import { dispatch } from '../../../src/sos/engine';
import { agent } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, Empty } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { useT } from '../../../src/theme';

export default function History() {
  const { tr } = useT();
  const items = useStore((s) => s.history);
  const running = useStore((s) => (s.incident && s.incident.phase === 'active' && (s.incident.silent || s.incident.displayCancelled) ? s.incident : null));
  // A silent / fake-cancelled SOS is invisible everywhere. In a safe moment she can stop it here with the
  // NORMAL PIN. The label is deliberately generic; the SOS PIN changes nothing.
  const [checking, setChecking] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <Stack.Screen options={{ title: tr('SOS history', 'SOS చరిత్ర', 'SOS इतिहास'), headerLargeTitle: false }} />
      <Screen>
        {unlocked && running ? (
          <Card>
            <T w="bold">{tr('A silent SOS is still running', 'నిశ్శబ్ద SOS ఇంకా నడుస్తోంది', 'एक साइलेंट SOS अभी चल रहा है')}</T>
            <T v="small" muted>{new Date(running.startedAt).toLocaleString('en-IN')} · {running.source}</T>
            <Button title={tr("I'm safe — stop it", 'నేను సురక్షితం — ఆపండి', 'मैं सुरक्षित हूँ — रोकें')} onPress={() => { dispatch({ type: 'CANCEL', pin: 'real' }); setUnlocked(false); setChecking(false); }} />
          </Card>
        ) : checking ? (
          <PinPad title={tr('Enter your PIN', 'మీ PIN ఇవ్వండి', 'अपना PIN डालें')} message={msg} onSubmit={async (p) => { const r = await verifyPin(p); if (r === 'real') { setUnlocked(true); setMsg(null); } else { setChecking(false); setMsg(null); } }} />
        ) : (
          <Button kind="ghost" small icon="lock.fill" title={tr('Private: check with PIN', 'ప్రైవేట్: PINతో చూడండి', 'निजी: PIN से देखें')} onPress={() => setChecking(true)} />
        )}
        {unlocked && !running ? <T v="small" muted>{tr('Nothing private is running.', 'ఏదీ నడవడం లేదు.', 'कुछ नहीं चल रहा।')}</T> : null}
        {!items.length ? <Empty icon="clock" title={tr('No SOS yet', 'ఇంకా SOS లేదు', 'अभी कोई SOS नहीं')} sub={tr('Your drills and real alerts will appear here.', 'డ్రిల్స్, అలర్ట్లు ఇక్కడ కనిపిస్తాయి.', 'अभ्यास और अलर्ट यहाँ दिखेंगे।')} /> : null}
        {items.map((inc) => (
          <Card key={inc.id}>
            <Row><Tag text={inc.phase} tone={inc.phase === 'resolved' ? 'ok' : inc.phase === 'cancelled' ? 'muted' : 'warn'} /><Tag text={inc.source} tone="info" />{inc.demo ? <Tag text="practice" tone="warn" /> : null}</Row>
            <T w="bold">{new Date(inc.startedAt).toLocaleString('en-IN')}</T>
            <T v="small" muted>{(inc.summary ?? agent.templateSummary(inc)).split('\n').slice(0, 4).join('\n')}</T>
            <Button small kind="soft" icon="square.and.arrow.up" title={tr('Share report (review first)', 'రిపోర్ట్ షేర్ (ముందు చూడండి)', 'रिपोर्ट साझा करें (पहले जाँचें)')} onPress={() => Share.share({ message: `MOTHER:001 incident report — DRAFT, check before sharing\n\n${inc.summary ?? agent.templateSummary(inc)}\n\nTimeline:\n${inc.timeline.map(agent.timelineLine).join('\n')}` })} />
          </Card>
        ))}
      </Screen>
    </>
  );
}
