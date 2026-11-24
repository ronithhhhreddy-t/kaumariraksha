// Disguise launcher — invented brands only (no real-brand look: Play/App Store impersonation rules).
// Every decoy WORKS for anyone who opens it. Hidden PIN entry per decoy:
//   Calc+        type the PIN, then "="            Notely / Ruchi / Raaga   type the PIN in search, press search
//   SkyCast      long-press the temperature 3 s, then the keypad           PayLite  its own payment-PIN screen
// Normal PIN → real MOTHER:001. SOS PIN → the decoy behaves EXACTLY as after a correct PIN (calculator shows the
// result, wallet opens, search shows results) while a silent SOS starts: no sound, no vibration, no banner.
// Wrong PIN → the decoy's normal behaviour.
import { useMemo, useState } from 'react';
import { View, Pressable, TextInput, ScrollView, FlatList } from 'react-native';
import { useRouter } from 'expo-router';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { T, Icon, Card, Row } from '../src/ui';
import { PinPad } from '../src/ui/pinpad';
import { useStore, update, uid } from '../src/state/store';
import { setUnlocked } from '../src/state/session';
import { verifyPin } from '../src/state/pin-core';
import { trigger } from '../src/sos/engine';

/** Shared PIN logic for every decoy. Returns true when the decoy should behave as "correct PIN". */
function usePinGate() {
  const router = useRouter();
  return async (candidate: string): Promise<'opened' | 'decoy-ok' | 'wrong'> => {
    if (!/^\d{4,6}$/.test(candidate)) return 'wrong';
    const r = await verifyPin(candidate);
    if (r === 'real') { setUnlocked(true); router.replace('/(tabs)/shield'); return 'opened'; }
    if (r === 'duress') { trigger('duress-pin', { silent: true, origin: 'user' }); return 'decoy-ok'; }
    return 'wrong';
  };
}

export default function Disguise() {
  const d = useStore((s) => s.settings.disguise);
  if (d === 'calc') return <CalcPlus />;
  if (d === 'notely') return <Notely />;
  if (d === 'skycast') return <SkyCast />;
  if (d === 'ruchi') return <Ruchi />;
  if (d === 'raaga') return <Raaga />;
  if (d === 'paylite') return <PayLite />;
  return <CalcPlus />;
}

