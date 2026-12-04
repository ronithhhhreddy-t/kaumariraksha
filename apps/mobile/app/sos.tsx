// Active SOS (redesign). Most important first: status + duration on a deep alarm gradient, three live facts
// (location · circle · next step), then the controls she may need at once (silent answer, end with PIN), then the
// emergency activity in plain words with an honest status for each step (done / opened / simulated / waiting /
// needs you / unavailable / failed), her circle, the nearest staffed help (marked as an offline estimate) and the
// timeline. No tool names or internal states are shown; diagnostics stay in the developer log.
// Controls sit ABOVE the growing lists, so nothing moves under her finger while the timeline updates.
import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nearest, bearing, compassPoint, formatDistance, data, intervalMs, ladderEta, sortContacts } from '@mother/core';
import { fonts } from '@mother/ui-tokens';
import { T, Icon, Bloom, Button, type SFSymbol } from '../src/ui';
import { Atmosphere, Glass, Sheet, Group, GroupRow, StatusChip, Timeline, PillButton, Eyebrow, Serif, type StatusTone } from '../src/ui/premium';
import { PinPad } from '../src/ui/pinpad';
import { useStore } from '../src/state/store';
import { dispatch, trigger, watchSteps } from '../src/sos/engine';
import { verifyPin, lockedSeconds } from '../src/state/pin-core';
import { useT, useTheme } from '../src/theme';

type Tr = (en: string, te: string, hi: string) => string;
type StepLike = { tool: string; args: Record<string, unknown>; needsTap?: boolean; reason: string };
type StateLike = { state: string; note: string; target?: string } | undefined;

/** Plain-language title for a plan step (never the tool name). */
function stepTitle(s: StepLike, tr: Tr): { title: string; icon: SFSymbol } {
  const who = String(s.args.name ?? s.args.label ?? '');
  switch (s.tool) {
    case 'share_location': return { title: tr('Sharing your live location', 'మీ లైవ్ లొకేషన్ పంచుకుంటోంది', 'आपकी लाइव लोकेशन शेयर हो रही है'), icon: 'location.fill' };
    case 'record_audio': return { title: tr('Recording audio evidence', 'ఆడియో సాక్ష్యం రికార్డు', 'ऑडियो सबूत रिकॉर्ड'), icon: 'waveform' };
    case 'notify_backend': return { title: tr('Alerting the MOTHER:001 server', 'MOTHER:001 సర్వర్‌కు సమాచారం', 'MOTHER:001 सर्वर को सूचना'), icon: 'server.rack' };
    case 'send_sms': return { title: tr(`SMS to ${who}`, `${who}కి SMS`, `${who} को SMS`), icon: 'message.fill' };
    case 'open_sms_composer': return { title: tr(`Message to ${who}`, `${who}కి సందేశం`, `${who} को संदेश`), icon: 'message.fill' };
    case 'open_whatsapp': return { title: tr(`WhatsApp to ${who}`, `${who}కి వాట్సాప్`, `${who} को व्हाट्सऐप`), icon: 'bubble.left.and.bubble.right.fill' };
    case 'call': return { title: tr(`Call ${who}`, `${who}కి కాల్`, `${who} को कॉल`), icon: 'phone.fill' };
    case 'relay_ble': return { title: tr('Bluetooth relay to nearby phones', 'దగ్గరి ఫోన్లకు బ్లూటూత్', 'पास के फ़ोन को ब्लूटूथ'), icon: 'dot.radiowaves.left.and.right' };
    case 'show_compass_to_help_point': return { title: tr('Compass to the nearest help', 'దగ్గరి సహాయానికి దిశ', 'नज़दीकी मदद की दिशा'), icon: 'location.north.fill' };
    case 'speak_prompt': return { title: tr('Voice announcement', 'వాయిస్ ప్రకటన', 'आवाज़ में घोषणा'), icon: 'speaker.wave.2.fill' };
    case 'notify_watch': return { title: tr('Apple Watch updated', 'ఆపిల్ వాచ్‌కు సమాచారం', 'ऐपल वॉच को सूचना'), icon: 'applewatch' };
    case 'siren': return { title: tr('Siren', 'సైరన్', 'सायरन'), icon: 'speaker.wave.3.fill' };
    default: return { title: s.reason, icon: 'circle' };
  }
}

