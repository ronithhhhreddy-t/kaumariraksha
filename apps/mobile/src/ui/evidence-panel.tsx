// The server copy of one recording, as it really is: status, size, an end-to-end integrity check, sharing with a
// trusted contact for a limited time, who opened it, revoke, delete. Every call goes through her session and RLS;
// nothing here gives anyone else (staff included) a way in.
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { T, Row, Button, Tag } from './index';
import { useT } from '../theme';
import type { VaultItem } from '../state/store';
import { currentSession } from '../platform/auth';
import { cloudRow, verifyCloud, shareableContacts, shareCloud, sharesOf, revokeShare, accessLog, deleteCloud,
  type CloudRow, type Share, type AccessEntry, type Contact } from '../platform/evidence-backup';

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
// the server writes share ends as "until YYYY-MM-DD HH:MI" in UTC: show them in the phone's time like everything else
const localDetail = (d: string) => { const m = /^until (\d{4}-\d\d-\d\d) (\d\d:\d\d)$/.exec(d); return m ? `until ${when(`${m[1]}T${m[2]}:00Z`)}` : d; };
const ACTION: Record<string, [string, string, string]> = {
  upload_started: ['Upload started', 'అప్‌లోడ్ మొదలైంది', 'अपलोड शुरू'], upload_completed: ['Upload finished', 'అప్‌లోడ్ పూర్తైంది', 'अपलोड पूरा'],
  download: ['Opened', 'తెరిచారు', 'खोला गया'], share: ['Shared', 'పంచుకున్నారు', 'साझा किया'], revoke: ['Sharing ended', 'పంచుకోవడం ఆపారు', 'साझा बंद'], delete: ['Deleted', 'తొలగించారు', 'हटाया गया'],
};

