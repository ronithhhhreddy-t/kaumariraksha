// SOS history + post-incident report for police / One Stop Centre (template; the user reviews before sharing).
import { Stack } from 'expo-router';
import { Share } from 'react-native';
import { agent } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, Empty } from '../../../src/ui';
import { useStore } from '../../../src/state/store';
import { useT } from '../../../src/theme';

export default function History() {
  const { tr } = useT();
  const items = useStore((s) => s.history);
  return (
    <>
      <Stack.Screen options={{ title: tr('SOS history', 'SOS చరిత్ర', 'SOS इतिहास'), headerLargeTitle: false }} />
      <Screen>
        {!items.length ? <Empty icon="clock" title={tr('No SOS yet', 'ఇంకా SOS లేదు', 'अभी कोई SOS नहीं')} sub={tr('Your drills and real alerts will appear here.', 'డ్రిల్స్, అలర్ట్లు ఇక్కడ కనిపిస్తాయి.', 'अभ्यास और अलर्ट यहाँ दिखेंगे।')} /> : null}
        {items.map((inc) => (
          <Card key={inc.id}>
            <Row><Tag text={inc.phase} tone={inc.phase === 'resolved' ? 'ok' : inc.phase === 'cancelled' ? 'muted' : 'warn'} /><Tag text={inc.source} tone="info" />{inc.demo ? <Tag text="demo" tone="warn" /> : null}</Row>
            <T w="bold">{new Date(inc.startedAt).toLocaleString('en-IN')}</T>
            <T v="small" muted>{(inc.summary ?? agent.templateSummary(inc)).split('\n').slice(0, 4).join('\n')}</T>
            <Button small kind="soft" icon="square.and.arrow.up" title={tr('Share report (review first)', 'రిపోర్ట్ షేర్ (ముందు చూడండి)', 'रिपोर्ट साझा करें (पहले जाँचें)')} onPress={() => Share.share({ message: `MOTHER:001 incident report — DRAFT, check before sharing\n\n${inc.summary ?? agent.templateSummary(inc)}\n\nTimeline:\n${inc.timeline.map(agent.timelineLine).join('\n')}` })} />
          </Card>
        ))}
      </Screen>
    </>
  );
}
