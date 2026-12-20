// Protect → SOS → "Bluetooth SOS relay": off by default. Shows honestly what the relay can and cannot do and
// whether this phone's relay key is known to the server (without it, her own relayed SOS would be refused).
import { useEffect, useState } from 'react';
import { Card } from './index';
import { Toggle, Note } from '../nav/kit';
import { setSettings, useStore } from '../state/store';
import { relayAvailable, relayBluetooth, relayKeyRegistered, relayRunning, startRelay, stopRelay } from '../sos/relay';
import { useT } from '../theme';

export function RelaySwitch() {
  const { tr } = useT();
  const on = useStore((s) => s.settings.relay);
  const [why, setWhy] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 3000); return () => clearInterval(t); }, []);

  const change = async (v: boolean) => {
    setWhy('');
    if (!v) { setSettings({ relay: false }); await stopRelay(); return; }
    const r = await startRelay();
    setSettings({ relay: r.ok });
    if (!r.ok) setWhy(r.reason ?? '');
  };
  const running = on && relayRunning();
  const sub = !relayAvailable() ? tr('Needs the full app build', 'పూర్తి యాప్ బిల్డ్ కావాలి', 'पूरा ऐप बिल्ड चाहिए')
    : why ? ({
        'Bluetooth permission was not given': tr('Bluetooth permission was not given', 'బ్లూటూత్ అనుమతి ఇవ్వలేదు', 'ब्लूटूथ की अनुमति नहीं दी'),
        'This device has no Bluetooth for the relay': tr('This device has no Bluetooth for the relay', 'ఈ పరికరంలో రిలేకు బ్లూటూత్ లేదు', 'इस डिवाइस में रिले के लिए ब्लूटूथ नहीं'),
      } as Record<string, string>)[why] ?? why
    : running ? (relayKeyRegistered() ? tr('On · key registered with the server', 'ఆన్ · కీ సర్వర్‌లో నమోదైంది', 'चालू · कुंजी सर्वर पर दर्ज')
                                     : tr('On · connect to the internet once so the server knows this phone', 'ఆన్ · సర్వర్ ఈ ఫోన్‌ను గుర్తించేందుకు ఒకసారి ఇంటర్నెట్‌కు కనెక్ట్ అవ్వండి', 'चालू · सर्वर इस फ़ोन को पहचाने, इसके लिए एक बार इंटरनेट से जुड़ें'))
    : on ? ({
        unsupported: tr('Not working · this device has no Bluetooth for the relay', 'పనిచేయడం లేదు · ఈ పరికరంలో రిలేకు బ్లూటూత్ లేదు', 'काम नहीं कर रहा · इस डिवाइस में रिले के लिए ब्लूटूथ नहीं'),
        off: tr('Not working · turn Bluetooth on', 'పనిచేయడం లేదు · బ్లూటూత్ ఆన్ చేయండి', 'काम नहीं कर रहा · ब्लूटूथ चालू करें'),
        denied: tr('Not working · Bluetooth permission was not given', 'పనిచేయడం లేదు · బ్లూటూత్ అనుమతి ఇవ్వలేదు', 'काम नहीं कर रहा · ब्लूटूथ की अनुमति नहीं दी'),
      } as Record<string, string>)[relayBluetooth()] ?? tr('Waiting for Bluetooth…', 'బ్లూటూత్ కోసం వేచి ఉంది…', 'ब्लूटूथ का इंतज़ार…')
    : tr('Off', 'ఆఫ్', 'बंद');
  return (
    <>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <Toggle icon="dot.radiowaves.left.and.right" title={tr('Bluetooth SOS relay', 'బ్లూటూత్ SOS రిలే', 'ब्लूटूथ SOS रिले')} sub={sub} value={on} onChange={(v) => void change(v)} disabled={!relayAvailable()} />
      </Card>
      {on ? <Note icon="info.circle" text={tr(
        'With no signal, your SOS is sealed and passed to nearby phones that have MOTHER:001 with the relay on, until one reaches the internet. They cannot read it. It is not an emergency network and does not reach 112 by itself.',
        'సిగ్నల్ లేనప్పుడు, మీ SOS సీల్ చేయబడి, రిలే ఆన్‌లో ఉన్న దగ్గరి MOTHER:001 ఫోన్‌లకు పంపబడుతుంది, ఒకటి ఇంటర్నెట్‌ను చేరే వరకు. వారు దాన్ని చదవలేరు. ఇది అత్యవసర నెట్‌వర్క్ కాదు, 112కు స్వయంగా చేరదు.',
        'सिग्नल न होने पर आपका SOS सील होकर पास के उन फ़ोन तक जाता है जिनमें MOTHER:001 और रिले चालू है, जब तक कोई इंटरनेट तक न पहुँचे। वे इसे पढ़ नहीं सकते। यह आपात नेटवर्क नहीं है और अपने आप 112 तक नहीं पहुँचता।')} /> : null}
    </>
  );
}