export function EvidencePanel({ v }: { v: VaultItem }) {
  const { tr } = useT();
  const id = v.cloud!.id;
  const [row, setRow] = useState<CloudRow | null>(null);
  const [shares, setShares] = useState<Share[]>([]);
  const [log, setLog] = useState<AccessEntry[] | null>(null);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [names, setNames] = useState<Contact[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    try { setRow(await cloudRow(id)); setShares(await sharesOf(id)); if (!names.length) setNames(await shareableContacts().catch(() => [])); }
    catch (e) { setMsg({ ok: false, text: tr(`Could not reach your account (${(e as Error).message})`, 'ఖాతాను చేరలేకపోయాం', 'खाते तक नहीं पहुँच सके') }); }
  }, [id]);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (what: string, f: () => Promise<void>) => {
    setBusy(what); setMsg(null);
    try { await f(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null); refresh();
  };
  const verify = () => run('verify', async () => {
    const r = await verifyCloud(v);
    setMsg(r.ok ? { ok: true, text: tr('Checked: every part downloaded, decrypted on this phone and matches the original SHA-256', 'తనిఖీ అయింది: అసలు SHA-256తో సరిపోలింది', 'जाँचा गया: मूल SHA-256 से मेल खाता है') }
      : { ok: false, text: tr(`Check failed: ${r.why}`, `తనిఖీ విఫలం: ${r.why}`, `जाँच विफल: ${r.why}`) });
  });
  const share = (c: Contact, hours: number) => run('share', async () => {
    await shareCloud(v, c.userId, hours); setContacts(null);
    setMsg({ ok: true, text: tr(`Shared with ${c.name} until ${when(new Date(Date.now() + hours * 3600_000).toISOString())}`, `${c.name}తో పంచుకున్నారు`, `${c.name} के साथ साझा किया`) });
  });
  const del = () => Alert.alert(tr('Delete the copy in your account?', 'మీ ఖాతాలోని కాపీని తొలగించాలా?', 'खाते की कॉपी हटाएँ?'),
    tr('Everyone loses access at once. The recording on this phone stays. This cannot be undone.', 'అందరికీ యాక్సెస్ వెంటనే ఆగిపోతుంది. ఫోన్‌లోని రికార్డింగ్ ఉంటుంది.', 'सबकी पहुँच तुरंत बंद। फ़ोन की रिकॉर्डिंग रहेगी।'),
    [{ text: tr('Cancel', 'రద్దు', 'रद्द करें'), style: 'cancel' }, { text: tr('Delete', 'తొలగించు', 'हटाएँ'), style: 'destructive', onPress: () => run('delete', () => deleteCloud(v)) }]);

  const me = currentSession()?.user.id;
  const live = shares.filter((s) => !s.revoked_at && (!s.expires_at || Date.parse(s.expires_at) > Date.now()));
  const nameOf = (uid: string) => names.find((c) => c.userId === uid)?.name ?? tr('Trusted contact', 'విశ్వసనీయ వ్యక్తి', 'भरोसेमंद व्यक्ति');
  return (
    <View style={{ gap: 8 }} accessibilityLabel="Evidence in your account">
      <Row>
        <Tag text={row ? (row.status === 'complete' ? tr('In your account', 'మీ ఖాతాలో', 'खाते में') : row.status) : '…'} tone={row?.status === 'complete' ? 'ok' : 'warn'} icon="lock.fill" />
        {row ? <T v="caption" muted>{mb(row.size_bytes)} · {row.chunks_uploaded}/{row.chunk_count} {tr('parts', 'భాగాలు', 'भाग')}{row.completed_at ? ` · ${when(row.completed_at)}` : ''}</T> : null}
      </Row>
      <T v="caption" muted>{tr('Encrypted on this phone. The server, its staff and admins cannot open it.', 'ఈ ఫోన్‌లోనే ఎన్‌క్రిప్ట్ అయింది. సర్వర్, సిబ్బంది తెరవలేరు.', 'इसी फ़ोन पर एन्क्रिप्ट। सर्वर और स्टाफ़ नहीं खोल सकते।')}</T>
      {msg ? <T v="caption" color={msg.ok ? '#027a48' : '#b42318'}>{msg.text}</T> : null}
      {live.map((s) => (
        <Row key={s.id}>
          <T v="caption" style={{ flex: 1 }}>{tr(`Shared with ${nameOf(s.recipient_id)} until ${when(s.expires_at!)}`, `${nameOf(s.recipient_id)}తో ${when(s.expires_at!)} వరకు`, `${nameOf(s.recipient_id)} के साथ ${when(s.expires_at!)} तक`)}</T>
          <Button small kind="ghost" title={tr('Revoke', 'ఆపు', 'बंद करें')} disabled={busy !== null} onPress={() => run('revoke', () => revokeShare(s.id).then(() => {}))} />
        </Row>
      ))}
      <Row>
        <Button small kind="soft" icon="checkmark.shield" title={busy === 'verify' ? tr('Checking…', 'తనిఖీ…', 'जाँच…') : tr('Check integrity', 'సమగ్రత తనిఖీ', 'अखंडता जाँचें')} disabled={busy !== null || row?.status !== 'complete'} onPress={verify} />
        <Button small kind="soft" icon="person.2" title={tr('Share', 'పంచుకో', 'साझा करें')} disabled={busy !== null || row?.status !== 'complete'}
          onPress={() => run('contacts', async () => setContacts(await shareableContacts()))} />
      </Row>
      {contacts ? (contacts.length ? contacts.map((c) => (
        <Row key={c.userId}>
          <T v="caption" style={{ flex: 1 }}>{c.name}{c.hasKey ? '' : tr(' · has not opened the app on a phone yet', ' · ఇంకా యాప్ తెరవలేదు', ' · अभी ऐप नहीं खोला')}</T>
          <Button small kind="ghost" title={tr('24 h', '24 గం', '24 घं')} disabled={!c.hasKey || busy !== null} onPress={() => share(c, 24)} />
          <Button small kind="ghost" title={tr('7 days', '7 రోజులు', '7 दिन')} disabled={!c.hasKey || busy !== null} onPress={() => share(c, 168)} />
        </Row>
      )) : <T v="caption" muted>{tr('None of your trusted contacts has accepted an invitation with an app account yet.', 'మీ విశ్వసనీయ వ్యక్తులెవరూ ఇంకా ఆహ్వానం అంగీకరించలేదు.', 'किसी भरोसेमंद व्यक्ति ने अभी निमंत्रण स्वीकार नहीं किया।')}</T>) : null}
      <Row>
        <Button small kind="ghost" icon="clock" title={log ? tr('Hide history', 'చరిత్ర దాచు', 'इतिहास छिपाएँ') : tr('Access history', 'యాక్సెస్ చరిత్ర', 'पहुँच इतिहास')} disabled={busy !== null}
          onPress={() => (log ? setLog(null) : run('log', async () => setLog(await accessLog(id))))} />
        <Button small kind="ghost" icon="trash" title={tr('Delete copy', 'కాపీ తొలగించు', 'कॉपी हटाएँ')} disabled={busy !== null} onPress={del} />
      </Row>
      {log?.map((e, i) => (
        <T key={i} v="caption" muted>{when(e.at)} · {tr(...(ACTION[e.action] ?? [e.action, e.action, e.action]))}{e.actor_id ? ` · ${e.actor_id === me ? tr('you', 'మీరు', 'आप') : nameOf(e.actor_id)}` : ''}{e.detail ? ` · ${localDetail(e.detail)}` : ''}</T>
      ))}
    </View>
  );
}
