// R2: Maternal & Child Care Tracker (offline-first).
// Tabs:
//   1. Pregnancy Profile & Timeline (LMP/EDD, gestational week/day, 4 ANC visits, 3 TT/Td vaccines, IFA/Calcium)
//   2. Child Immunisation (child profiles, NIS schedule, reminders 2 days before + on the due day, reschedule, under-5 guide)
//   3. Danger-Sign Check (deterministic rule engine, yes/no/unsure, voice/text quick match, nearest PHC, 108/102, TTS)
import { useMemo, useState } from 'react';
import { View, TextInput, Pressable } from 'react-native';
import { Stack } from 'expo-router';
import {
  calculatePregnancyProfile,
  buildTwoDayVaccineReminders,
  assessDangerSigns,
  matchDangerSignText,
  MATERNAL_DANGER_QUESTIONS,
  MCP_CARD_SOURCE,
  data,
  childReminders,
  pregnancyReminders,
  effectiveDates,
  type SymptomAnswer,
} from '@mother/core';
import { Screen, Card, T, Button, Row, Tag, Banner } from '../../../src/ui';
import { SpeakButton } from '../../../src/ui/speak-button';
import { useDial } from '../../../src/nav/kit';
import { useStore, update, uid, getState } from '../../../src/state/store';
import { useT, useTheme } from '../../../src/theme';
import { EMPTY_PREGNANCY, type PregnancyProfile } from '../../../src/care/types';
import { syncReminders, snooze } from '../../../src/care/reminders';
import { NearbyFacilities, Under5Guide, Reschedule } from '../../../src/care/parts';

type Tab = 'pregnancy' | 'child' | 'danger';

function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