/* ───────── Calc+ ───────── */
/** Safe arithmetic: numbers, + − × ÷ %, parentheses. No eval. */
export function evalArithmetic(src: string): number | null {
  const toks = src.replace(/\s+/g, '').match(/\d*\.?\d+|[-+*/%()]/g);
  if (!toks || toks.join('') !== src.replace(/\s+/g, '')) return null;
  let i = 0;
  const peek = () => toks[i];
  const num = (): number | null => {
    const t = toks[i++];
    if (t === '(') { const v = expr(); if (toks[i++] !== ')') return null; return v; }
    if (t === '-') { const v = num(); return v == null ? null : -v; }
    const v = Number(t);
    return Number.isFinite(v) ? v : null;
  };
  const term = (): number | null => {
    let v = num();
    while (v != null && (peek() === '*' || peek() === '/' || peek() === '%')) { const op = toks[i++]; const r = num(); if (r == null) return null; v = op === '*' ? v * r : op === '/' ? v / r : v % r; }
    return v;
  };
  const expr = (): number | null => {
    let v = term();
    while (v != null && (peek() === '+' || peek() === '-')) { const op = toks[i++]; const r = term(); if (r == null) return null; v = op === '+' ? v + r : v - r; }
    return v;
  };
  const v = expr();
  return v != null && i === toks.length && Number.isFinite(v) ? v : null;
}
function CalcPlus() {
  const gate = usePinGate();
  const [expr, setExpr] = useState('');
  const [out, setOut] = useState('0');
  const calc = (e: string) => { const v = evalArithmetic(e); return v == null ? 'Error' : String(+v.toFixed(8)); };
  const press = async (k: string) => {
    if (k === 'C') { setExpr(''); setOut('0'); return; }
    if (k === '⌫') { setExpr((x) => x.slice(0, -1)); return; }
    if (k === '=') {
      const r = /^\d{4,6}$/.test(expr) ? await gate(expr) : 'wrong';
      if (r === 'opened') return;
      setOut(calc(expr || '0')); setExpr('');
      return;
    }
    setExpr((x) => x + (k === '×' ? '*' : k === '÷' ? '/' : k === '−' ? '-' : k));
  };
  const keys = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '00', '.', '='];
  return (
    <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'flex-end', padding: 16, paddingBottom: 40 }}>
      <T v="caption" color="#666">Calc+</T>
      <T style={{ fontSize: 34, textAlign: 'right' }} color="#888">{expr.replace(/\*/g, '×').replace(/\//g, '÷') || ' '}</T>
      <T style={{ fontSize: 72, textAlign: 'right' }} color="#fff" numberOfLines={1} adjustsFontSizeToFit>{out}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
        {keys.map((k) => (
          <Pressable key={k} onPress={() => press(k)} accessibilityLabel={k} style={({ pressed }) => ({ width: '22%', aspectRatio: 1, borderRadius: 100, backgroundColor: ['÷', '×', '−', '+', '='].includes(k) ? '#ff9f0a' : ['C', '⌫', '%'].includes(k) ? '#a5a5a5' : '#333', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <T style={{ fontSize: 30 }} color={['C', '⌫', '%'].includes(k) ? '#000' : '#fff'}>{k}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/* ───────── Notely (notes app; PIN as a search) ───────── */
function Notely() {
  const gate = usePinGate();
  const [notes, setNotes] = useState([{ id: '1', title: 'Groceries', body: 'Rice, dal, curd, tomatoes' }, { id: '2', title: 'Tailor', body: 'Collect blouse on Friday' }]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState('');
  const search = async () => { const r = await gate(q.trim()); if (r !== 'opened') setFilter(q.trim()); };
  const shown = notes.filter((n) => !filter || (n.title + n.body).toLowerCase().includes(filter.toLowerCase()));
  return (
    <View style={{ flex: 1, backgroundColor: '#fffbea', paddingTop: 70, paddingHorizontal: 16, gap: 12 }}>
      <T v="title" color="#3a2a00">Notely</T>
      <Row><TextInput value={q} onChangeText={setQ} onSubmitEditing={search} placeholder="Search notes" returnKeyType="search" style={{ flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16 }} /><Pressable onPress={search} accessibilityLabel="Search"><Icon name="magnifyingglass" color="#3a2a00" /></Pressable></Row>
      {filter && !shown.length ? <T color="#8a7a50">No results</T> : null}
      <FlatList data={shown} keyExtractor={(n) => n.id} renderItem={({ item }) => <Card style={{ backgroundColor: '#fff', marginBottom: 8 }}><T w="bold" color="#3a2a00">{item.title}</T><T v="small" color="#6a5a30">{item.body}</T></Card>} />
      <Row style={{ marginBottom: 40 }}><TextInput value={draft} onChangeText={setDraft} placeholder="New note" style={{ flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16 }} /><Pressable onPress={() => { if (draft.trim()) { setNotes([{ id: uid(), title: draft.trim(), body: '' }, ...notes]); setDraft(''); } }} accessibilityLabel="Add note"><Icon name="plus.circle.fill" size={30} color="#c99a00" /></Pressable></Row>
    </View>
  );
}

/* ───────── SkyCast (weather; long-press temperature) ───────── */
function SkyCast() {
  const gate = usePinGate();
  const [pad, setPad] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const days = [['Today', 29, 'cloud.sun.fill'], ['Tue', 30, 'sun.max.fill'], ['Wed', 28, 'cloud.rain.fill'], ['Thu', 27, 'cloud.bolt.rain.fill'], ['Fri', 29, 'cloud.sun.fill']] as const;
  return (
    <View style={{ flex: 1, backgroundColor: '#1a6ff2', paddingTop: 80, paddingHorizontal: 20 }}>
      {pad ? (
        <PinPad dark title="Enter city code" message={msg} onSubmit={async (p) => { const r = await gate(p); if (r === 'wrong') setMsg('City not found'); else setPad(false); }} submitLabel="Go" />
      ) : (
        <ScrollView contentContainerStyle={{ gap: 14 }}>
          <T v="h2" color="#fff">Visakhapatnam</T>
          <Pressable onLongPress={() => setPad(true)} delayLongPress={3000} accessibilityLabel="Temperature 29 degrees"><T style={{ fontSize: 96, lineHeight: 100 }} color="#fff">29°</T></Pressable>
          <T color="#dbe9ff">Partly cloudy · H 31° L 25° · Humidity 72%</T>
          <Card style={{ backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'transparent' }}>
            {days.map(([d, tmp, ic]) => <Row key={d}><T color="#fff" style={{ width: 60 }}>{d}</T><Icon name={ic} color="#fff" /><View style={{ flex: 1 }} /><T color="#fff">{tmp}°</T></Row>)}
          </Card>
          <T v="caption" color="#cfe0ff">Last updated forecast (offline). SkyCast</T>
        </ScrollView>
      )}
    </View>
  );
}

/* ───────── Ruchi Recipes ───────── */
const RECIPES = [
  ['Pesarattu', 'పెసరట్టు', 'Green gram dosa with ginger chutney'], ['Gongura pachadi', 'గోంగూర పచ్చడి', 'Sorrel leaf chutney'], ['Pulihora', 'పులిహోర', 'Tamarind rice'],
  ['Ragi sangati', 'రాగి సంకటి', 'Finger millet balls'], ['Dal khichdi', 'दाल खिचड़ी', 'Rice and moong dal'], ['Palak paneer', 'पालक पनीर', 'Spinach with cottage cheese'], ['Upma', 'ఉప్మా', 'Semolina breakfast'],
];
function Ruchi() {
  const gate = usePinGate();
  const [q, setQ] = useState('');
  const [f, setF] = useState('');
  const shown = RECIPES.filter((r) => !f || r.join(' ').toLowerCase().includes(f.toLowerCase()));
  return (
    <View style={{ flex: 1, backgroundColor: '#fff4ec', paddingTop: 70, paddingHorizontal: 16, gap: 10 }}>
      <T v="title" color="#b3341f">Ruchi Recipes</T>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={async () => { const r = await gate(q.trim()); if (r !== 'opened') setF(q.trim()); }} returnKeyType="search" placeholder="Search recipes" style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16 }} />
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
        {shown.length ? shown.map(([en, local, d]) => <Card key={en} style={{ backgroundColor: '#fff' }}><T w="bold">{en} · {local}</T><T v="small" muted>{d}</T></Card>) : <T muted>No recipes found</T>}
      </ScrollView>
    </View>
  );
}

/* ───────── Raaga Player (bundled tracks synthesised for this app — royalty-free) ───────── */
const TRACKS = [{ title: 'Yaman at dusk', artist: 'Raaga Studio', src: require('../assets/music/yaman.m4a') }, { title: 'Bhupali morning', artist: 'Raaga Studio', src: require('../assets/music/bhupali.m4a') }];
let player: AudioPlayer | null = null;
function Raaga() {
  const gate = usePinGate();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [q, setQ] = useState('');
  const toggle = () => {
    if (!player) player = createAudioPlayer(TRACKS[i].src);
    if (playing) player.pause(); else player.play();
    setPlaying(!playing);
  };
  const next = () => { player?.remove(); player = createAudioPlayer(TRACKS[(i + 1) % TRACKS.length].src); setI((i + 1) % TRACKS.length); if (playing) player.play(); };
  return (
    <View style={{ flex: 1, backgroundColor: '#1b0833', paddingTop: 70, paddingHorizontal: 20, gap: 16 }}>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={async () => { await gate(q.trim()); setQ(''); }} returnKeyType="search" placeholder="Search songs" placeholderTextColor="#8f7ab0" style={{ backgroundColor: '#2c1452', color: '#fff', borderRadius: 12, padding: 12, fontSize: 16 }} />
      <View style={{ aspectRatio: 1, borderRadius: 24, backgroundColor: '#6a1fd0', alignItems: 'center', justifyContent: 'center' }}><Icon name="music.note" size={90} color="#fff" /></View>
      <T v="title" color="#fff">{TRACKS[i].title}</T>
      <T color="#b9a5dc">{TRACKS[i].artist}</T>
      <Row gap={40} style={{ justifyContent: 'center' }}>
        <Pressable onPress={next} accessibilityLabel="Previous"><Icon name="backward.fill" size={34} color="#fff" /></Pressable>
        <Pressable onPress={toggle} accessibilityLabel={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause.circle.fill' : 'play.circle.fill'} size={64} color="#fff" /></Pressable>
        <Pressable onPress={next} accessibilityLabel="Next"><Icon name="forward.fill" size={34} color="#fff" /></Pressable>
      </Row>
    </View>
  );
}

/* ───────── PayLite Wallet (invented generic wallet; balance clearly marked demo) ───────── */
function PayLite() {
  const gate = usePinGate();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const passbook = useMemo(() => [['Kirana store', -240], ['Milk', -60], ['Received from Lakshmi', 500], ['Mobile recharge', -199], ['Auto fare', -80]] as const, []);
  if (!open) {
    return (
      <View style={{ flex: 1, backgroundColor: '#053d33', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <T v="title" color="#fff">PayLite</T>
        <PinPad dark title="Enter wallet PIN" message={msg} onSubmit={async (p) => { const r = await gate(p); if (r === 'decoy-ok') setOpen(true); else if (r === 'wrong') setMsg('Incorrect PIN'); }} />
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#f2fbf8' }} contentContainerStyle={{ padding: 20, paddingTop: 70, gap: 12 }}>
      <T v="h2" color="#053d33">PayLite Wallet</T>
      <Card style={{ backgroundColor: '#0d8a6a', borderColor: 'transparent' }}><T color="#d9fff3">Balance (demo)</T><T v="hero" color="#fff">₹1,250.00</T></Card>
      <T w="bold">Passbook</T>
      {passbook.map(([n, a]) => <Row key={n}><T style={{ flex: 1 }}>{n}</T><T color={a < 0 ? '#c0392b' : '#0d8a6a'}>{a < 0 ? '−' : '+'}₹{Math.abs(a)}</T></Row>)}
    </ScrollView>
  );
}

export const _testables = { update };
