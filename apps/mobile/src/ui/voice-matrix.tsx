// Offline Downloads → "Voice in your language": what works WITHOUT internet on this phone, per language.
// A language says "works offline" only when listening AND speaking both work offline (core voicePacks.languageMatrix).
// Voice packs are not offered yet: no Telugu/Hindi pack has passed licence review and an on-phone test.
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { sakhi, voicePacks as V } from '@mother/core';
import { Card, T, Row } from './index';
import { Pill, Divider } from '../nav/kit';
import { dictation } from '../../modules/mother-native';
import { voicesFor } from '../sakhi/voice';
import { installedPacks, RUNTIME } from '../platform/voice-packs';
import { useT } from '../theme';

export function VoiceMatrix() {
  const { tr } = useT();
  const [rows, setRows] = useState<V.MatrixRow[] | null>(null);
  useEffect(() => {
    (async () => {
      const os = {} as Record<V.VoiceLang, V.OsVoice>;
      for (const l of ['en', 'te', 'hi'] as const) {
        const loc = sakhi.speechLocale(l);
        os[l] = { asrOnDevice: dictation.available && dictation.onDevice(loc), asrServer: dictation.available, ttsVoice: (await voicesFor(l)).some((v) => !/network/i.test(v.identifier)) }; // Android lists online-only "-network" voices too
      }
      setRows(V.languageMatrix(await installedPacks(), os, RUNTIME));
    })().catch(() => setRows([]));
  }, []);
  const name = { en: 'English', te: 'తెలుగు', hi: 'हिन्दी' };
  const label: Record<V.MatrixRow['label'] | 'speak_no_input', [string, 'ok' | 'warn' | 'muted']> = {
    offline_voice: [tr('Works offline', 'ఆఫ్‌లైన్‌లో పనిచేస్తుంది', 'ऑफ़लाइन चलता है'), 'ok'],
    offline_listen_only: [tr('Listens offline · no voice to speak', 'ఆఫ్‌లైన్‌లో వింటుంది · మాట్లాడే గొంతు లేదు', 'ऑफ़लाइन सुनता है · बोलने की आवाज़ नहीं'), 'warn'],
    offline_speak_only: [tr('Speaks offline · listening needs internet', 'ఆఫ్‌లైన్‌లో మాట్లాడుతుంది · వినడానికి ఇంటర్నెట్ కావాలి', 'ऑफ़लाइन बोलता है · सुनने को इंटरनेट चाहिए'), 'warn'],
    speak_no_input: [tr('Speaks offline · no voice input on this phone', 'ఆఫ్‌లైన్‌లో మాట్లాడుతుంది · ఈ ఫోన్‌లో వాయిస్ ఇన్‌పుట్ లేదు', 'ऑफ़लाइन बोलता है · इस फ़ोन पर वॉइस इनपुट नहीं'), 'warn'],
    needs_internet: [tr('Needs internet', 'ఇంటర్నెట్ కావాలి', 'इंटरनेट चाहिए'), 'muted'],
    not_available: [tr('Typing only', 'టైప్ చేయడం మాత్రమే', 'सिर्फ़ टाइप'), 'muted'],
  };
  return (
    <Card>
      <T w="bold">{tr('Voice in your language', 'మీ భాషలో వాయిస్', 'आपकी भाषा में आवाज़')}</T>
      {(rows ?? []).map((r, i) => {
        const k = r.label === 'offline_speak_only' && r.asr === 'none' ? 'speak_no_input' : r.label;
        return (
          <View key={r.lang}>{i ? <Divider /> : null}
            <Row><T style={{ flex: 1 }}>{name[r.lang]}</T><Pill tone={label[k][1]} text={label[k][0]} /></Row>
          </View>
        );
      })}
      {Platform.OS === 'android' ? <T v="caption" muted>{tr('Android may need to download a voice the first time it speaks (Settings → Text-to-speech).', 'మొదటిసారి మాట్లాడేటప్పుడు Android వాయిస్‌ను డౌన్‌లోడ్ చేయాల్సి రావచ్చు (Settings → Text-to-speech).', 'पहली बार बोलने पर Android को आवाज़ डाउनलोड करनी पड़ सकती है (Settings → Text-to-speech)।')}</T> : null}
      <T v="caption" muted>{tr('Offline Telugu and Hindi voice packs are not available yet: none has passed our licence and phone tests. Typing and the SOS buttons always work offline.', 'ఆఫ్‌లైన్ తెలుగు, హిందీ వాయిస్ ప్యాక్‌లు ఇంకా అందుబాటులో లేవు: ఏదీ మా లైసెన్స్, ఫోన్ పరీక్షలు దాటలేదు. టైప్ చేయడం, SOS బటన్లు ఎప్పుడూ ఆఫ్‌లైన్‌లో పనిచేస్తాయి.', 'ऑफ़लाइन तेलुगु और हिंदी वॉइस पैक अभी उपलब्ध नहीं हैं: कोई भी हमारी लाइसेंस और फ़ोन जाँच पास नहीं कर पाया। टाइप करना और SOS बटन हमेशा ऑफ़लाइन चलते हैं।')}</T>
    </Card>
  );
}
