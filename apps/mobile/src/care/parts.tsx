// Pieces added to the Maternal & Child Care screen (care.tsx keeps its existing tabs and logic).
import { useEffect, useState } from 'react';
import { TextInput, View, Linking } from 'react-native';
import { facilityType, notForEmergencyCare, UNDER5_GUIDE, UNDER5_SOURCE, type FacilityType } from '@mother/core';
import { Card, T, Row, Button, Tag } from '../ui';
import { useT, useTheme } from '../theme';
import { quickFix } from '../platform/location';
import type { Fix } from '@mother/core';
import { useNearHelp } from '../map/near-help';

const TYPE_LABEL: Record<FacilityType, [string, string, string]> = {
  phc: ['PHC', 'PHC', 'PHC'], chc: ['CHC', 'CHC', 'CHC'],
  govt_hospital: ['Govt hospital', 'ప్రభుత్వ ఆసుపత్రి', 'सरकारी अस्पताल'], other: ['Hospital', 'ఆసుపత్రి', 'अस्पताल'],
};

/** Real hospitals around her (maps provider, saved on the phone for offline). Government facilities first. The type is
 *  read from the name; nothing is shown as verified unless it was checked, and no ratings are shown. */
export function NearbyFacilities() {
  const { tr } = useT();
  const { c } = useTheme();
  const [fix, setFix] = useState<Fix | null | undefined>(undefined);
  useEffect(() => { void quickFix(setFix); }, []);
  const near = useNearHelp(fix ?? null);
  const list = near.places.filter((p) => p.kind === 'hospital' && !notForEmergencyCare(p.name)).map((p) => ({ ...p, type: facilityType(p.name) }))
    .sort((a, b) => Number(a.type === 'other') - Number(b.type === 'other') || a.dist - b.dist).slice(0, 6);
  const when = near.at ? new Date(near.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null;
  return (
    <Card>
      <T w="bold">{tr('Nearest government health facilities', 'దగ్గరి ప్రభుత్వ ఆరోగ్య కేంద్రాలు', 'नज़दीकी सरकारी स्वास्थ्य केंद्र')}</T>
      {fix === null ? <T v="small" color={c.warning}>{tr('Location is off, so nearby places cannot be found. In an emergency call 108.', 'లొకేషన్ ఆఫ్‌లో ఉంది. అత్యవసరంలో 108కు కాల్ చేయండి.', 'लोकेशन बंद है। आपातकाल में 108 पर कॉल करें।')}</T> : null}
      {fix && near.loading && !list.length ? <T v="small" muted>{tr('Looking around you…', 'మీ చుట్టూ వెతుకుతోంది…', 'आसपास खोज रहे हैं…')}</T> : null}
      {fix && !near.loading && !list.length ? <T v="small" muted>{tr('No hospital found near you from the maps service. Call 108 for an ambulance or ask your ASHA.', 'మ్యాప్స్‌లో దగ్గర ఆసుపత్రి దొరకలేదు. 108కు కాల్ చేయండి లేదా ఆశాను అడగండి.', 'मैप्स में पास कोई अस्पताल नहीं मिला। 108 पर कॉल करें या आशा से पूछें।')}</T> : null}
      {list.map((p) => (
        <View key={p.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.line, gap: 4 }}>
          <Row>
            <T v="small" w="semi" style={{ flex: 1 }}>{p.name}</T>
            <Tag text={tr(...TYPE_LABEL[p.type])} tone={p.type === 'other' ? 'muted' : 'info'} />
          </Row>
          <T v="caption" muted>{`${(p.dist / 1000).toFixed(1)} km · ${p.verified ? tr('verified', 'ధృవీకరించారు', 'सत्यापित') : tr('not verified', 'ధృవీకరించలేదు', 'सत्यापित नहीं')}${p.type !== 'other' ? ` · ${tr('type from the name', 'రకం పేరు నుండి', 'प्रकार नाम से')}` : ''}`}</T>
          <Row>
            <Button small kind="soft" icon="map" title={tr('Directions', 'దారి', 'रास्ता')} onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`)} />
            {p.phone ? <Button small kind="soft" icon="phone.fill" title={p.phone} onPress={() => Linking.openURL(`tel:${p.phone}`)} /> : null}
          </Row>
        </View>
      ))}
      {list.length ? <T v="caption" muted>{`${tr('Source', 'మూలం', 'स्रोत')}: ${near.attribution ?? near.from}${when ? ` · ${tr('updated', 'నవీకరణ', 'अपडेट')} ${when}` : ''} · ${tr('No ratings are shown: there is no reliable source for them.', 'రేటింగ్‌లు చూపడం లేదు: నమ్మదగిన మూలం లేదు.', 'रेटिंग नहीं दिखाते: कोई भरोसेमंद स्रोत नहीं।')}`}</T> : null}
      {fix ? <Button small kind="ghost" title={tr('Refresh', 'రిఫ్రెష్', 'रिफ़्रेश')} onPress={near.refresh} /> : null}
    </Card>
  );
}

export function Under5Guide() {
  const { tr, lang } = useT();
  const [open, setOpen] = useState<string | null>('danger');
  const L = lang as 'en' | 'te' | 'hi';
  return (
    <Card>
      <T w="bold">{tr('Under-5 care guide', '5 ఏళ్ళలోపు పిల్లల సంరక్షణ', '5 साल से छोटे बच्चों की देखभाल')}</T>
      {UNDER5_GUIDE.map((s) => (
        <View key={s.id} style={{ gap: 4 }}>
          <Button small kind={open === s.id ? 'primary' : 'soft'} title={s.title[L]} onPress={() => setOpen(open === s.id ? null : s.id)} />
          {open === s.id ? s.points.map((p, i) => <T key={i} v="small">{`• ${p[L]}`}</T>) : null}
        </View>
      ))}
      <T v="caption" muted>{UNDER5_SOURCE[L]}</T>
    </Card>
  );
}

/** "The health worker gave me another date": she types the new date; the app never invents a catch-up plan. */
export function Reschedule({ current, onSave }: { current: string; onSave: (iso: string | null) => void }) {
  const { tr } = useT();
  const { c } = useTheme();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(current);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime());
  if (!edit) return <Button small kind="ghost" title={tr('Health worker gave another date', 'వేరే తేదీ ఇచ్చారు', 'दूसरी तारीख़ मिली')} onPress={() => setEdit(true)} />;
  return (
    <Row>
      <TextInput importantForAutofill="no" autoComplete="off" value={v} onChangeText={setV} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={{ flex: 1, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: ok ? c.line : c.warning, paddingHorizontal: 10, color: c.ink }} accessibilityLabel="New date" />
      <Button small title={tr('Save', 'సేవ్', 'सहेजें')} disabled={!ok} onPress={() => { onSave(v); setEdit(false); }} />
      <Button small kind="ghost" title={tr('Clear', 'తీసివేయి', 'हटाएँ')} onPress={() => { onSave(null); setEdit(false); }} />
    </Row>
  );
}
