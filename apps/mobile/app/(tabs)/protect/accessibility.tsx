// Accessibility: text size, reduced motion, theme, vibration-only alerts. VoiceOver / TalkBack labels are on
// every control; the system Reduce Motion setting is followed automatically.
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Toggle, Divider, Note } from '../../../src/nav/kit';
import { useStore, setSettings } from '../../../src/state/store';
import { useT } from '../../../src/theme';
import { IOS } from '../../../src/platform/os';

export default function Accessibility() {
  const { tr } = useT();
  const st = useStore((x) => x.settings);
  return (
    <Page title={tr('Accessibility', 'అందుబాటు', 'सुलभता')}>
      <Card>
        <T w="bold">{tr('Text size', 'అక్షరాల పరిమాణం', 'अक्षर का आकार')}</T>
        <Row>{(['normal', 'large', 'xlarge'] as const).map((k) => <Button key={k} small kind={st.textScale === k ? 'primary' : 'soft'} title={{ normal: 'A', large: 'A+', xlarge: 'A++' }[k]} onPress={() => setSettings({ textScale: k })} style={{ flex: 1 }} />)}</Row>
        <T muted>{tr('This is how text will look.', 'అక్షరాలు ఇలా కనిపిస్తాయి.', 'अक्षर ऐसे दिखेंगे।')}</T>
      </Card>
      <Card>
        <T w="bold">{tr('Appearance', 'రూపం', 'रूप')}</T>
        <Row>{(['auto', 'light', 'dark'] as const).map((k) => <Button key={k} small kind={st.theme === k ? 'primary' : 'soft'} title={{ auto: tr('Auto', 'ఆటో', 'ऑटो'), light: tr('Light', 'లైట్', 'लाइट'), dark: tr('Dark', 'డార్క్', 'डार्क') }[k]} onPress={() => setSettings({ theme: k })} style={{ flex: 1 }} />)}</Row>
      </Card>
      <Card>
        <Toggle icon="figure.walk.motion" title={tr('Reduce motion', 'కదలిక తగ్గించు', 'गति कम करें')} sub={tr('Also follows the phone’s own setting', 'ఫోన్ సెట్టింగ్‌ను కూడా అనుసరిస్తుంది', 'फ़ोन की सेटिंग भी मानता है')} value={st.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} />
        <Divider />
        <Toggle icon="iphone.radiowaves.left.and.right" title={tr('Vibration-only alerts', 'కంపనం మాత్రమే', 'सिर्फ़ कंपन')} sub={tr('For deaf users or quiet places', 'వినికిడి లోపం / నిశ్శబ్ద ప్రదేశాలకు', 'बधिर या शांत जगहों के लिए')} value={st.hapticOnly} onChange={(v) => setSettings({ hapticOnly: v })} />
        <Divider />
        <Toggle icon="speaker.wave.3.fill" title={tr('Loud siren when nothing can be sent', 'ఏమీ పంపలేనప్పుడు సైరన్', 'कुछ न भेज पाने पर सायरन')} value={st.siren} onChange={(v) => setSettings({ siren: v })} />
      </Card>
      <Note text={tr(IOS ? 'Every button has a VoiceOver label. SOS also works by holding the side accessory or from Apple Watch. Telugu and Hindi use Noto fonts so letters never break.' : 'Every button has a TalkBack label. SOS also works from the bar above the tabs. Telugu and Hindi use Noto fonts so letters never break.', IOS ? 'ప్రతి బటన్‌కు VoiceOver లేబుల్ ఉంది. తెలుగు, హిందీకి Noto ఫాంట్లు.' : 'ప్రతి బటన్‌కు TalkBack లేబుల్ ఉంది. తెలుగు, హిందీకి Noto ఫాంట్లు.', IOS ? 'हर बटन पर VoiceOver लेबल है। तेलुगु और हिंदी के लिए Noto फ़ॉन्ट।' : 'हर बटन पर TalkBack लेबल है। तेलुगु और हिंदी के लिए Noto फ़ॉन्ट।')} />
    </Page>
  );
}
