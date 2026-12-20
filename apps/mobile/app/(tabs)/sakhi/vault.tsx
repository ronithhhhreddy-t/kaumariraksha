// Vault: notes, the DV safety plan and SOS recordings — encrypted, each with SHA-256, time and place.
// Normal PIN derives the AES key (memory only). SOS PIN shows an empty vault and starts a silent SOS.
// Biometrics never open the vault. Tamper-evident dossier PDF with a BSA 2023 s.63 certificate template.
import { useState } from 'react';
import { TextInput, Share, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { crypto as C } from '@mother/core';
import { Screen, T, Card, Button, Row, Tag, Banner, Empty, ListRow } from '../../../src/ui';
import { PinPad } from '../../../src/ui/pinpad';
import { useStore, update, uid, getState, exportData } from '../../../src/state/store';
import { verifyPin, lockedSeconds } from '../../../src/state/pin-core';
import { trigger } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';
import { useSession, accountsAvailable } from '../../../src/platform/auth';
import { backupRecording, addTestRecording, testRecordingsAllowed } from '../../../src/platform/evidence-backup';
import { EvidencePanel } from '../../../src/ui/evidence-panel';
import type { VaultItem } from '../../../src/state/store';

/** Encrypted copy in her account: she starts it; progress, success and failure are shown as they really are. */
function CloudBackup({ v }: { v: VaultItem }) {
  const { tr } = useT();
  const signedIn = Boolean(useSession());
  if (!accountsAvailable() || !signedIn) return null;
  const st = v.cloud?.state;
  if (st === 'done') return <EvidencePanel v={v} />;
  if (st === 'uploading') return <T v="caption" muted>{tr(`Uploading encrypted copy… ${v.cloud!.done}/${v.cloud!.total}`, `ఎన్‌క్రిప్టెడ్ కాపీ అప్‌లోడ్… ${v.cloud!.done}/${v.cloud!.total}`, `एन्क्रिप्टेड कॉपी अपलोड… ${v.cloud!.done}/${v.cloud!.total}`)}</T>;
  return (
    <>
      {st === 'failed' ? <T v="caption" color="#b42318">{tr('Backup did not finish. Try again — finished parts are kept.', 'బ్యాకప్ పూర్తి కాలేదు. మళ్ళీ ప్రయత్నించండి.', 'बैकअप पूरा नहीं हुआ। फिर से कोशिश करें।')}</T> : null}
      <Button small kind="soft" icon="lock.fill" title={st === 'failed' ? tr('Resume backup', 'బ్యాకప్ కొనసాగించు', 'बैकअप जारी रखें') : tr('Back up encrypted copy', 'ఎన్‌క్రిప్టెడ్ కాపీ బ్యాకప్', 'एन्क्रिप्टेड कॉपी का बैकअप')}
        onPress={() => { backupRecording(v).catch(() => {}); }} />
    </>
  );
}

let sessionKey: Uint8Array | null = null;
let decoy = false;

export default function Vault() {
  const { tr, t } = useT();
  const { c } = useTheme();
  const items = useStore((s) => s.vault);
  const hasPin = useStore((s) => Boolean(s.pins.real));
  const [open, setOpen] = useState(Boolean(sessionKey) || decoy);
  const [msg, setMsg] = useState<string | null>(null);
  // Sakhi can hand over a safety plan or a note to save; it is only saved after the PIN and her tap on Save.
  const handed = useLocalSearchParams<{ note?: string; plan?: string; journal?: string }>();
  const [note, setNote] = useState(handed.note ?? '');
  const [plan, setPlan] = useState(handed.plan === '1');
  const [read, setRead] = useState<Record<string, string>>({});

  const unlock = async (pin: string) => {
    const r = await verifyPin(pin);
    if (r === 'real') { const s = getState(); sessionKey = await C.keyFromPinRecord(pin, s.pins.real!); decoy = false; setMsg(null); setOpen(true); }
    else if (r === 'duress') { decoy = true; setOpen(true); trigger('duress-pin', { silent: true }); }
    else setMsg(r === 'locked' ? t('tooManyTries', { s: lockedSeconds() }) : t('wrongPin'));
  };
  if (!hasPin) return <Screen><Stack.Screen options={{ title: 'Vault', headerLargeTitle: false }} /><Empty icon="lock" title={tr('Set your PINs first', 'ముందు PINలు సెట్ చేయండి', 'पहले PIN सेट करें')} sub={tr('Settings → PINs', 'సెట్టింగ్స్ → PINలు', 'सेटिंग्स → PIN')} /></Screen>;
  if (!open) return <Screen><Stack.Screen options={{ title: 'Vault', headerLargeTitle: false }} /><PinPad title={t('enterPin')} message={msg} onSubmit={unlock} /></Screen>;
  const shown = decoy ? [] : items;
  const addNote = () => {
    if (!note.trim() || !sessionKey) return;
    const fix = getState().incident?.trail.at(-1);
    update((s) => ({ vault: [{ id: uid('v_'), kind: 'note', title: plan ? 'Safety plan' : note.slice(0, 40), createdAt: Date.now(), sha256: C.sha256Hex(note), enc: C.encryptJSON(sessionKey!, { text: note, plan }), lat: fix?.lat, lng: fix?.lng }, ...s.vault] }), { now: true });
    setNote('');
  };
  const dossier = async () => {
    const rows = shown.map((v) => `<tr><td>${new Date(v.createdAt).toLocaleString('en-IN')}</td><td>${v.kind}</td><td>${v.title.replace(/</g, '&lt;')}</td><td style="font-family:monospace;font-size:9px">${v.sha256}</td><td>${v.lat ? `${v.lat.toFixed(5)}, ${v.lng?.toFixed(5)}` : '—'}</td></tr>`).join('');
    const bundle = C.sha256Hex(shown.map((v) => v.sha256).join(''));
    const html = `<html><body style="font-family:-apple-system;padding:24px"><h2>MOTHER:001 evidence dossier</h2><p>Generated ${new Date().toLocaleString('en-IN')} on this phone. Bundle SHA-256: <code>${bundle}</code></p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Time</th><th>Type</th><th>Title</th><th>SHA-256</th><th>Location</th></tr>${rows}</table><h3>Certificate under Section 63, Bharatiya Sakshya Adhiniyam 2023 (template — needs lawyer review)</h3><p>I, ____________, state that the electronic records listed above were produced by the device ____________ in my lawful control; that the device was operating properly; that the information was entered in the ordinary course; and that the SHA-256 hash values identify each record. Signature: ________ Date: ________</p></body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Evidence dossier' });
  };
  return (
    <>
      <Stack.Screen options={{ title: 'Vault', headerLargeTitle: false, headerRight: () => <Button small kind="ghost" title={tr('Lock', 'లాక్', 'लॉक')} onPress={() => { sessionKey = null; decoy = false; setOpen(false); }} /> }} />
      <Screen>
        <Card>
          <Row><T w="bold" style={{ flex: 1 }}>{plan ? tr('DV safety plan', 'భద్రతా ప్రణాళిక', 'सुरक्षा योजना') : tr('New private note', 'కొత్త నోట్', 'नया नोट')}</T><Button small kind="soft" title={plan ? 'Note' : 'Safety plan'} onPress={() => setPlan(!plan)} /></Row>
          <TextInput value={note} onChangeText={setNote} multiline placeholder={plan ? tr('Safe place to go, who to call, documents to take, a code word with a neighbour…', 'ఎక్కడికి వెళ్ళాలి, ఎవరికి ఫోన్ చేయాలి…', 'कहाँ जाना है, किसे फ़ोन करना है…') : tr('Write what happened, with dates', 'ఏం జరిగిందో తేదీలతో రాయండి', 'क्या हुआ, तारीख़ों के साथ लिखें')} placeholderTextColor={c.muted} style={{ minHeight: 90, backgroundColor: c.surface2, color: c.ink, borderRadius: 14, padding: 12, fontSize: 16, textAlignVertical: 'top' }} />
          <Button title={t('save')} icon="lock.fill" onPress={addNote} disabled={!note.trim()} />
        </Card>
        {shown.length ? shown.map((v) => (
          <Card key={v.id}>
            <Row><Tag text={v.kind} tone={v.kind === 'recording' ? 'bad' : 'info'} /><T v="caption" muted>{new Date(v.createdAt).toLocaleString('en-IN')}</T></Row>
            <T w="semi">{v.title}</T>
            <T v="caption" muted style={{ fontFamily: 'Menlo' }}>SHA-256 {v.sha256.slice(0, 24)}…</T>
            {v.kind === 'recording' && v.file ? <CloudBackup v={v} /> : null}
            {v.kind === 'note' && v.enc && sessionKey ? (read[v.id] ? <T v="small">{read[v.id]}</T> : <Button small kind="soft" title={tr('Show', 'చూపు', 'दिखाएँ')} onPress={() => { try { setRead({ ...read, [v.id]: C.decryptJSON<{ text: string }>(sessionKey!, v.enc!).text }); } catch { setRead({ ...read, [v.id]: '(cannot decrypt)' }); } }} />) : null}
          </Card>
        )) : <Empty icon="lock.shield" title={tr('Vault is empty', 'వాల్ట్ ఖాళీగా ఉంది', 'वॉल्ट खाली है')} />}
        <Row><Button title={tr('Dossier PDF', 'డోసియర్ PDF', 'डोज़ियर PDF')} icon="doc.richtext" kind="soft" onPress={dossier} /><Button title={tr('Encrypted export', 'ఎన్‌క్రిప్టెడ్ ఎగుమతి', 'एन्क्रिप्टेड निर्यात')} kind="ghost" onPress={() => sessionKey && Share.share({ message: JSON.stringify(C.encryptJSON(sessionKey, exportData())) })} /></Row>
        {msg && open ? <Banner tone="warn" text={msg} /> : null}
        {testRecordingsAllowed() && !decoy ? <Button small kind="ghost" title="Add generated TEST recording (staging build only)" onPress={() => { setMsg(null); addTestRecording().catch((e) => setMsg(String((e as Error).message ?? e))); }} /> : null}
        <Banner tone="info" text={tr('Auto-locks after 60 s in the background. Flip the phone face-down to close it instantly (with a disguise on).', '60 సెకన్ల తర్వాత లాక్ అవుతుంది.', '60 सेकंड बाद लॉक हो जाता है।')} />
        <View />
      </Screen>
    </>
  );
}
