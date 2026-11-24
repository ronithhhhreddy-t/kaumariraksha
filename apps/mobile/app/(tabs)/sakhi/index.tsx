// Sakhi — on-device assistant. Rules catch urgent danger first (countdown, cancellable). Then intent
// (trained model, rules fallback) → retrieval over the legal library / schemes / helplines / danger signs →
// an answer ONLY from what was retrieved, every claim cited; otherwise "I don't know" + 181 / 15100.
import { useState } from 'react';
import { View, Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { sakhi, type agent } from '@mother/core';
import { Screen, T, Card, Row, Tag, Button, Icon, ListRow, Banner, Hero } from '../../../src/ui';
import { trigger } from '../../../src/sos/engine';
import { useStore } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

type Msg = { q: string; a: Awaited<ReturnType<typeof sakhi.ask>> };
export default function Sakhi() {
  const router = useRouter();
  const { t, tr, lang } = useT();
  const { c } = useTheme();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [query, setQuery] = useState('');
  const pregnant = useStore((s) => s.medical.pregnant);
  const ask = async (q: string) => {
    if (!q.trim()) return;
    const a = await sakhi.ask(q, { lang, pregnantOrInfant: pregnant });
    setMsgs((m) => [{ q, a }, ...m].slice(0, 20));
    if (a.urgent) trigger('voice', { origin: 'user' }); // rules matched urgent danger → normal 10 s countdown
  };
  const runTool = (tool: string, args: Record<string, unknown>) => {
    if (tool === 'find_help_point') router.push('/(tabs)/map');
    else if (tool === 'check_scheme_eligibility') router.push('/(tabs)/yojana');
    else if (tool === 'draft_complaint') router.push({ pathname: '/(tabs)/sakhi/complaint', params: { kind: String(args.kind ?? 'police') } });
    else if (tool === 'check_scam') router.push({ pathname: '/(tabs)/sakhi/scam', params: { text: String(args.text ?? '') } });
    else if (tool === 'open_page' && args.page === 'safety-plan') router.push('/(tabs)/sakhi/vault');
  };
  const suggestions = [tr('My husband hits me, what can I do?', 'నా భర్త కొడుతున్నాడు, ఏం చేయాలి?', 'मेरे पति मारते हैं, क्या करूँ?'), tr('Is there any scheme for my second daughter?', 'రెండో కూతురికి ఏదైనా పథకం ఉందా?', 'दूसरी बेटी के लिए कोई योजना है?'), tr('Someone says I am under digital arrest', 'డిజిటల్ అరెస్ట్ అంటున్నారు', 'कोई डिजिटल अरेस्ट बोल रहा है'), tr('My boss harasses me at work', 'ఆఫీసులో బాస్ వేధిస్తున్నాడు', 'दफ़्तर में बॉस परेशान करता है')];
  return (
    <>
      <Stack.Screen options={{ title: t('tabSakhi'), headerSearchBarOptions: { placeholder: t('askSakhi'), onChangeText: (e) => setQuery(e.nativeEvent.text), onSearchButtonPress: (e) => ask(e.nativeEvent.text), hideWhenScrolling: false } }} />
      <Screen>
        {!msgs.length ? (
          <Hero g="violet">
            <Row><Icon name="sparkles" color="#fff" /><T v="h2" color="#fff">Sakhi</T></Row>
            <T color="#eee">{tr('Ask about your rights, schemes, health or safety. Answers come only from the library on this phone, with the law and section.', 'మీ హక్కులు, పథకాలు, ఆరోగ్యం గురించి అడగండి. జవాబులు ఈ ఫోన్‌లోని లైబ్రరీ నుండే, చట్టం, సెక్షన్‌తో.', 'अपने अधिकार, योजनाएँ, स्वास्थ्य के बारे में पूछें। जवाब इसी फ़ोन की लाइब्रेरी से, कानून और धारा के साथ।')}</T>
          </Hero>
        ) : null}
        {!msgs.length ? suggestions.map((s) => <Card key={s} onPress={() => ask(s)}><Row><Icon name="text.bubble" color={c.info} /><T style={{ flex: 1 }}>{s}</T></Row></Card>) : null}
        {query && !msgs.some((m) => m.q === query) ? <Button title={`${tr('Ask', 'అడగండి', 'पूछें')}: “${query.slice(0, 40)}”`} icon="paperplane.fill" onPress={() => ask(query)} /> : null}
        {msgs.map(({ q, a }, i) => (
          <View key={i} style={{ gap: 8 }}>
            <View style={{ alignSelf: 'flex-end', backgroundColor: c.ink, borderRadius: 18, padding: 12, maxWidth: '85%' }}><T color={c.bg}>{q}</T></View>
            <Card style={a.urgent ? { borderColor: c.accent, borderWidth: 2 } : undefined}>
              <T>{a.text}</T>
              <Row style={{ flexWrap: 'wrap' }}>{a.citations.map((ct) => <Tag key={ct.id} text={ct.cite} tone={ct.verified === true ? 'ok' : 'info'} icon="book.closed.fill" />)}</Row>
              {a.reviewFlag ? <T v="caption" color={c.warning}>{a.reviewFlag}</T> : null}
              <Row style={{ flexWrap: 'wrap' }}>
                {a.helplines.map((h) => <Button key={h} small kind="soft" icon="phone.fill" title={h} onPress={() => Linking.openURL(`tel:${h}`)} />)}
                {a.tools.filter((x) => x.tool !== 'start_sos').map((x) => <Button key={x.tool} small kind="ghost" title={x.tool.replace(/_/g, ' ')} onPress={() => runTool(x.tool, x.args)} />)}
              </Row>
              <T v="caption" muted>{a.source === 'fallback' ? 'rules' : a.source} · {a.intent}</T>
            </Card>
          </View>
        ))}
        <Card>
          <ListRow icon="exclamationmark.shield.fill" title={tr('Scam checker', 'మోసం తనిఖీ', 'धोखा जाँच')} sub="Digital arrest · KYC · lottery · sextortion → 1930" onPress={() => router.push('/(tabs)/sakhi/scam')} />
          <ListRow icon="lock.fill" title={tr('Vault & safety plan', 'వాల్ట్ & భద్రతా ప్రణాళిక', 'वॉल्ट और सुरक्षा योजना')} sub={tr('PIN-locked evidence, notes, dossier', 'PIN లాక్ చేసిన సాక్ష్యం', 'PIN से बंद सबूत')} onPress={() => router.push('/(tabs)/sakhi/vault')} />
          <ListRow icon="doc.text.fill" title={tr('Complaint drafter', 'ఫిర్యాదు డ్రాఫ్ట్', 'शिकायत ड्राफ़्ट')} sub="Police · POSH · DV · Cyber" onPress={() => router.push('/(tabs)/sakhi/complaint')} />
          <ListRow icon="books.vertical.fill" title={tr('Legal library', 'చట్టాల లైబ్రరీ', 'कानून लाइब्रेरी')} sub="BNS · PWDVA · POSH · POCSO · Dowry · IT Act" onPress={() => router.push('/(tabs)/sakhi/legal')} />
          <ListRow icon="phone.circle.fill" title={tr('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन')} sub="112 · 181 · 1098 · 1930 · 108 · 14416 · 15100" onPress={() => router.push('/(tabs)/sakhi/helplines')} />
        </Card>
        <Banner tone="info" text={t('notLegalAdvice')} />
      </Screen>
    </>
  );
}
export type { agent };
