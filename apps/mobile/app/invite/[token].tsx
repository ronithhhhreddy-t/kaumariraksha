// Opening an invitation link (mother001://invite/<token>): the invited contact, signed in to HIS own account,
// accepts or declines becoming a trusted contact who can follow her SOS live. Nothing happens without his tap.
// The token is checked on the server (one use, 7 days); this screen never shows anything about her.
import { useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, Card, T, Button, Banner } from '../../src/ui';
import { Note } from '../../src/nav/kit';
import { useSession, accountsAvailable, answerInvitation } from '../../src/platform/auth';
import { useT } from '../../src/theme';

export default function AcceptInvite() {
  const router = useRouter();
  const { tr } = useT();
  const session = useSession();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [state, setState] = useState<'idle' | 'busy' | 'accepted' | 'declined'>('idle');
  const [error, setError] = useState<string | null>(null);
  const answer = async (accept: boolean) => {
    setState('busy'); setError(null);
    const r = await answerInvitation(String(token ?? ''), accept);
    if (r.ok) setState(accept ? 'accepted' : 'declined'); else { setState('idle'); setError(r.error ?? null); }
  };
  return (
    <>
      <Stack.Screen options={{ title: tr('Trusted contact invitation', 'నమ్మకమైన కాంటాక్ట్ ఆహ్వానం', 'भरोसेमंद संपर्क निमंत्रण'), headerShown: true, headerBackButtonDisplayMode: 'minimal' }} />
      <Screen>
        {!accountsAvailable() ? <Note text={tr('This build has no server, so invitations cannot be accepted here.', 'ఈ బిల్డ్‌లో సర్వర్ లేదు.', 'इस बिल्ड में सर्वर नहीं है।')} />
          : state === 'accepted' ? (
            <Card>
              <T v="h2">{tr('You are now a trusted contact', 'మీరు ఇప్పుడు నమ్మకమైన కాంటాక్ట్', 'अब आप भरोसेमंद संपर्क हैं')}</T>
              <T muted>{tr('If she sends an SOS, you can follow her live location from your account until the SOS ends. You can stop this any time by asking her to remove you.', 'ఆమె SOS పంపితే, అది ముగిసే వరకు మీ ఖాతా నుండి లైవ్ లొకేషన్ చూడవచ్చు.', 'वह SOS भेजे तो उसके ख़त्म होने तक आप अपने खाते से उसकी लाइव लोकेशन देख सकते हैं।')}</T>
              <Button title={tr('Done', 'సరే', 'ठीक है')} onPress={() => router.replace('/(tabs)/home')} />
            </Card>
          ) : state === 'declined' ? (
            <Card>
              <T v="h2">{tr('Invitation declined', 'ఆహ్వానం తిరస్కరించారు', 'निमंत्रण अस्वीकार')}</T>
              <Button title={tr('Done', 'సరే', 'ठीक है')} onPress={() => router.replace('/(tabs)/home')} />
            </Card>
          ) : !session ? (
            <Card>
              <T>{tr('Someone added you as a trusted contact. Sign in to your own account to answer, then open the link again.', 'ఎవరో మిమ్మల్ని నమ్మకమైన కాంటాక్ట్‌గా జోడించారు. జవాబివ్వడానికి మీ ఖాతాలో సైన్ ఇన్ చేసి, లింక్ మళ్లీ తెరవండి.', 'किसी ने आपको भरोसेमंद संपर्क बनाया है। जवाब देने के लिए अपने खाते में साइन इन करें और लिंक फिर खोलें।')}</T>
              <Button title={tr('Sign in', 'సైన్ ఇన్', 'साइन इन')} onPress={() => router.navigate('/(tabs)/more/account' as never, { withAnchor: true })} />
            </Card>
          ) : (
            <Card>
              <T v="h2">{tr('Become a trusted contact?', 'నమ్మకమైన కాంటాక్ట్ అవుతారా?', 'भरोसेमंद संपर्क बनेंगे?')}</T>
              <T muted>{tr('Someone who trusts you invited you. If you accept, you can follow her live location from your account during an SOS she sends, and tell her you are on the way. You see nothing else.', 'మిమ్మల్ని నమ్మే వ్యక్తి ఆహ్వానించారు. అంగీకరిస్తే, ఆమె పంపిన SOS సమయంలో లైవ్ లొకేషన్ చూసి, "వస్తున్నా" అని చెప్పవచ్చు. ఇంకేమీ కనిపించదు.', 'आप पर भरोसा करने वाली किसी ने आमंत्रित किया है। स्वीकार करने पर उसके भेजे SOS के दौरान आप लाइव लोकेशन देख सकेंगे और बता सकेंगे कि आप आ रहे हैं। और कुछ नहीं दिखेगा।')}</T>
              {error ? <Banner tone="bad" text={error} /> : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="soft" style={{ flex: 1 }} title={tr('Decline', 'తిరస్కరించు', 'मना करें')} disabled={state === 'busy'} onPress={() => answer(false)} />
                <Button style={{ flex: 1 }} title={state === 'busy' ? '…' : tr('Accept', 'అంగీకరించు', 'स्वीकार करें')} disabled={state === 'busy'} onPress={() => answer(true)} />
              </View>
            </Card>
          )}
      </Screen>
    </>
  );
}