/** Honest status for a step. "Opened" is not "sent"; a demo step is "Simulated", never "Done". */
function stepStatus(s: StepLike, st: StateLike, tr: Tr): { tone: StatusTone; text: string } {
  if (!st || st.state === 'pending') return { tone: 'waiting', text: tr('Waiting', 'వేచి ఉంది', 'इंतज़ार') };
  const opener = s.tool === 'open_sms_composer' || s.tool === 'open_whatsapp';
  switch (st.state) {
    case 'done': return opener ? { tone: 'needs', text: tr('Opened · tap Send', 'తెరిచింది · పంపు', 'खुला · भेजें दबाएँ') } : { tone: 'ok', text: tr('Done', 'అయింది', 'हो गया') };
    case 'simulated': return { tone: 'sim', text: tr('Simulated', 'అనుకరణ', 'सिम्युलेटेड') };
    case 'running': return { tone: 'progress', text: tr('In progress', 'జరుగుతోంది', 'जारी') };
    case 'queued': return { tone: 'waiting', text: tr('Waiting for signal', 'సిగ్నల్ కోసం', 'सिग्नल का इंतज़ार') };
    case 'manual': return { tone: 'needs', text: tr('Needs your tap', 'మీరు నొక్కాలి', 'आपको दबाना है') };
    case 'failed': return { tone: 'bad', text: tr('Failed', 'విఫలం', 'विफल') };
    case 'skipped': return /permission/i.test(st.note) ? { tone: 'needs', text: tr('Needs permission', 'అనుమతి కావాలి', 'अनुमति चाहिए') } : { tone: 'off', text: tr('Unavailable', 'అందుబాటులో లేదు', 'उपलब्ध नहीं') };
    default: return { tone: 'off', text: st.state };
  }
}

const mmss = (sec: number) => [Math.floor(sec / 60), sec % 60] as const;
const clock = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

