import { Stack, useRouter } from 'expo-router';
import { Screen } from '../../../src/ui';
import { ContactsEditor } from '../../onboarding';
import { useT } from '../../../src/theme';
import { AskSakhi, Line } from '../../../src/nav/kit';

export default function ContactsScreen() {
  const { t, tr } = useT();
  const router = useRouter();
  return (<><Stack.Screen options={{ title: t('trustedCircle'), headerLargeTitle: false }} /><Screen><ContactsEditor /><Line boxed icon="location.fill" title={tr('Live tracking access', 'లైవ్ ట్రాకింగ్ యాక్సెస్', 'लाइव ट्रैकिंग पहुँच')} sub={tr('Invite contacts to follow your SOS live', 'మీ SOSను లైవ్‌గా చూడడానికి ఆహ్వానించండి', 'SOS लाइव देखने के लिए आमंत्रित करें')} onPress={() => router.navigate('/(tabs)/protect/invites' as never)} /><AskSakhi feature="contacts" /></Screen></>);
}
