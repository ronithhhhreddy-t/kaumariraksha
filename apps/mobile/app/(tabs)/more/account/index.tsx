// Your account (optional): create an account or sign in with Supabase Auth (email, or phone + SMS code), see who you are signed in as, back up
// trusted contacts, sign out, reset the password, or ask for the account to be deleted. Everything in the app
// works as a guest; an account only links her SOS to her and lets contacts with accounts follow it.
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Button, Banner } from '../../../../src/ui';
import { Page, Line, Note, Divider } from '../../../../src/nav/kit';
import { useSession, accountsAvailable, signOut, backupContacts, requestAccountDeletion } from '../../../../src/platform/auth';
import { AccountForm, TestSessionCard } from '../../../../src/ui/account-form';
import { SosNameCard } from '../../../../src/ui/sos-name';
import { useStore } from '../../../../src/state/store';
import { useT, useTheme } from '../../../../src/theme';

export default function Account() {
  const { tr } = useT();
  const router = useRouter();
  const { c } = useTheme();
  const session = useSession();
  const contacts = useStore((s) => s.contacts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!accountsAvailable()) {
    return (
      <Page title={tr('Your account', 'మీ ఖాతా', 'आपका खाता')}>
        <Note text={tr('Accounts are not set up in this build (no server). Everything works as a guest: SOS, contacts, Sakhi and the map stay on this phone.', 'ఈ బిల్డ్‌లో ఖాతాలు లేవు. అన్నీ అతిథిగా పనిచేస్తాయి.', 'इस बिल्ड में खाते नहीं हैं। सब कुछ अतिथि के रूप में चलता है।')} />
      </Page>
    );
  }

  if (session) {
    return (
      <Page title={tr('Your account', 'మీ ఖాతా', 'आपका खाता')} intro={tr('Signed in. Your SOS is linked to your account so trusted contacts with an account can follow it.', 'సైన్ ఇన్ అయ్యారు. మీ SOS మీ ఖాతాకు లింక్ అవుతుంది.', 'साइन इन हैं। आपका SOS आपके खाते से जुड़ता है।')}>
        <SosNameCard />
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          <Line icon="person.crop.circle.badge.checkmark" tint={c.success} title={session.user.name || session.user.email} sub={session.user.email} />
          <Divider />
          <Line icon="person.2.fill" title={tr('Back up trusted contacts', 'కాంటాక్టుల బ్యాకప్', 'संपर्कों का बैकअप')} sub={tr(`${contacts.length} on this phone · adds new ones, updates changed ones`, `ఈ ఫోన్‌లో ${contacts.length}`, `इस फ़ोन पर ${contacts.length}`)}
            onPress={async () => {
              setBusy(true); const r = await backupContacts(contacts.map((x) => ({ name: x.name, phone: x.phone, relation: x.relation }))); setBusy(false);
              if (r.ok) setInfo(tr(`${r.count} contact${r.count === 1 ? '' : 's'} saved to your account${r.skipped ? ` · ${r.skipped} without a usable number skipped` : ''}.`, `${r.count} కాంటాక్టులు సేవ్ అయ్యాయి.`, `${r.count} संपर्क सेव हुए।`));
              else setError(r.error ?? null);
            }} />
          <Divider />
          <Line icon="location.fill" title={tr('Live tracking access', 'లైవ్ ట్రాకింగ్ యాక్సెస్', 'लाइव ट्रैकिंग पहुँच')} sub={tr('Invite contacts, see who accepted, remove access', 'ఆహ్వానించండి, ఎవరు అంగీకరించారో చూడండి', 'आमंत्रित करें, किसने स्वीकार किया देखें')} onPress={() => router.navigate('/(tabs)/protect/invites' as never, { withAnchor: true })} />
        </Card>
        <TestSessionCard session={session} />
        {info ? <Banner tone="ok" text={info} /> : null}
        {error ? <Banner tone="bad" text={error} /> : null}
        <Button title={tr('Sign out', 'సైన్ అవుట్', 'साइन आउट')} kind="soft" icon="xmark.circle" onPress={() => signOut()} disabled={busy} />
        <Note text={tr('Signing out keeps everything on this phone (contacts, history, vault). Only the link to your account stops.', 'సైన్ అవుట్ చేసినా ఫోన్‌లోని డేటా ఉంటుంది.', 'साइन आउट करने पर भी फ़ोन का डेटा रहता है।')} />
        <Pressable accessibilityRole="button" onPress={() => Alert.alert(tr('Delete account?', 'ఖాతా తొలగించాలా?', 'खाता हटाएँ?'), tr('This asks our team to erase your account and everything synced to it. Data on this phone is not touched. You will be signed out.', 'మీ ఖాతాను, సింక్ అయిన డేటాను తొలగించమని అభ్యర్థన. ఫోన్ డేటా అలాగే ఉంటుంది.', 'खाता और सिंक हुआ डेटा मिटाने का अनुरोध। फ़ोन का डेटा नहीं हटेगा।'), [
          { text: tr('Cancel', 'రద్దు', 'रद्द करें'), style: 'cancel' },
          { text: tr('Request deletion', 'తొలగింపు అభ్యర్థన', 'हटाने का अनुरोध'), style: 'destructive', onPress: async () => { const r = await requestAccountDeletion(); if (!r.ok) setError(r.error ?? null); else Alert.alert(tr('Request filed', 'అభ్యర్థన నమోదైంది', 'अनुरोध दर्ज'), tr('You are signed out. The erase request is handled within 30 days.', 'మీరు సైన్ అవుట్ అయ్యారు.', 'आप साइन आउट हो गईं।')); } },
        ])} style={{ alignSelf: 'center', padding: 12 }}>
          <T v="small" w="semi" color={c.accent}>{tr('Delete my account…', 'నా ఖాతా తొలగించు…', 'मेरा खाता हटाएँ…')}</T>
        </Pressable>
      </Page>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page title={tr('Your account', 'మీ ఖాతా', 'आपका खाता')} intro={tr('Optional. SOS and every safety feature work without an account.', 'ఐచ్ఛికం. ఖాతా లేకుండానే SOS పనిచేస్తుంది.', 'वैकल्पिक। खाते के बिना भी SOS चलता है।')}>
        <SosNameCard />
        <AccountForm onQuickLogin={(p) => router.push(p.route as never)} />
        <View style={{ gap: 8 }}>
          <Note icon="lock.shield" text={tr('Your vault, PINs and Sakhi chats never leave this phone, with or without an account. SOS audio leaves it only if you switch on “Send SOS audio to the support team”.', 'వాల్ట్, PINలు, సఖి చాట్‌లు ఈ ఫోన్ దాటవు. “SOS ఆడియోను సహాయ బృందానికి పంపు” ఆన్ చేస్తేనే SOS ఆడియో వెళ్తుంది.', 'वॉल्ट, PIN और सखी चैट इस फ़ोन से बाहर नहीं जाते। SOS ऑडियो तभी जाता है जब आप “SOS ऑडियो सहायता टीम को भेजें” चालू करें।')} />
        </View>
      </Page>
    </KeyboardAvoidingView>
  );
}
