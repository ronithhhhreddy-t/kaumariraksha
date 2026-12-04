// Apple Watch status and settings that are mirrored to the watch.
import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { Switch } from 'react-native';
import { Screen, T, Card, ListRow, Banner, Button } from '../../../src/ui';
import { watch } from '../../../modules/mother-native';
import { useStore, setSettings } from '../../../src/state/store';
import { pushWatchContext } from '../../../src/sos/engine';
import { useT } from '../../../src/theme';

export default function WatchScreen() {
  const { tr } = useT();
  const [st, setSt] = useState(watch.state());
  const w = useStore((s) => s.settings.watch);
  useEffect(() => { const s = watch.onState(setSt); return () => s?.remove(); }, []);
  const set = (p: Partial<typeof w>) => { setSettings({ watch: { ...w, ...p } }); setTimeout(pushWatchContext, 200); };
  return (
    <>
      <Stack.Screen options={{ title: 'Apple Watch', headerLargeTitle: false }} />
      <Screen>
        <Card>
          <ListRow icon="applewatch" title={st.paired ? tr('Paired', 'జతయింది', 'जुड़ी है') : tr('Not paired', 'జత కాలేదు', 'नहीं जुड़ी')} sub={`${st.installed ? 'MOTHER installed' : 'MOTHER not installed'} · ${st.reachable ? 'reachable now' : 'not reachable'}`} />
        </Card>
        <Card>
          <ListRow icon="phone.fill" title={tr('Direct calling from the watch', 'వాచ్ నుండి నేరుగా కాల్', 'वॉच से सीधी कॉल')} sub={tr('Sends contact numbers to the watch', 'నంబర్లు వాచ్‌కి వెళ్తాయి', 'नंबर वॉच पर जाएँगे')} right={<Switch value={w.directCalling} onValueChange={(v) => set({ directCalling: v })} />} />
          <ListRow icon="waveform" title={tr('Keyword listening during Walk Home', 'నడకలో కీవర్డ్ వినడం', 'पैदल चलते समय कीवर्ड')} sub={tr('Uses more battery; off below 20 %', 'బ్యాటరీ ఎక్కువ; 20% లోపు ఆఫ్', 'ज़्यादा बैटरी; 20% से नीचे बंद')} right={<Switch value={w.kws} onValueChange={(v) => set({ kws: v })} />} />
          <ListRow icon="circle.dashed" title={tr('Show reminder on the watch face', 'వాచ్ ఫేస్‌పై గుర్తింపు', 'वॉच फेस पर याद')} sub={tr('Off: only a status colour (privacy)', 'ఆఫ్: రంగు మాత్రమే', 'बंद: सिर्फ़ रंग')} right={<Switch value={w.complicationDetail} onValueChange={(v) => set({ complicationDetail: v })} />} />
        </Card>
        <Button title={tr('Send settings to the watch now', 'సెట్టింగ్స్ వాచ్‌కి పంపు', 'सेटिंग्स वॉच पर भेजें')} kind="soft" onPress={pushWatchContext} />
        <Button title={tr('Erase watch data', 'వాచ్ డేటా తొలగించు', 'वॉच डेटा मिटाएँ')} kind="ghost" onPress={() => watch.send({ type: 'erase', id: String(Date.now()) })} />
        <Banner tone="info" text={tr('The watch can’t send SMS by itself; it uses your iPhone, the server, or a call you tap.', 'వాచ్ స్వయంగా SMS పంపలేదు.', 'वॉच खुद SMS नहीं भेज सकती।')} />
        <T v="caption" muted>{tr('The watch receives only names, settings, the medical card and PIN hash records — never your PINs.', 'వాచ్‌కి పేర్లు, సెట్టింగ్స్, PIN హాష్ మాత్రమే.', 'वॉच को सिर्फ़ नाम, सेटिंग्स और PIN हैश मिलते हैं।')}</T>
      </Screen>
    </>
  );
}
