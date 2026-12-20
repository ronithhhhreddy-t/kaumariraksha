// What works in Telugu / Hindi / English with no internet on THIS phone, read from the phone (never assumed):
//   hearing  — Telugu: the model bundled in the app (Vosk); Hindi/English: the phone's on-device recogniser packs
//   speaking — an installed voice that needs no internet; if only network voices exist, one tap opens Google's
//              "install voice data" screen (the phone downloads it once; the app never downloads it again).
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Card, T, Row, Button } from './index';
import { Line, Pill, Divider, Note } from '../nav/kit';
import { useT } from '../theme';
import { speechPacks, voiceSosNative, guardNative, type TeluguOfflineStatus } from '../../modules/mother-native';
import { offlineVoice, type Lang } from '../voice/say';

type Packs = Awaited<ReturnType<NonNullable<typeof speechPacks>['support']>>;
const LANGS: [Lang, string, string][] = [['te', 'te-IN', 'తెలుగు'], ['hi', 'hi-IN', 'हिन्दी'], ['en', 'en-IN', 'English']];

export function LanguageOfflineCard() {
  const { tr } = useT();
  const [te, setTe] = useState<TeluguOfflineStatus | null>(null);
  const [packs, setPacks] = useState<Packs | null>(null);
  const [voice, setVoice] = useState<Record<string, 'ready' | 'missing' | 'unknown'>>({});
  const read = useCallback(() => {
    setTe(voiceSosNative?.teluguOffline() ?? null);
    speechPacks?.support().then(setPacks).catch(() => {});
    void Promise.all(LANGS.map(async ([l]) => [l, await offlineVoice(l)] as const)).then((r) => setVoice(Object.fromEntries(r)));
  }, []);
  useEffect(() => { read(); const sub = AppState.addEventListener('change', (s) => { if (s === 'active') read(); }); return () => sub.remove(); }, [read]);
  if (Platform.OS !== 'android') return null;

  const hear = (l: Lang, loc: string): { ok: boolean; text: string } => {
    if (l === 'te' && te?.bundled) return { ok: true, text: te.ready ? tr('Built into the app ✓', 'యాప్‌లోనే ఉంది ✓', 'ऐप में ही ✓') : tr('Built in · preparing on first use', 'యాప్‌లో ఉంది · మొదటిసారి సిద్ధం', 'ऐप में · पहली बार तैयार') };
    const st = packs?.languages?.[loc];
    return st === 'installed' ? { ok: true, text: tr('Phone pack installed ✓', 'ఫోన్ ప్యాక్ ఉంది ✓', 'फ़ोन पैक है ✓') }
      : st === 'available' ? { ok: false, text: tr('Pack not downloaded', 'ప్యాక్ డౌన్‌లోడ్ కాలేదు', 'पैक डाउनलोड नहीं') }
      : st === 'downloading' ? { ok: false, text: tr('Downloading…', 'డౌన్‌లోడ్ అవుతోంది…', 'डाउनलोड हो रहा…') }
      : { ok: false, text: tr('Needs internet on this phone', 'ఈ ఫోన్‌లో ఇంటర్నెట్ అవసరం', 'इस फ़ोन पर इंटरनेट चाहिए') };
  };
  return (
    <Card>
      <Row><T w="bold" style={{ flex: 1 }}>{tr('Languages without internet', 'ఇంటర్నెట్ లేకుండా భాషలు', 'बिना इंटरनेट भाषाएँ')}</T></Row>
      {LANGS.map(([l, loc, name], i) => {
        const h = hear(l, loc);
        const v = voice[l];
        return (
          <View key={l}>
            {i ? <Divider /> : null}
            <Line icon="mic.fill" title={`${name} · ${tr('hearing', 'వినడం', 'सुनना')}`} sub={h.text} right={<Pill tone={h.ok ? 'ok' : 'warn'} text={h.ok ? '✓' : '!'} />}
              onPress={!h.ok && packs?.languages?.[loc] === 'available' ? () => { speechPacks?.download(loc); setTimeout(read, 1500); } : undefined} />
            <Line icon="speaker.wave.2.fill" title={`${name} · ${tr('speaking', 'మాట్లాడటం', 'बोलना')}`}
              sub={v === 'ready' ? tr('Offline voice installed ✓', 'ఆఫ్‌లైన్ గొంతు ఉంది ✓', 'ऑफ़लाइन आवाज़ है ✓') : v === 'missing' ? tr('Only an online voice — tap to install the offline one', 'ఆన్‌లైన్ గొంతు మాత్రమే — ఆఫ్‌లైన్ గొంతు కోసం నొక్కండి', 'सिर्फ़ ऑनलाइन आवाज़ — ऑफ़लाइन के लिए दबाएँ') : '…'}
              right={<Pill tone={v === 'ready' ? 'ok' : v === 'missing' ? 'warn' : 'muted'} text={v === 'ready' ? '✓' : v === 'missing' ? '!' : '…'} />}
              onPress={v === 'missing' ? () => guardNative?.openSetting('tts-install') : undefined} />
          </View>
        );
      })}
      <Note text={tr('Offline Telugu hearing uses a small built-in model: it is tuned for help words and short sentences. Long free speech is understood better online.', 'ఆఫ్‌లైన్ తెలుగు చిన్న మోడల్: సహాయ పదాలు, చిన్న వాక్యాలకు బాగా పనిచేస్తుంది. పెద్ద మాటలు ఆన్‌లైన్‌లో బాగా అర్థమవుతాయి.', 'ऑफ़लाइन तेलुगु छोटा मॉडल है: मदद के शब्दों और छोटे वाक्यों के लिए। लंबी बात ऑनलाइन बेहतर समझी जाती है।')} />
      <Button small kind="soft" title={tr('Check again', 'మళ్ళీ చూడు', 'फिर जाँचें')} onPress={read} />
    </Card>
  );
}
