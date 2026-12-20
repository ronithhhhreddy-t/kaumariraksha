// Live reflection scan (Android): the camera view analyses frames on the phone (GlintCameraView.kt), blinks the torch,
// and circles small sharp reflections that appear only while the torch is on. Red = possible lens reflection, look
// closely; purple = not decided yet. Colour is a warning to look, never proof. Nothing leaves the phone.
// "What was it?" lets her (or a tester) label each scan, so false positives / negatives can be counted honestly.
import { useState } from 'react';
import { Platform, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { requireNativeViewManager } from 'expo-modules-core';
import { Card, T, Row, Button } from './index';
import { Pill, Note } from '../nav/kit';
import { useT, useTheme } from '../theme';
import { useStore, update } from '../state/store';

type FrameEvent = { reflections: number; uncertain: number; lights: number; best: number; meanLuma: number; brightFraction: number; lighting: 'ok' | 'too-bright' | 'too-dark'; torchOn: boolean };
type StateEvent = { state: 'running' | 'stopped' | 'error' | 'no-permission'; torch: boolean; error?: string; torchError?: string };
type Props = { active: boolean; blink: boolean; style: object; onGlintFrame: (e: { nativeEvent: FrameEvent }) => void; onGlintState: (e: { nativeEvent: StateEvent }) => void };
const GlintCamera = Platform.OS === 'android' ? (() => { try { return requireNativeViewManager<Props>('MotherGlintCamera'); } catch { return null; } })() : null;

export const GLINT_OBJECTS = ['camera lens', 'glass', 'metal', 'mirror', 'LED', 'screw', 'shiny plastic', 'wood', 'fabric', 'nothing / empty', 'other'] as const;
export type GlintLabel = (typeof GLINT_OBJECTS)[number];

export function GlintScan() {
  const { tr } = useT();
  const { c } = useTheme();
  const [on, setOn] = useState(false);
  const [perm, setPerm] = useState<boolean | null>(null);
  const [st, setSt] = useState<StateEvent | null>(null);
  const [fr, setFr] = useState<FrameEvent | null>(null);
  const [peak, setPeak] = useState(0);
  const [labelling, setLabelling] = useState(false);
  const log = useStore((s) => s.glintLog ?? []);
  if (!GlintCamera) return null;

  const start = async () => {
    const r = await ImagePicker.requestCameraPermissionsAsync().catch(() => ({ granted: false }));
    setPerm(r.granted);
    if (!r.granted) return;
    setPeak(0); setFr(null); setOn(true);
  };
  const stop = () => { setOn(false); setLabelling(true); };
  const save = (what: GlintLabel) => {
    update((s) => ({ glintLog: [...(s.glintLog ?? []), { at: Date.now(), object: what, flagged: peak >= 0.6, best: Math.round(peak * 100) / 100 }].slice(-200) }));
    setLabelling(false);
  };
  const red = (fr?.reflections ?? 0) > 0 && (fr?.best ?? 0) >= 0.6;
  const verdict = !fr ? tr('Starting the camera…', 'కెమెరా మొదలవుతోంది…', 'कैमरा शुरू हो रहा…')
    : fr.lighting === 'too-bright' ? tr('Too bright: switch off the room lights so reflections stand out.', 'చాలా వెలుతురు: గది లైట్లు ఆపండి.', 'बहुत रोशनी: कमरे की लाइट बंद करें।')
    : red ? tr('Possible lens reflection (red circle). Go closer and look at that spot with your eyes.', 'లెన్స్ మెరుపు కావచ్చు (ఎరుపు వృత్తం). దగ్గరగా వెళ్లి కంటితో చూడండి.', 'लेंस की चमक हो सकती है (लाल घेरा)। पास जाकर आँखों से देखें।')
    : fr.reflections + fr.uncertain > 0 ? tr('Something reflects (purple). Hold still a few seconds while the torch blinks.', 'ఏదో మెరుస్తోంది (ఊదా). టార్చ్ మెరుస్తుండగా కొన్ని సెకన్లు కదలకండి.', 'कुछ चमक रहा है (बैंगनी)। टॉर्च झपकते समय कुछ सेकंड रुकें।')
    : tr('No suspicious reflection in view. Move slowly to the next spot.', 'ఈ దృశ్యంలో అనుమానాస్పద మెరుపు లేదు. నెమ్మదిగా తదుపరి చోటికి.', 'इस दृश्य में संदिग्ध चमक नहीं। धीरे अगली जगह पर जाएँ।');

  return (
    <Card>
      <Row><T w="bold" style={{ flex: 1 }}>{tr('Live reflection scan', 'లైవ్ మెరుపు స్కాన్', 'लाइव चमक स्कैन')}</T>{on && st?.state === 'running' ? <Pill tone={red ? 'bad' : 'ok'} text={fr?.torchOn ? tr('Torch ON', 'టార్చ్ ఆన్', 'टॉर्च चालू') : tr('Torch off', 'టార్చ్ ఆఫ్', 'टॉर्च बंद')} /> : null}</Row>
      <T v="small" muted>{tr('The camera looks for tiny bright dots that light up only when the torch is on, the way a lens reflects. Lights that glow by themselves are ignored.', 'టార్చ్ వేసినప్పుడు మాత్రమే మెరిసే చిన్న చుక్కలను కెమెరా వెతుకుతుంది (లెన్స్‌లా). సొంతంగా వెలిగే లైట్లను పట్టించుకోదు.', 'कैमरा उन छोटे चमकीले बिंदुओं को खोजता है जो सिर्फ़ टॉर्च जलने पर चमकते हैं (लेंस की तरह)। खुद जलने वाली लाइटें छोड़ दी जाती हैं।')}</T>
      {on ? (
        <View style={{ height: 420, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
          <GlintCamera active={on} blink style={{ flex: 1 }}
            onGlintState={(e) => setSt(e.nativeEvent)}
            onGlintFrame={(e) => { setFr(e.nativeEvent); setPeak((p) => Math.max(p, e.nativeEvent.best)); }} />
        </View>
      ) : null}
      {on ? <T v="small" w="semi" color={red ? c.accent : c.ink} accessibilityLiveRegion="polite">{verdict}</T> : null}
      {on && fr ? <T v="caption" muted>{tr(`Reflections ${fr.reflections} · undecided ${fr.uncertain} · lights ignored ${fr.lights} · strongest ${Math.round(fr.best * 100)} %`, `మెరుపులు ${fr.reflections} · తేలనివి ${fr.uncertain} · లైట్లు ${fr.lights}`, `चमक ${fr.reflections} · अनिश्चित ${fr.uncertain} · लाइटें ${fr.lights}`)}</T> : null}
      {st?.state === 'error' ? <T v="caption" color={c.warning}>{tr('Camera unavailable: ', 'కెమెరా అందుబాటులో లేదు: ', 'कैमरा उपलब्ध नहीं: ')}{st.error}</T> : null}
      {st?.torchError ? <T v="caption" color={c.warning}>{tr('No torch on this camera: the scan cannot tell reflections from lights.', 'ఈ కెమెరాకు టార్చ్ లేదు.', 'इस कैमरे में टॉर्च नहीं है।')}</T> : null}
      {perm === false ? <T v="caption" color={c.warning}>{tr('Camera permission is off. Allow it in Settings to scan.', 'కెమెరా అనుమతి లేదు. సెట్టింగ్స్‌లో అనుమతించండి.', 'कैमरा अनुमति बंद है। सेटिंग्स में दें।')}</T> : null}
      <Button small kind={on ? 'soft' : 'primary'} icon={on ? 'stop.fill' : 'camera.fill'} title={on ? tr('Stop scan', 'స్కాన్ ఆపు', 'स्कैन रोकें') : tr('Start camera scan', 'కెమెరా స్కాన్ మొదలు', 'कैमरा स्कैन शुरू')} onPress={on ? stop : start} />
      {labelling ? (
        <View style={{ gap: 6 }}>
          <T v="small" w="semi">{tr(`What did you point it at? (strongest ${Math.round(peak * 100)} %) — this helps measure how often the scan is right.`, 'దేని వైపు చూపారు? — స్కాన్ ఎంత సరైనదో కొలవడానికి.', 'किस चीज़ पर किया? — स्कैन कितना सही है यह मापने के लिए।')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {GLINT_OBJECTS.map((o) => <Button key={o} small kind="ghost" title={o} onPress={() => save(o)} />)}
          </View>
          <Button small kind="ghost" title={tr('Skip', 'వదిలేయి', 'छोड़ें')} onPress={() => setLabelling(false)} />
        </View>
      ) : null}
      {log.length ? <T v="caption" muted>{glintSummary(log)}</T> : null}
      <Note text={tr('Red or purple is a reason to look closer, not proof of a camera. Glass, metal, screws and water also reflect; many hidden cameras show no reflection at all.', 'ఎరుపు/ఊదా అంటే దగ్గరగా చూడండి అని మాత్రమే, కెమెరా ఉన్నట్లు రుజువు కాదు. గాజు, లోహం, స్క్రూలు కూడా మెరుస్తాయి; చాలా కెమెరాలు మెరవవు.', 'लाल/बैंगनी का मतलब ध्यान से देखें, कैमरे का सबूत नहीं। काँच, धातु, स्क्रू भी चमकते हैं; कई कैमरे बिल्कुल नहीं चमकते।')} />
    </Card>
  );
}

/** Her own tally: how often a red flag came up per object type (a small, honest field record — not an accuracy claim). */
export function glintSummary(log: { object: string; flagged: boolean }[]): string {
  const by = new Map<string, [number, number]>();
  for (const x of log) { const v = by.get(x.object) ?? [0, 0]; v[0] += x.flagged ? 1 : 0; v[1]++; by.set(x.object, v); }
  return `Your scans: ${[...by].map(([k, [f, n]]) => `${k} ${f}/${n} flagged`).join(' · ')}`;
}