export default function MaternalCareScreen() {
  const { tr, lang } = useT();
  const { c } = useTheme();
  const dial = useDial();
  const medical = useStore((s) => s.medical);
  const children = useStore((s) => s.children);
  const vaccineGiven = useStore((s) => s.vaccineGiven);

  const [tab, setTab] = useState<Tab>('pregnancy');
  // saved on the phone (encrypted state), so the timeline and ticks survive a restart
  const preg = useStore((s) => s.pregnancy) ?? { ...EMPTY_PREGNANCY, edd: medical.dueDate || null };
  const childCare = useStore((s) => s.childCare ?? {});
  const profileName = useStore((s) => s.profile.name);
  const setPreg = (fn: (p: PregnancyProfile) => Partial<PregnancyProfile>) => update((s) => {
    const cur = s.pregnancy ?? { ...EMPTY_PREGNANCY, edd: s.medical.dueDate || null };
    return { pregnancy: { ...cur, ...fn(cur), updatedAt: Date.now() } };
  }); // debounced save: these change on every keystroke
  const [docEdd, setDocEdd] = useState(preg.clinicianEdd ?? '');
  const lmpInput = preg.lmp ?? '';
  const eddInput = preg.edd ?? '';
  const setLmpInput = (v: string) => setPreg(() => ({ lmp: v || null }));
  const setEddInput = (v: string) => setPreg(() => ({ edd: v || null }));
  const doneAnc = preg.ancDone;
  const doneTd = preg.tdDone;
  const setDoneAnc = (fn: (p: Record<string, string>) => Record<string, string>) => setPreg((p) => ({ ancDone: fn(p.ancDone) }));
  const toggleTd = (id: string) => setPreg((p) => { const n = { ...p.tdDone }; if (n[id]) delete n[id]; else n[id] = new Date().toISOString().slice(0, 10); return { tdDone: n }; });
  const dates = effectiveDates({ lmp: isValidIsoDate(lmpInput) ? lmpInput : null, edd: isValidIsoDate(eddInput) ? eddInput : null, clinicianEdd: preg.clinicianEdd });
  const [pregReminder, setPregReminder] = useState<string | null>(null);
  const turnOnPregReminders = async () => {
    const all = pregnancyReminders({ lmp: dates.lmp, edd: dates.edd, ancDone: doneAnc, tdDone: doneTd, rescheduled: preg.rescheduled }, profileName, lang);
    try {
      const a = await syncReminders(all.filter((r) => r.kind === 'anc'), 'anc:');
      const b = await syncReminders(all.filter((r) => r.kind === 'td'), 'td:');
      setPregReminder(tr(`${all.length} reminders set on this phone (2 days before and on the day). ${a.added + b.added} new, ${a.cancelled + b.cancelled} removed.`, `${all.length} రిమైండర్లు ఈ ఫోన్‌లో (2 రోజుల ముందు, ఆ రోజు).`, `${all.length} रिमाइंडर इस फ़ोन पर (2 दिन पहले और उसी दिन)।`));
    } catch { setPregReminder(tr('Could not set reminders on this phone.', 'రిమైండర్లు సెట్ కాలేదు.', 'रिमाइंडर सेट नहीं हुए।')); }
  };

  const [childName, setChildName] = useState('');
  const [childDob, setChildDob] = useState('');
  const [reminderStatus, setReminderStatus] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const [answers, setAnswers] = useState<Record<string, SymptomAnswer>>({});
  const [symptomText, setSymptomText] = useState('');

  const profile = useMemo(
    () => calculatePregnancyProfile({ lmpDate: dates.lmp, dueDate: dates.edd, completedAnc: doneAnc, completedTd: doneTd }),
    [dates.lmp, dates.edd, doneAnc, doneTd],
  );

  const dangerResult = useMemo(() => assessDangerSigns(answers, null), [answers]);

  const applySymptomText = () => {
    const hits = matchDangerSignText(symptomText);
    if (!hits.length) return;
    setAnswers((prev) => {
      const next = { ...prev };
      for (const h of hits) next[h] = 'yes';
      return next;
    });
  };

  const scheduleChildReminders = async (child: { id: string; name: string; dob: string }) => {
    const now = getState(); // read fresh: this also runs right after "mark given" / "new date" changed the state
    const list = childReminders(child, now.vaccineGiven, now.childCare?.[child.id]?.rescheduled ?? {}, lang);
    try {
      const r = await syncReminders(list, `vaccine:${child.id}:`);
      setReminderStatus({
        tone: 'ok',
        text: tr(
          `${list.length} reminders on this phone for ${child.name} (2 days before and on the due day; works offline). ${r.added} new, ${r.cancelled} removed.`,
          `${child.name} కోసం ${list.length} రిమైండర్లు (2 రోజుల ముందు, ఆ రోజు; ఆఫ్‌లైన్‌లో కూడా).`,
          `${child.name} के लिए ${list.length} रिमाइंडर (2 दिन पहले और उसी दिन; ऑफ़लाइन भी)।`,
        ),
      });
    } catch {
      setReminderStatus({ tone: 'warn', text: tr('Child saved, but reminders could not be set on this phone.', 'శిశువు సేవ్ అయింది, కానీ రిమైండర్ సెట్ కాలేదు.', 'शिशु सहेजा गया, पर रिमाइंडर सेट नहीं हुए।') });
    }
  };
  const rescheduleVisit = (childId: string, visitId: string, iso: string | null) => {
    const key = `${childId}:${visitId}`;
    update((s) => {
      const cc = { ...(s.childCare ?? {}) };
      const r = { ...(cc[childId]?.rescheduled ?? {}) };
      if (iso) r[key] = iso; else delete r[key];
      cc[childId] = { ...(cc[childId] ?? { rescheduled: {} }), rescheduled: r };
      return { childCare: cc };
    }, { now: true });
  };

  const addChild = async () => {
    const name = childName.trim();
    const dob = childDob.trim();
    if (!name || !isValidIsoDate(dob)) {
      setReminderStatus({
        tone: 'warn',
        text: tr('Enter a child name and valid date of birth (YYYY-MM-DD).', 'దయచేసి శిశువు పేరు మరియు సరైన పుట్టిన తేదీ (YYYY-MM-DD) ఇవ్వండి.', 'कृपया शिशु का नाम और सही जन्म तिथि (YYYY-MM-DD) दर्ज करें।'),
      });
      return;
    }
    const child = { id: uid('ch_'), name, dob, qrToken: uid('qr_') };
    update((s) => ({ children: [...s.children, child] }), { now: true });
    setChildName('');
    setChildDob('');
    await scheduleChildReminders(child);
  };

  const toggleGiven = (childId: string, visitId: string) => {
    const k = `${childId}:${visitId}`;
    update((s) => {
      const next = { ...s.vaccineGiven };
      if (next[k]) delete next[k]; else next[k] = Date.now();
      return { vaccineGiven: next };
    }, { now: true });
    // reminders already on: drop the ones for a dose now given (or bring them back after Undo)
    const child = children.find((x) => x.id === childId);
    if (child && Object.keys(getState().careReminders ?? {}).some((id) => id.startsWith(`vaccine:${childId}:`))) setTimeout(() => void scheduleChildReminders(child), 50);
  };

  const tabBtn = (id: Tab, label: string) => (
    <Pressable
      onPress={() => setTab(id)}
      accessibilityRole="tab"
      accessibilityState={{ selected: tab === id }}
      style={{ flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: tab === id ? c.accent : c.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tab === id ? c.accent : c.line }}
    >
      <T v="small" w="bold" color={tab === id ? '#fff' : c.ink}>{label}</T>
    </Pressable>
  );

  const inputStyle = { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, paddingHorizontal: 12, color: c.ink, fontSize: 15 };

  return (
    <>
      <Stack.Screen options={{ title: tr('Maternal & Child Care', 'తల్లి & శిశు సంరక్షణ', 'मातृ एवं शिशु देखभाल') }} />
      <Screen>
        <Row>
          {tabBtn('pregnancy', tr('Pregnancy', 'గర్భం', 'गर्भावस्था'))}
          {tabBtn('child', tr('Child', 'శిశువు', 'शिशु'))}
          {tabBtn('danger', tr('Danger Check', 'ప్రమాద తనిఖీ', 'खतरा जाँच'))}
        </Row>

        {tab === 'pregnancy' && (
          <>
            <Card>
              <T w="bold">{tr('Pregnancy profile (MCP Card)', 'గర్భ ప్రొఫైల్ (MCP కార్డు)', 'गर्भावस्था प्रोफ़ाइल (MCP कार्ड)')}</T>
              <T v="small" muted>{tr('Enter Last Menstrual Period (LMP) or Expected Delivery Date (YYYY-MM-DD).', 'చివరి ఋతుస్రావ తేదీ లేదా ప్రసవ తేదీ (YYYY-MM-DD) ఇవ్వండి.', 'अंतिम माहवारी (LMP) या संभावित प्रसव तिथि (YYYY-MM-DD) डालें।')}</T>
              <TextInput importantForAutofill="no" autoComplete="off" value={lmpInput} onChangeText={setLmpInput} placeholder={tr('LMP date (YYYY-MM-DD)', 'LMP తేదీ (YYYY-MM-DD)', 'LMP तिथि (YYYY-MM-DD)')} placeholderTextColor={c.muted} style={inputStyle} />
              <TextInput importantForAutofill="no" autoComplete="off" value={eddInput} onChangeText={(v) => { setEddInput(v); update((s) => ({ medical: { ...s.medical, pregnant: true, dueDate: v } })); }} placeholder={tr('Due date (YYYY-MM-DD)', 'ప్రసవ తేదీ (YYYY-MM-DD)', 'प्रसव तिथि (YYYY-MM-DD)')} placeholderTextColor={c.muted} style={inputStyle} />
              <TextInput importantForAutofill="no" autoComplete="off" value={docEdd} onChangeText={(v) => { setDocEdd(v); if (isValidIsoDate(v) || !v) setPreg(() => ({ clinicianEdd: v || null })); }} placeholder={tr('Due date from doctor / scan (optional, YYYY-MM-DD)', 'డాక్టర్ / స్కాన్ ఇచ్చిన తేదీ (ఐచ్ఛికం)', 'डॉक्टर / स्कैन से तिथि (वैकल्पिक)')} placeholderTextColor={c.muted} style={inputStyle} accessibilityLabel="Due date from doctor" />
              {profile.valid ? (
                <View style={{ gap: 6, marginTop: 6 }}>
                  <Row style={{ flexWrap: 'wrap' }}>
                    <Tag text={`${profile.gestationalWeeks}w ${profile.gestationalDays}d`} tone="info" />
                    <Tag text={tr(`Trimester ${profile.trimester}`, `త్రైమాసికం ${profile.trimester}`, `तिमाही ${profile.trimester}`)} tone="ok" />
                    <Tag text={tr(`${profile.daysRemaining}d left`, `${profile.daysRemaining} రోజులు`, `${profile.daysRemaining} दिन शेष`)} tone="warn" />
                  </Row>
                  <T v="small">{tr(`Expected delivery: ${profile.dueDate}`, `అంచనా ప్రసవ తేదీ: ${profile.dueDate}`, `संभावित प्रसव तिथि: ${profile.dueDate}`)}</T>
                  <T v="caption" muted>{dates.source === 'clinician'
                    ? tr('Using the date your doctor / scan gave. Weeks are counted back from it.', 'మీ డాక్టర్ / స్కాన్ తేదీ వాడుతోంది.', 'डॉक्टर / स्कैन की तिथि इस्तेमाल हो रही है।')
                    : tr('This is an estimate (LMP + 280 days). Only a few babies come on this exact day; your doctor or a scan may give a better date.', 'ఇది అంచనా మాత్రమే (LMP + 280 రోజులు). డాక్టర్ / స్కాన్ మంచి తేదీ ఇవ్వవచ్చు.', 'यह अनुमान है (LMP + 280 दिन)। डॉक्टर या स्कैन बेहतर तिथि दे सकते हैं।')}</T>
                  <SpeakButton text={tr(
                    `You are at ${profile.gestationalWeeks} weeks and ${profile.gestationalDays} days of pregnancy, trimester ${profile.trimester}. Expected delivery date is ${profile.dueDate}.`,
                    `మీరు ${profile.gestationalWeeks} వారాల ${profile.gestationalDays} రోజుల గర్భిణీ. అంచనా ప్రసవ తేదీ ${profile.dueDate}.`,
                    `आपकी गर्भावस्था के ${profile.gestationalWeeks} सप्ताह और ${profile.gestationalDays} दिन हुए हैं। संभावित प्रसव तिथि ${profile.dueDate} है।`,
                  )} />
                </View>
              ) : (
                <T v="caption" muted>{tr('Enter either LMP or due date to calculate your timeline.', 'టైమ్‌లైన్ చూడటానికి LMP లేదా ప్రసవ తేదీ నమోదు చేయండి.', 'टाइमलाइन देखने के लिए LMP या प्रसव तिथि दर्ज करें।')}</T>
              )}
            </Card>

            {profile.valid && (
              <>
                <Card>
                  <T w="bold">{tr('ANC visits (NHM schedule)', 'ANC సందర్శనలు (NHM షెడ్యూల్)', 'ANC विज़िट (NHM समय-सारणी)')}</T>
                  {profile.ancVisits.map((v) => {
                    const done = Boolean(doneAnc[v.id]);
                    return (
                      <View key={v.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line, gap: 4 }}>
                        <Row>
                          <T v="small" w="bold" style={{ flex: 1 }}>{v.label[lang]}</T>
                          <Tag text={v.dueDate} tone={done ? 'ok' : v.status === 'overdue' ? 'bad' : 'info'} />
                        </Row>
                        <T v="caption" muted>{v.detail[lang]}</T>
                        <Button small kind={done ? 'soft' : 'primary'} title={done ? tr('Completed ✓', 'పూర్తయింది ✓', 'पूर्ण ✓') : tr('Mark completed', 'పూర్తయిందని గుర్తించు', 'पूर्ण चिह्नित करें')} onPress={() => setDoneAnc((p) => { const n = { ...p }; if (n[v.id]) delete n[v.id]; else n[v.id] = new Date().toISOString().slice(0, 10); return n; })} />
                        {!done ? (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                            {preg.rescheduled[v.id] ? <Tag text={tr(`Moved to ${preg.rescheduled[v.id]}`, `${preg.rescheduled[v.id]}కి మార్చారు`, `${preg.rescheduled[v.id]} पर बदला`)} tone="warn" /> : null}
                            <Reschedule current={preg.rescheduled[v.id] ?? v.dueDate} onSave={(iso) => setPreg((p) => { const r = { ...p.rescheduled }; if (iso) r[v.id] = iso; else delete r[v.id]; return { rescheduled: r }; })} />
                            <Button small kind="ghost" title={tr('Remind me tomorrow', 'రేపు గుర్తు చేయి', 'कल याद दिलाएँ')} onPress={() => void snooze({ id: `anc:${v.id}`, title: v.label[lang], body: v.detail[lang] }).catch(() => {})} />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </Card>
                <Card>
                  <T w="bold">{tr('TT / Td vaccinations & supplements', 'TT / Td టీకాలు & సప్లిమెంట్లు', 'TT / Td टीके और सप्लीमेंट')}</T>
                  {[...profile.tdVaccines, ...profile.supplements].map((v) => (
                    <View key={v.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.line, gap: 2 }}>
                      <Row>
                        <T v="small" w="semi" style={{ flex: 1 }}>{v.label[lang]}</T>
                        <Tag text={v.dueDate} tone={v.status === 'completed' ? 'ok' : 'info'} />
                      </Row>
                      <T v="caption" muted>{v.detail[lang]}</T>
                      {v.kind === 'td' ? <Button small kind={doneTd[v.id] ? 'soft' : 'primary'} title={doneTd[v.id] ? tr('Given ✓', 'ఇచ్చారు ✓', 'लग गया ✓') : tr('Mark given', 'ఇచ్చినట్లు గుర్తించు', 'लग गया चिह्नित करें')} onPress={() => toggleTd(v.id)} /> : null}
                    </View>
                  ))}
                </Card>
                <Card>
                  <T w="bold">{tr('Reminders', 'రిమైండర్లు', 'रिमाइंडर')}</T>
                  <T v="small" muted>{tr('A reminder 2 days before and on the day of each check-up and Td dose. Works without internet.', 'ప్రతి పరీక్ష, Td డోస్‌కు 2 రోజుల ముందు, ఆ రోజు రిమైండర్. ఇంటర్నెట్ అవసరం లేదు.', 'हर जाँच और Td डोज़ से 2 दिन पहले और उसी दिन रिमाइंडर। इंटरनेट ज़रूरी नहीं।')}</T>
                  <Button small icon="bell" title={tr('Set / update reminders', 'రిమైండర్లు సెట్ చేయి', 'रिमाइंडर सेट करें')} onPress={turnOnPregReminders} />
                  {pregReminder ? <Banner tone="ok" text={pregReminder} /> : null}
                </Card>
                <NearbyFacilities />
              </>
            )}
            <T v="caption" muted>{MCP_CARD_SOURCE.disclaimer[lang]}</T>
          </>
        )}

        {tab === 'child' && (
          <>
            <Card>
              <T w="bold">{tr('Add child profile', 'శిశువు ప్రొఫైల్ జోడించండి', 'शिशु प्रोफ़ाइल जोड़ें')}</T>
              <TextInput importantForAutofill="no" autoComplete="off" value={childName} onChangeText={setChildName} placeholder={tr('Child display name', 'శిశువు పేరు', 'शिशु का नाम')} placeholderTextColor={c.muted} style={inputStyle} />
              <TextInput importantForAutofill="no" autoComplete="off" value={childDob} onChangeText={setChildDob} placeholder={tr('Date of birth (YYYY-MM-DD)', 'పుట్టిన తేదీ (YYYY-MM-DD)', 'जन्म तिथि (YYYY-MM-DD)')} placeholderTextColor={c.muted} style={inputStyle} />
              <Button title={tr('Save child & set reminders (2 days before + due day)', 'సేవ్ చేసి రిమైండర్లు సెట్ చేయండి (2 రోజుల ముందు + ఆ రోజు)', 'सहेजें और रिमाइंडर सेट करें (2 दिन पहले + उसी दिन)')} onPress={addChild} />
              {reminderStatus ? <Banner tone={reminderStatus.tone} text={reminderStatus.text} /> : null}
            </Card>
            {children.filter((ch) => isValidIsoDate(ch.dob)).map((child) => {
              const moved = childCare[child.id]?.rescheduled ?? {};
              const todayIso = isoLocalToday();
              // a visit the health worker moved to today or later is no longer "missed"
              const missed = (r: { visit: { id: string }; status: string; done: boolean }) => r.status === 'overdue' && !r.done && !((moved[`${child.id}:${r.visit.id}`] ?? '') >= todayIso);
              const status = data.vaccineStatus(child, vaccineGiven);
              return (
                <Card key={child.id}>
                  <Row>
                    <T w="bold" style={{ flex: 1 }}>{child.name}</T>
                    <Tag text={child.dob} tone="info" />
                  </Row>
                  <Button small kind="soft" title={tr('Update reminders', 'రిమైండర్లు నవీకరించు', 'रिमाइंडर अपडेट करें')} onPress={() => scheduleChildReminders(child)} />
                  {status.some(missed) ? <Banner tone="warn" text={tr('A visit was missed. Ask your ASHA or ANM for the next date and enter it below; the app does not make up a catch-up schedule.', 'ఒక టీకా తప్పిపోయింది. తదుపరి తేదీ కోసం ఆశా / ANMను అడిగి కింద నమోదు చేయండి.', 'एक टीका छूट गया। अगली तारीख़ आशा / ANM से पूछकर नीचे दर्ज करें।')} /> : null}
                  {status.map((row: { visit: { id: string; label: { en: string; te: string; hi: string }; doses: string[] }; due: Date; status: string; done: boolean }) => (
                    <View key={row.visit.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.line, gap: 4 }}>
                      <Row>
                        <T v="small" w="semi" style={{ flex: 1 }}>{row.visit.label[lang]}</T>
                        <Tag text={row.done ? tr('Done', 'పూర్తి', 'पूर्ण') : missed(row) ? tr('Missed', 'మిస్', 'छूटा') : moved[`${child.id}:${row.visit.id}`] ?? row.due.toISOString().slice(0, 10)} tone={row.done ? 'ok' : missed(row) ? 'bad' : moved[`${child.id}:${row.visit.id}`] ? 'warn' : 'info'} />
                      </Row>
                      <T v="caption" muted>{row.visit.doses.join(' · ')}</T>
                      <Button small kind="soft" title={row.done ? tr('Undo', 'రద్దు', 'हटाएँ') : tr('Mark given', 'ఇచ్చినట్లు గుర్తించు', 'लग गया चिह्नित करें')} onPress={() => toggleGiven(child.id, row.visit.id)} />
                      {!row.done ? (
                        <View style={{ gap: 4 }}>
                          {childCare[child.id]?.rescheduled[`${child.id}:${row.visit.id}`] ? <Tag text={tr(`New date ${childCare[child.id]!.rescheduled[`${child.id}:${row.visit.id}`]}`, `కొత్త తేదీ ${childCare[child.id]!.rescheduled[`${child.id}:${row.visit.id}`]}`, `नई तारीख़ ${childCare[child.id]!.rescheduled[`${child.id}:${row.visit.id}`]}`)} tone="warn" /> : null}
                          <Reschedule current={childCare[child.id]?.rescheduled[`${child.id}:${row.visit.id}`] ?? row.due.toISOString().slice(0, 10)} onSave={(iso) => { rescheduleVisit(child.id, row.visit.id, iso); setTimeout(() => void scheduleChildReminders(child), 50); }} />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </Card>
              );
            })}
            <Under5Guide />
          </>
        )}

        {tab === 'danger' && (
          <>
            <Card>
              <T w="bold">{tr('Maternal danger-sign check', 'గర్భ ప్రమాద సంకేతాల తనిఖీ', 'गर्भावस्था खतरा संकेत जाँच')}</T>
              <T v="caption" muted>{tr('Deterministic NHM MCP rule check (no LLM). Type symptoms or tap Yes / No / Unsure.', 'NHM MCP నియమాల ఆధారంగా తనిఖీ. లక్షణం రాయండి లేదా అవును/కాదు/తెలియదు ఎంచుకోండి.', 'NHM MCP नियमों पर आधारित जाँच। लक्षण लिखें या हाँ/नहीं/पता नहीं चुनें।')}</T>
              <Row>
                <TextInput importantForAutofill="no" autoComplete="off" value={symptomText} onChangeText={setSymptomText} placeholder={tr('e.g. bleeding, fever, రక్తస్రావం, सूजन', 'ఉదా: రక్తస్రావం, జ్వరం, వాపు', 'जैसे: खून, बुखार, सूजन')} placeholderTextColor={c.muted} style={[inputStyle, { flex: 1 }]} />
                <Button small title={tr('Check', 'తనిఖీ', 'जाँचें')} onPress={applySymptomText} />
              </Row>
            </Card>

            <Card>
              <Tag text={({ critical_emergency: tr('EMERGENCY', 'అత్యవసరం', 'आपातकाल'), urgent_phc: tr('GO TO PHC TODAY', 'ఈరోజే PHCకి', 'आज ही PHC जाएँ'), uncertain_check: tr('CHECK WITH ANM / ASHA', 'ANM / ఆశాతో తనిఖీ', 'ANM / आशा से जाँच'), routine: tr('ROUTINE', 'సాధారణం', 'सामान्य') } as Record<string, string>)[dangerResult.severity] ?? dangerResult.severity} tone={dangerResult.severity === 'critical_emergency' ? 'bad' : dangerResult.severity === 'routine' ? 'ok' : 'warn'} />
              <T v="h2" w="bold">{dangerResult.headline[lang]}</T>
              <T v="small">{dangerResult.action[lang]}</T>
              {dangerResult.nearestPhc && dangerResult.nearestPhc.verified ? (
                <T v="caption" muted>{tr(`Listed facility: ${dangerResult.nearestPhc.name[lang]}`, `జాబితాలోని కేంద్రం: ${dangerResult.nearestPhc.name[lang]}`, `सूची का केंद्र: ${dangerResult.nearestPhc.name[lang]}`)}</T>
              ) : null}
              <T v="caption" muted>{tr('This check follows the MCP card danger signs. It does not replace a doctor or nurse examining you.', 'ఇది MCP కార్డు ప్రమాద సంకేతాల ఆధారంగా. డాక్టర్ / నర్సు పరీక్షకు బదులు కాదు.', 'यह MCP कार्ड के ख़तरे के संकेतों पर आधारित है। डॉक्टर / नर्स की जाँच की जगह नहीं लेता।')}</T>
              <Row style={{ flexWrap: 'wrap' }}>
                {dangerResult.callNumber ? <Button small kind="accent" icon="phone.fill" title={tr(`Call ${dangerResult.callNumber}`, `${dangerResult.callNumber}కి కాల్`, `${dangerResult.callNumber} पर कॉल`)} onPress={() => dial(dangerResult.callNumber!)} /> : null}
                <SpeakButton text={dangerResult.spokenText[lang]} />
              </Row>
            </Card>

            {dangerResult.severity !== 'routine' ? <NearbyFacilities /> : null}
            <Card>
              {MATERNAL_DANGER_QUESTIONS.map((q) => {
                const cur = answers[q.id];
                const pick = (a: SymptomAnswer) => setAnswers((p) => ({ ...p, [q.id]: a }));
                return (
                  <View key={q.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line, gap: 6 }}>
                    <T v="small" w="semi">{q.text[lang]}</T>
                    <Row style={{ flexWrap: 'wrap' }}>
                      <Button small kind={cur === 'yes' ? 'accent' : 'soft'} title={tr('Yes', 'అవును', 'हाँ')} onPress={() => pick('yes')} />
                      <Button small kind={cur === 'no' ? 'primary' : 'soft'} title={tr('No', 'కాదు', 'नहीं')} onPress={() => pick('no')} />
                      <Button small kind={cur === 'unsure' ? 'primary' : 'soft'} title={tr('Unsure', 'తెలియదు', 'पता नहीं')} onPress={() => pick('unsure')} />
                    </Row>
                  </View>
                );
              })}
            </Card>
            <T v="caption" muted>{MCP_CARD_SOURCE.disclaimer[lang]}</T>
          </>
        )}
      </Screen>
    </>
  );
}

function isoLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
