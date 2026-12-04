// Live tracking access: which trusted contacts may follow her SOS live, invite one (one-time link, 7 days),
// see whether he accepted, and remove access. Needs her account (Supabase); the SMS SOS works without any of this.
// A contact only gets access after he accepts with his own account; a number in her phonebook is not enough.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ExpoCrypto from 'expo-crypto';
import { Card, T, Button, Banner } from '../../../src/ui';
import { Page, Line, Pill, Divider, Note, AskSakhi } from '../../../src/nav/kit';
import { useSession, accountsAvailable, listServerContacts, backupContacts, createInvitation, revokeContact, type ServerContact } from '../../../src/platform/auth';
import { useStore } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';

const sha256Hex = (s: string) => ExpoCrypto.digestStringAsync(ExpoCrypto.CryptoDigestAlgorithm.SHA256, s, { encoding: ExpoCrypto.CryptoEncoding.HEX });

export default function Invites() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const session = useSession();
  const local = useStore((s) => s.contacts);
  const [list, setList] = useState<ServerContact[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    setError(null);
    const r = await listServerContacts();
    if (r.ok) setList(r.contacts); else setError(r.error ?? null);
  }, [session]);
  useEffect(() => { load(); }, [load]);

  const statusPill = (x: ServerContact) => x.status === 'active'
    ? <Pill tone="ok" text={tr('Accepted', 'అంగీకరించారు', 'स्वीकार किया')} />
    : x.status === 'declined' ? <Pill tone="muted" text={tr('Declined', 'తిరస్కరించారు', 'मना किया')} />
      : <Pill tone="warn" text={tr('Not accepted yet', 'ఇంకా అంగీకరించలేదు', 'अभी स्वीकार नहीं')} />;

  const invite = async (x: ServerContact) => {
    setBusy(x.id); setError(null); setInfo(null);
    const r = await createInvitation(x.id, { randomBytes: (n) => ExpoCrypto.getRandomBytes(n), sha256Hex });
    setBusy(null);
    if (!r.ok || !r.link) { setError(r.error ?? null); return; }
    const msg = tr(
      `I added you as a trusted contact in MOTHER:001. If I ever send an SOS, you can follow my live location. Open this link in the MOTHER:001 app and accept (valid for 7 days): ${r.link}`,
      `MOTHER:001లో మిమ్మల్ని నమ్మకమైన కాంటాక్ట్‌గా జోడించాను. నేను SOS పంపితే మీరు నా లైవ్ లొకేషన్ చూడవచ్చు. MOTHER:001 యాప్‌లో ఈ లింక్ తెరిచి అంగీకరించండి (7 రోజులు): ${r.link}`,
      `मैंने आपको MOTHER:001 में भरोसेमंद संपर्क बनाया है। मैं SOS भेजूँ तो आप मेरी लाइव लोकेशन देख सकते हैं। MOTHER:001 ऐप में यह लिंक खोलकर स्वीकार करें (7 दिन तक): ${r.link}`);
    await Share.share({ message: msg }).catch(() => null);
    setInfo(tr(`Invitation ready for ${x.name}. It works once and expires in 7 days.`, `${x.name}కి ఆహ్వానం సిద్ధం. ఒక్కసారి పనిచేస్తుంది, 7 రోజుల్లో ముగుస్తుంది.`, `${x.name} के लिए निमंत्रण तैयार। एक बार चलता है, 7 दिन में ख़त्म।`));
  };
  const remove = (x: ServerContact) => Alert.alert(
    tr(`Remove ${x.name}'s access?`, `${x.name} యాక్సెస్ తొలగించాలా?`, `${x.name} की पहुँच हटाएँ?`),
    tr('He will no longer see your SOS or live location through his account. He stays in your contacts on this phone, so SMS alerts still go to him.', 'అతను తన ఖాతా ద్వారా మీ SOS, లైవ్ లొకేషన్ ఇక చూడలేరు. ఈ ఫోన్‌లోని కాంటాక్టుల్లో ఉంటారు, SMS అలర్ట్‌లు వెళ్తాయి.', 'वे अपने खाते से अब आपका SOS और लाइव लोकेशन नहीं देख पाएँगे। इस फ़ोन के संपर्कों में रहेंगे, SMS अलर्ट जाते रहेंगे।'),
    [{ text: tr('Cancel', 'రద్దు', 'रद्द करें'), style: 'cancel' }, { text: tr('Remove access', 'యాక్సెస్ తొలగించు', 'पहुँच हटाएँ'), style: 'destructive', onPress: async () => {
      setBusy(x.id); const r = await revokeContact(x.id); setBusy(null);
      if (r.ok) { setInfo(tr('Access removed.', 'యాక్సెస్ తొలగించబడింది.', 'पहुँच हटा दी गई।')); load(); } else setError(r.error ?? null);
    } }]);

  const title = tr('Live tracking access', 'లైవ్ ట్రాకింగ్ యాక్సెస్', 'लाइव ट्रैकिंग पहुँच');
  if (!accountsAvailable()) return <Page title={title}><Note text={tr('This build has no server, so live tracking for contacts is not available. Your SMS SOS still works.', 'ఈ బిల్డ్‌లో సర్వర్ లేదు. SMS SOS పనిచేస్తుంది.', 'इस बिल्ड में सर्वर नहीं है। SMS SOS चलता है।')} /></Page>;
  if (!session) {
    return (
      <Page title={title} intro={tr('Invited contacts can follow your SOS live, from their own account.', 'ఆహ్వానించిన కాంటాక్టులు తమ ఖాతా నుండి మీ SOSను లైవ్‌గా చూడగలరు.', 'आमंत्रित संपर्क अपने खाते से आपका SOS लाइव देख सकते हैं।')}>
        <Note text={tr('Sign in first. Your SMS SOS works without an account.', 'ముందు సైన్ ఇన్ చేయండి. ఖాతా లేకుండా SMS SOS పనిచేస్తుంది.', 'पहले साइन इन करें। खाते के बिना SMS SOS चलता है।')} />
        <Button title={tr('Sign in or create account', 'సైన్ ఇన్ / ఖాతా సృష్టించు', 'साइन इन / खाता बनाएँ')} onPress={() => router.navigate('/(tabs)/more/account' as never, { withAnchor: true })} />
      </Page>
    );
  }
  return (
    <Page title={title} intro={tr('A contact can follow your SOS live only after you invite him and he accepts with his own account.', 'మీరు ఆహ్వానించి, అతను తన ఖాతాతో అంగీకరించిన తర్వాతే మీ SOSను లైవ్‌గా చూడగలరు.', 'आपके आमंत्रित करने और उनके अपने खाते से स्वीकार करने के बाद ही वे आपका SOS लाइव देख सकते हैं।')}>
      {error ? <Banner tone="bad" text={error} /> : null}
      {info ? <Banner tone="ok" text={info} /> : null}
      {list === null ? <T muted>{tr('Loading…', 'లోడ్ అవుతోంది…', 'लोड हो रहा है…')}</T> : list.length === 0 ? (
        <Card>
          <T>{tr('Your account has no contacts yet. Copy the contacts on this phone to your account first.', 'మీ ఖాతాలో ఇంకా కాంటాక్టులు లేవు. ముందు ఈ ఫోన్‌లోని కాంటాక్టులను ఖాతాకు కాపీ చేయండి.', 'आपके खाते में अभी संपर्क नहीं हैं। पहले इस फ़ोन के संपर्क खाते में कॉपी करें।')}</T>
          <Button title={tr(`Copy ${local.length} contact${local.length === 1 ? '' : 's'} to my account`, `${local.length} కాంటాక్టులు ఖాతాకు కాపీ`, `${local.length} संपर्क खाते में कॉपी करें`)} disabled={!local.length || busy === 'backup'}
            onPress={async () => { setBusy('backup'); const r = await backupContacts(local.map((x) => ({ name: x.name, phone: x.phone, relation: x.relation }))); setBusy(null); if (!r.ok) setError(r.error ?? null); load(); }} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {list.map((x, i) => (
            <View key={x.id}>
              {i ? <Divider /> : null}
              <Line icon="person.fill" title={x.name} sub={`${x.relation ?? tr('Contact', 'కాంటాక్ట్', 'संपर्क')} · ${i + 1}`} right={statusPill(x)} />
              <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 10 }}>
                {x.status !== 'active' ? <Button small kind="primary" style={{ flex: 1 }} title={busy === x.id ? '…' : tr('Send invite', 'ఆహ్వానం పంపు', 'निमंत्रण भेजें')} disabled={busy === x.id} onPress={() => invite(x)} /> : null}
                <Button small kind="soft" style={{ flex: 1 }} title={tr('Remove access', 'యాక్సెస్ తొలగించు', 'पहुँच हटाएँ')} disabled={busy === x.id} onPress={() => remove(x)} />
              </View>
            </View>
          ))}
        </Card>
      )}
      <Note icon="lock.shield" text={tr('He sees your live location only during an SOS you send, and only until it ends. He never sees your vault, notes or Sakhi chats.', 'మీరు పంపిన SOS జరుగుతున్నంత సేపు మాత్రమే లైవ్ లొకేషన్ చూస్తారు. వాల్ట్, నోట్స్, సఖి చాట్‌లు ఎప్పుడూ చూడలేరు.', 'वे सिर्फ़ आपके भेजे SOS के दौरान, उसके ख़त्म होने तक, लाइव लोकेशन देखते हैं। वॉल्ट, नोट्स या सखी चैट कभी नहीं।')} />
      <Button small kind="ghost" title={tr('Refresh', 'రిఫ్రెష్', 'रीफ़्रेश')} icon="arrow.counterclockwise" onPress={load} />
      <AskSakhi feature="contacts" />
    </Page>
  );
}
