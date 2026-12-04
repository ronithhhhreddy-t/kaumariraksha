// Report an Incident: an anonymous note about a place (what, when, how serious). It is saved on this phone and
// feeds her own Safe Map; it is not published anywhere and holds no name or number.
import { useEffect, useState } from 'react';
import { TextInput, Alert } from 'react-native';
import { data, type Fix } from '@mother/core';
import { Card, T, Row, Button } from '../../../src/ui';
import { Page, Line, Pill, Note, Divider } from '../../../src/nav/kit';
import { useStore, update, uid } from '../../../src/state/store';
import { currentFix } from '../../../src/platform/location';
import { useT, useTheme, radii } from '../../../src/theme';

export default function Report() {
  const { tr, L } = useT();
  const { c } = useTheme();
  const mine = useStore((x) => x.reports);
  const [cat, setCat] = useState<string>('harassment');
  const [when, setWhen] = useState<'now' | 'earlier'>('now');
  const [sev, setSev] = useState(2);
  const [note, setNote] = useState('');
  const [fix, setFix] = useState<Fix | null>(null);
  useEffect(() => { currentFix(5000).then(setFix).catch(() => {}); }, []);
  const cats = data.CATEGORIES as Record<string, { en: string; te: string; hi: string }>;
  const save = () => {
    if (!fix) { Alert.alert(tr('No location yet', 'స్థానం ఇంకా రాలేదు', 'अभी स्थान नहीं'), tr('Wait a moment, or allow location.', 'కొద్దిసేపు ఆగండి లేదా లొకేషన్ అనుమతించండి.', 'थोड़ा रुकें या लोकेशन की अनुमति दें।')); return; }
    const clean = note.replace(/\+?\d[\d\s-]{7,}\d/g, '[number removed]').slice(0, 280);
    update((s) => ({ reports: [{ id: uid('r_'), lat: fix.lat, lng: fix.lng, category: cat, severity: sev, createdAt: Date.now(), note: clean, when }, ...s.reports].slice(0, 200) }), { now: true });
    setNote('');
    Alert.alert(tr('Saved', 'సేవ్ అయింది', 'सेव हुआ'), tr('Your report is on your Safe Map. It is not shared with anyone.', 'మీ నివేదిక మీ సేఫ్ మ్యాప్‌లో ఉంది. ఎవరితోనూ పంచుకోలేదు.', 'आपकी रिपोर्ट आपके सेफ़ मैप पर है। किसी से साझा नहीं की गई।'));
  };
  return (
    <Page title={tr('Report an Incident', 'సంఘటన నివేదించండి', 'घटना की रिपोर्ट')} intro={tr('If you are in danger now, use SOS instead.', 'ఇప్పుడు ప్రమాదంలో ఉంటే SOS వాడండి.', 'अभी खतरे में हैं तो SOS दबाएँ।')}>
      <Card>
        <T w="bold">{tr('What happened', 'ఏమి జరిగింది', 'क्या हुआ')}</T>
        <Row style={{ flexWrap: 'wrap' }}>{Object.keys(cats).map((k) => <Button key={k} small kind={cat === k ? 'primary' : 'soft'} title={L(cats[k])} onPress={() => setCat(k)} />)}</Row>
        <T w="bold">{tr('When', 'ఎప్పుడు', 'कब')}</T>
        <Row><Button small kind={when === 'now' ? 'primary' : 'soft'} title={tr('Just now', 'ఇప్పుడే', 'अभी')} onPress={() => setWhen('now')} style={{ flex: 1 }} /><Button small kind={when === 'earlier' ? 'primary' : 'soft'} title={tr('Earlier', 'ఇంతకు ముందు', 'पहले')} onPress={() => setWhen('earlier')} style={{ flex: 1 }} /></Row>
        <T w="bold">{tr('How serious', 'ఎంత తీవ్రం', 'कितना गंभीर')}</T>
        <Row>{[1, 2, 3].map((n) => <Button key={n} small kind={sev === n ? 'primary' : 'soft'} title={[tr('Uneasy', 'అసౌకర్యం', 'असहज'), tr('Serious', 'తీవ్రం', 'गंभीर'), tr('Very serious', 'చాలా తీవ్రం', 'बहुत गंभीर')][n - 1]} onPress={() => setSev(n)} style={{ flex: 1 }} />)}</Row>
        <TextInput value={note} onChangeText={setNote} multiline maxLength={280} placeholder={tr('Optional note — no names or numbers', 'ఐచ్ఛిక గమనిక — పేర్లు, నంబర్లు వద్దు', 'वैकल्पिक नोट — नाम या नंबर नहीं')} placeholderTextColor={c.muted}
          style={{ minHeight: 70, backgroundColor: c.surface2, borderRadius: radii.md, padding: 12, color: c.ink, fontSize: 15, textAlignVertical: 'top' }} accessibilityLabel="Note" />
        <Row><Pill tone={fix ? (fix.demo ? 'warn' : 'ok') : 'muted'} text={fix ? (fix.demo ? tr('Demo location', 'డెమో స్థానం', 'डेमो स्थान') : `±${Math.round(fix.acc ?? 0)} m`) : tr('Locating…', 'స్థానం…', 'स्थान…')} /></Row>
        <Button title={tr('Save report', 'నివేదిక సేవ్', 'रिपोर्ट सेव करें')} icon="checkmark" onPress={save} />
      </Card>
      {mine.length ? (
        <Card>
          <T w="bold">{tr('Your reports', 'మీ నివేదికలు', 'आपकी रिपोर्ट')} ({mine.length})</T>
          {mine.slice(0, 10).map((r, i) => (
            <Row key={r.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>{i ? <Divider /> : null}
              <Line icon="mappin.and.ellipse" title={L(cats[r.category] ?? { en: r.category, te: r.category, hi: r.category })} sub={`${new Date(r.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${r.note ? ` · ${r.note}` : ''}`}
                right={<Button small kind="ghost" title={tr('Delete', 'తొలగించు', 'हटाएँ')} onPress={() => update((s) => ({ reports: s.reports.filter((x) => x.id !== r.id) }), { now: true })} />} />
            </Row>
          ))}
        </Card>
      ) : null}
      <Note text={tr('Reports stay on this phone and only colour your own Safe Map. Sharing anonymous reports with others needs the server and moderation, which are not live yet.', 'నివేదికలు ఈ ఫోన్‌లోనే ఉంటాయి. ఇతరులతో పంచుకోవడానికి సర్వర్ అవసరం — ఇంకా అందుబాటులో లేదు.', 'रिपोर्ट इसी फ़ोन पर रहती हैं। दूसरों से साझा करने के लिए सर्वर चाहिए — अभी चालू नहीं।')} />
    </Page>
  );
}
