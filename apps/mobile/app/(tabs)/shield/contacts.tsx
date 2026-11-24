import { Stack } from 'expo-router';
import { Screen } from '../../../src/ui';
import { ContactsEditor } from '../../onboarding';
import { useT } from '../../../src/theme';

export default function ContactsScreen() {
  const { t } = useT();
  return (<><Stack.Screen options={{ title: t('trustedCircle'), headerLargeTitle: false }} /><Screen><ContactsEditor /></Screen></>);
}
