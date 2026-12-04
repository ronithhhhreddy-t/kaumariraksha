// Your account (optional): create an account or sign in with Supabase Auth, see who you are signed in as, back up
// trusted contacts, sign out, reset the password, or ask for the account to be deleted. Everything in the app
// works as a guest; an account only links her SOS to her and lets contacts with accounts follow it.
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Button, Row, Banner } from '../../../../src/ui';
import { Page, Field, Line, Note, Divider } from '../../../../src/nav/kit';
import { useSession, accountsAvailable, signIn, signUp, signOut, sendPasswordReset, backupContacts, requestAccountDeletion, validate } from '../../../../src/platform/auth';
import { useStore } from '../../../../src/state/store';
import { useT, useTheme } from '../../../../src/theme';

export default function Account() {
  const { tr } = useT();
  const router = useRouter();
  const { c } = useTheme();
  const session = useSession();
  const contacts = useStore((s) => s.contacts);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    setError(null); setInfo(null);
    const bad = validate(email, password, mode);
    if (bad) { setError(bad); return; }
    setBusy(true);
    const r = mode === 'signup' ? await signUp(email, password, name) : await signIn(email, password);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setPassword('');
    if (r.message) setInfo(r.message);
  };
  const reset = async () => {
    setError(null); setInfo(null); setBusy(true);
    const r = await sendPasswordReset(email);
    setBusy(false);
    if (r.ok) setInfo(r.message ?? null); else setError(r.error);
  };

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
        <Row>
          {(['signin', 'signup'] as const).map((m) => (
            <Button key={m} small kind={mode === m ? 'primary' : 'soft'} style={{ flex: 1 }} title={m === 'signin' ? tr('Sign in', 'సైన్ ఇన్', 'साइन इन') : tr('Create account', 'ఖాతా సృష్టించు', 'खाता बनाएँ')} onPress={() => { setMode(m); setError(null); setInfo(null); }} />
          ))}
        </Row>
        <Card>
          {mode === 'signup' ? <Field label={tr('Your name (optional)', 'మీ పేరు', 'आपका नाम')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={60} /> : null}
          <Field label={tr('Email', 'ఈమెయిల్', 'ईमेल')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" />
          <Field label={tr('Password', 'పాస్‌వర్డ్', 'पासवर्ड')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} textContentType={mode === 'signup' ? 'newPassword' : 'password'} onSubmitEditing={submit} returnKeyType="go" />
          {error ? <Banner tone="bad" text={error} /> : null}
          {info ? <Banner tone="ok" text={info} /> : null}
          <Button title={busy ? '…' : mode === 'signup' ? tr('Create account', 'ఖాతా సృష్టించు', 'खाता बनाएँ') : tr('Sign in', 'సైన్ ఇన్', 'साइन इन')} onPress={submit} disabled={busy} />
          {mode === 'signin' ? (
            <Pressable onPress={reset} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
              <T v="small" w="semi" color={c.accent}>{tr('Forgot password? Email me a reset link', 'పాస్‌వర్డ్ మర్చిపోయారా?', 'पासवर्ड भूल गईं?')}</T>
            </Pressable>
          ) : null}
        </Card>
        <View style={{ gap: 8 }}>
          <Note icon="lock.shield" text={tr('Your vault, PINs, recordings and Sakhi chats never leave this phone, with or without an account.', 'వాల్ట్, PINలు, రికార్డింగ్‌లు, సఖి చాట్‌లు ఫోన్ దాటవు.', 'वॉल्ट, PIN, रिकॉर्डिंग और सखी चैट फ़ोन से बाहर नहीं जाते।')} />
        </View>
      </Page>
    </KeyboardAvoidingView>
  );
}