export default function SosSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, tr, L } = useT();
  const { c } = useTheme();
  const inc = useStore((s) => s.incident);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  const [now, setNow] = useState(Date.now());
  const [cancelling, setCancelling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(iv); }, []);

  const help = useMemo(() => {
    const fix = inc?.trail.at(-1);
    if (!fix) return null;
    const { item, dist } = nearest(fix, data.HELP_POINTS as never[], (p: { staffed24x7?: boolean; type?: string }) => Boolean(p.staffed24x7) && p.type !== 'relief');
    const hp = item as unknown as { lat: number; lng: number; name: { en: string; te?: string; hi?: string }; verified?: boolean | string } | null;
    return hp ? { hp, dist, dir: compassPoint(bearing(fix, hp)), deg: bearing(fix, hp), demoFix: Boolean((fix as { demo?: boolean }).demo), age: Date.now() - ((fix as { at?: number }).at ?? Date.now()) } : null;
  }, [inc?.trail.length]);

  if (!inc || inc.phase !== 'active' || inc.displayCancelled) {
    const cancelled = inc?.phase === 'cancelled' || inc?.displayCancelled;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, gap: 16, padding: 28 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" size={36} color={c.success} weight="bold" /></View>
        <T v="title" center>{cancelled ? t('sosCancelled') : tr('No active SOS', 'SOS లేదు', 'कोई SOS नहीं')}</T>
        <PillButton title={t('done')} onPress={() => router.dismissAll()} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  const elapsed = Math.floor((now - inc.startedAt) / 1000);
  const [m, s] = mmss(elapsed);
  const contacts = sortContacts(inc.contacts);
  const eta = inc.ladder ? ladderEta(inc.ladder, inc.contacts, now, intervalMs(inc.env.fastDemo)) : null;
  const emergency = inc.kind === 'medical' ? '108' : '112';
  const alerted = inc.ladder ? Math.min(inc.ladder.index + 1, contacts.length) : 0;
  const locStep = inc.steps['location'];
  const sharing = locStep && (locStep.state === 'done' || locStep.state === 'running' || locStep.state === 'simulated');
  const submit = async (pin: string) => {
    const r = await verifyPin(pin);
    if (r === 'real' || r === 'nopin') { dispatch({ type: 'CANCEL', pin: 'real' }); router.back(); }
    else if (r === 'duress') { dispatch({ type: 'CANCEL', pin: 'duress' }); }
    else setMsg(r === 'locked' ? t('tooManyTries', { s: lockedSeconds() }) : t('wrongPin'));
  };
  // one line per step (its latest state): repeated updates such as each saved audio chunk would flood the list
  const timeline = watchSteps(inc.timeline).map(([, e]) => e).slice(-12).reverse().map((e) => ({ time: clock(e.t), text: e.text, tone: e.kind === 'plan' ? 'info' as const : e.kind }));

  const Fact = ({ label, value, sub }: { label: string; value: string; sub: string }) => (
    <Glass tint="dark" radius={20} style={{ flex: 1 }}>
      <View style={{ padding: 12, gap: 2 }}>
        <T v="caption" color="rgba(255,255,255,0.7)" numberOfLines={1}>{label}</T>
        <T w="bold" color="#fff" numberOfLines={1}>{value}</T>
        <T v="caption" color="rgba(255,255,255,0.7)" numberOfLines={2}>{sub}</T>
      </View>
    </Glass>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.surface }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} bounces={false}>
      <Atmosphere g="alarm" style={{ paddingTop: 26, paddingHorizontal: 22, paddingBottom: 56, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, height: 32, borderRadius: 16 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
            <T v="small" w="bold" color="#fff">{inc.kind === 'medical' ? t('medicalSos') : t('sosActive')}</T>
          </View>
          {inc.demo ? <View style={{ backgroundColor: 'rgba(0,0,0,0.25)', paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center' }}><T v="caption" w="semi" color="#fff">{tr('Demo · nothing real is sent', 'డెమో · ఏదీ నిజంగా వెళ్లదు', 'डेमो · कुछ असली नहीं जाता')}</T></View> : null}
        </View>
        <Text accessibilityLabel={`${m} minutes ${s} seconds`} style={{ fontFamily: fonts.numBold, fontSize: 84, lineHeight: 88, letterSpacing: -4, color: '#fff', fontVariant: ['tabular-nums'] }}>
          {String(m).padStart(2, '0')}<Text style={{ color: 'rgba(255,255,255,0.55)' }}>:{String(s).padStart(2, '0')}</Text>
        </Text>
        <Text style={{ fontFamily: fonts.uiBold, fontSize: 22, lineHeight: 28, color: '#fff' }}>
          {tr('Help is', 'సహాయం', 'मदद')} <Serif size={26} color="#fff">{tr('on its way.', 'వస్తోంది.', 'आ रही है।')}</Serif>
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Fact label={tr('Location', 'లొకేషన్', 'लोकेशन')} value={sharing ? tr('Sharing', 'పంచుకుంటోంది', 'शेयर हो रही') : tr('Not yet', 'ఇంకా లేదు', 'अभी नहीं')} sub={inc.trail.length ? tr(`${inc.trail.length} fixes sent`, `${inc.trail.length} స్థానాలు`, `${inc.trail.length} लोकेशन`) : tr('Waiting for GPS', 'GPS కోసం', 'GPS का इंतज़ार')} />
          <Fact label={tr('Your circle', 'మీ వాళ్లు', 'आपके लोग')} value={contacts.length ? `${alerted} / ${contacts.length}` : '—'} sub={tr('alerted so far', 'ఇప్పటివరకు', 'अब तक सूचित')} />
          <Fact label={tr('Next step', 'తర్వాత', 'अगला कदम')} value={inc.ladder?.ackBy ? tr('Stopped', 'ఆగింది', 'रुका') : eta != null ? `${Math.ceil(eta / 1000)} s` : emergency} sub={inc.ladder?.ackBy ? tr(`${inc.ladder.ackBy} is on it`, `${inc.ladder.ackBy} వస్తున్నారు`, `${inc.ladder.ackBy} आ रहे हैं`) : eta != null ? tr('unless someone replies', 'ఎవరూ జవాబివ్వకపోతే', 'जवाब न आए तो') : tr('emergency number', 'అత్యవసర నంబర్', 'आपात नंबर')} />
        </View>
      </Atmosphere>

      <Sheet style={{ gap: 22 }}>
        <View style={{ gap: 10 }}>
          <Eyebrow>{tr("Can't speak? Tap to answer", 'మాట్లాడలేరా? నొక్కి జవాబివ్వండి', 'बोल नहीं सकतीं? दबाकर जवाब दें')}</Eyebrow>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PillButton style={{ flex: 1 }} tone="dark" icon="checkmark" title={tr("I'm OK", 'నేను బాగున్నా', 'मैं ठीक हूँ')} onPress={() => dispatch({ type: 'CHECKIN_REPLY', answer: 'ok' })} />
            <PillButton style={{ flex: 1 }} tone="sos" icon="hand.raised.fill" title={tr('Need help', 'సహాయం కావాలి', 'मदद चाहिए')} onPress={() => dispatch({ type: 'CHECKIN_REPLY', answer: 'help' })} />
          </View>
        </View>

        {cancelling ? (
          hasPin ? <PinPad title={t('countdownSub')} message={msg} onSubmit={submit} submitLabel={t('cancel')} /> : <PillButton tone="light" title={t('cancelSos')} onPress={() => { dispatch({ type: 'CANCEL', pin: 'real' }); router.back(); }} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} kind="ghost" icon="lock.fill" title={tr('End SOS with PIN', 'PINతో SOS ఆపు', 'PIN से SOS बंद करें')} onPress={() => setCancelling(true)} />
            {inc.kind !== 'medical' ? <Button kind="soft" icon="cross.case.fill" title={t('medicalSos')} onPress={() => trigger('button', { kind: 'medical' })} /> : null}
          </View>
        )}

        <Group title={tr('Emergency activity', 'అత్యవసర చర్యలు', 'आपात गतिविधि')} footer={inc.plan.notes.length ? inc.plan.notes.join(' ') : undefined}>
          {inc.plan.steps.map((step) => {
            const st = inc.steps[step.id];
            const { title, icon } = stepTitle(step as StepLike, tr);
            const status = stepStatus(step as StepLike, st, tr);
            const tint = status.tone === 'ok' ? c.success : status.tone === 'bad' ? c.accent : status.tone === 'sim' ? c.info : status.tone === 'needs' || status.tone === 'waiting' ? c.warning : c.ink2;
            return (
              <View key={step.id}>
                <GroupRow icon={icon} tint={tint} title={title} sub={st?.note || undefined} right={<StatusChip tone={status.tone} text={status.text} />} />
                {step.needsTap && (st?.state === 'manual' || st?.state === 'failed') ? <Button small kind="soft" title={tr('Try again', 'మళ్లీ ప్రయత్నించు', 'फिर कोशिश करें')} style={{ marginBottom: 10, marginLeft: 48, alignSelf: 'flex-start' }} onPress={() => dispatch({ type: 'ENV', env: { network: inc.env.network === 'none' ? '4g' : inc.env.network } }, 'user')} /> : null}
              </View>
            );
          })}
        </Group>

        {inc.ladder ? (
          <Group title={tr('Your circle', 'మీ వాళ్లు', 'आपके लोग')} footer={inc.ladder.ackBy ? undefined : tr('Each person has time to reply “I’m on it” before the next one is alerted.', 'ప్రతి ఒక్కరికి “వస్తున్నా” అని చెప్పే సమయం ఉంటుంది.', 'हर व्यक्ति को “आ रहा हूँ” कहने का समय मिलता है।')}>
            {[...contacts.map((x) => x.name), emergency].map((n, i) => {
              const idx = inc.ladder!.index;
              const st: { tone: StatusTone; text: string } = inc.ladder!.ackBy === n ? { tone: 'ok', text: tr('On the way', 'వస్తున్నారు', 'आ रहे हैं') } : i < idx ? { tone: 'progress', text: tr('Alerted', 'సమాచారం ఇచ్చాం', 'सूचित') } : i === idx ? { tone: inc.ladder!.ackBy ? 'off' : 'progress', text: inc.ladder!.ackBy ? tr('Not needed', 'అవసరం లేదు', 'ज़रूरत नहीं') : tr('Alerting now', 'ఇప్పుడు', 'अभी सूचना') } : { tone: 'off', text: inc.ladder!.ackBy ? tr('Not needed', 'అవసరం లేదు', 'ज़रूरत नहीं') : tr('Next', 'తర్వాత', 'अगला') };
              return <GroupRow key={n + i} leading={<Bloom name={n} size={34} hue={i < contacts.length ? (['rose', 'dusk', 'mint', 'sky', 'ember'] as const)[i % 5] : 'alarm' as never} />} title={i < contacts.length ? n : tr(`Emergency ${n}`, `అత్యవసర ${n}`, `आपात ${n}`)} right={<StatusChip tone={st.tone} text={st.text} />} />;
            })}
          </Group>
        ) : null}
        {inc.demo && inc.ladder && !inc.ladder.ackBy ? <Button small kind="soft" title={tr('Demo: a contact replies “I’m on it”', 'డెమో: కాంటాక్ట్ “వస్తున్నా” అంటారు', 'डेमो: संपर्क “आ रहा हूँ” कहता है')} onPress={() => dispatch({ type: 'ACK', by: contacts[0]?.name ?? 'Contact' }, 'contact')} /> : null}

        {help ? (
          <Group title={tr('Nearest staffed help', 'దగ్గరి 24×7 సహాయం', 'नज़दीकी 24×7 मदद')} footer={tr('Straight-line estimate from your last location, works offline. Not live directions.', 'మీ చివరి లొకేషన్ నుండి నేరుగా అంచనా (ఆఫ్‌లైన్). లైవ్ దారి కాదు.', 'आपकी आख़िरी लोकेशन से सीधा अनुमान (ऑफ़लाइन)। लाइव रास्ता नहीं।')}>
            <GroupRow leading={<View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}><View style={{ transform: [{ rotate: `${help.deg}deg` }] }}><Icon name="location.north.fill" size={16} color={c.accent} /></View></View>}
              title={L(help.hp.name)} sub={`${formatDistance(help.dist)} · ${help.dir}${help.demoFix ? ` · ${tr('demo location', 'డెమో లొకేషన్', 'डेमो लोकेशन')}` : ''}${help.hp.verified === true ? '' : ` · ${tr('unverified', 'ధృవీకరించలేదు', 'असत्यापित')}`}`} />
          </Group>
        ) : null}

        <Group title={tr('Timeline', 'కాలక్రమం', 'समयरेखा')}>
          <View style={{ paddingVertical: 14 }}><Timeline items={timeline} /></View>
        </Group>
      </Sheet>
    </ScrollView>
  );
}
