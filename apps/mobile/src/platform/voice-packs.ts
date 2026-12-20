// Offline voice packs on the phone: download on demand (Wi-Fi only, size first), pause / resume, SHA-256 check,
// delete, switch. Rules live in @mother/core voicePacks. The catalogue (VOICE_PACKS) is empty until a Telugu/Hindi
// pack passes licence review and an on-phone test, and this build has no offline speech engine yet (RUNTIME=false),
// so nothing here is offered in the UI except the honest language matrix.
import * as FS from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import { crypto as C, voicePacks as V } from '@mother/core';

export const RUNTIME = false; // set true only when the sherpa-onnx native library is in the app and tested
const DIR = `${FS.documentDirectory}voice-packs/`;
const STATE = `${DIR}installed.json`;
const jobs = new Map<string, FS.DownloadResumable>();
type Saved = { installed: V.InstalledPack[]; chosen: Record<string, string>; paused: Record<string, string> };

async function load(): Promise<Saved> {
  try { return JSON.parse(await FS.readAsStringAsync(STATE)); } catch { return { installed: [], chosen: {}, paused: {} }; }
}
async function save(s: Saved) { await FS.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {}); await FS.writeAsStringAsync(STATE, JSON.stringify(s)); }
const fileOf = (p: V.VoicePack) => `${DIR}${p.id}-v${p.version}.bin`;

export const installedPacks = async () => (await load()).installed;

/** SHA-256 of a file in 1 MB slices (a pack can be hundreds of MB; never read whole into memory). */
async function fileSha256(uri: string, bytes: number): Promise<string> {
  const h = V.newSha256();
  for (let pos = 0; pos < bytes; pos += 1048576) {
    h.update(C.b64.to(await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64, position: pos, length: Math.min(1048576, bytes - pos) })));
  }
  return C.toHex(h.digest());
}

export async function downloadPack(p: V.VoicePack, onProgress: (done: number, total: number) => void): Promise<'installed' | 'paused' | V.DownloadGate | 'checksum_failed' | 'failed'> {
  const net = await Network.getNetworkStateAsync();
  const gate = V.canDownload(p, { wifi: net.type === Network.NetworkStateType.WIFI, freeBytes: await FS.getFreeDiskStorageAsync() });
  if (gate !== 'ok') return gate;
  await FS.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const s = await load();
  const job = FS.createDownloadResumable(p.url, fileOf(p), {}, (e) => onProgress(e.totalBytesWritten, p.bytes), s.paused[p.id]);
  jobs.set(p.id, job);
  try {
    const r = s.paused[p.id] ? await job.resumeAsync() : await job.downloadAsync();
    if (!r) return 'paused';
    const ok = r.status === 200 || r.status === 206;
    if (!ok) { await FS.deleteAsync(fileOf(p), { idempotent: true }); return 'failed'; }
    if ((await fileSha256(fileOf(p), p.bytes)) !== p.sha256) { await FS.deleteAsync(fileOf(p), { idempotent: true }); return 'checksum_failed'; }
    const next = await load();
    delete next.paused[p.id];
    next.installed = [...next.installed.filter((x) => x.id !== p.id), { id: p.id, version: p.version, lang: p.lang, kind: p.kind, verified: true }];
    await save(next);
    return 'installed';
  } catch { return 'failed'; } finally { jobs.delete(p.id); }
}

export async function pausePack(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  const snap = await job.pauseAsync();
  const s = await load();
  if (snap.resumeData) s.paused[id] = snap.resumeData;
  await save(s);
}

export async function deletePack(p: V.VoicePack) {
  await jobs.get(p.id)?.cancelAsync().catch(() => {});
  await FS.deleteAsync(fileOf(p), { idempotent: true });
  const s = await load();
  s.installed = s.installed.filter((x) => x.id !== p.id);
  delete s.paused[p.id];
  await save(s);
}

/** Switch the pack used for a language + kind (only verified packs can be chosen; core activePack enforces it). */
export async function choosePack(lang: V.VoiceLang, kind: V.PackKind, id: string) {
  const s = await load();
  s.chosen[`${lang}:${kind}`] = id;
  await save(s);
}
