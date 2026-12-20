// Offline voice packs (speech-to-text, text-to-speech, voice-activity models) and the HONEST language matrix.
// Model weights are never in the repo or the app bundle: a pack is downloaded on demand (Wi-Fi only, size shown
// first, resumable, SHA-256 checked, versioned, deletable, one active pack per language+kind).
// A language is labelled "offline voice" ONLY when both listening (ASR) and speaking (TTS) work without internet.
// Catalogue rule: a pack is offered only after its licence allows a closed, free app AND it was tested on a phone.
// Today no Telugu/Hindi pack passes both, so VOICE_PACKS is empty and the candidates below say why.
import { sha256 } from '@noble/hashes/sha2.js';

/** Incremental SHA-256 for checking a large downloaded pack in slices. */
export const newSha256 = () => sha256.create();

export type VoiceLang = 'en' | 'te' | 'hi';
export type PackKind = 'asr' | 'tts' | 'vad';
export interface VoicePack {
  id: string; version: number; lang: VoiceLang | '*'; kind: PackKind; engine: 'sherpa-onnx';
  url: string; bytes: number; sha256: string; licence: string; source: string;
}
export const MAX_PACK_BYTES = 600 * 1048576;

/** Packs the app may offer. Empty on purpose until a pack passes licence review + an on-phone test. */
export const VOICE_PACKS: VoicePack[] = [];

/** Evaluated 16 Dec 2026 (sources in docs/OFFLINE_INDIC_VOICE_TEST_REPORT.md). Not offered. */
export const VOICE_PACK_CANDIDATES: { name: string; kind: PackKind; langs: VoiceLang[]; licence: string; size: string; verdict: 'rejected' | 'pending'; why: string }[] = [
  { name: 'sherpa-onnx runtime (k2-fsa)', kind: 'asr', langs: ['en', 'te', 'hi'], licence: 'Apache-2.0', size: 'runtime + onnxruntime, ~15–30 MB per platform (not measured)', verdict: 'pending', why: 'Primary choice. Native library not yet built into the app; needs an iOS xcframework and an Android AAR.' },
  { name: 'AI4Bharat IndicConformer (te, hi; hybrid CTC-RNNT large)', kind: 'asr', langs: ['te', 'hi'], licence: 'MIT (model card)', size: '~120M parameters; ~138 MB reported for Telugu (third-party figure)', verdict: 'pending', why: 'Licence fits. Hugging Face download is gated (log-in) and it is a NeMo checkpoint: needs an ONNX export for sherpa-onnx and a word-error-rate test on consented Telugu/Hindi speech.' },
  { name: 'whisper.cpp tiny / base / small', kind: 'asr', langs: ['en', 'te', 'hi'], licence: 'MIT', size: '75 MB / 142 MB / 466 MB', verdict: 'pending', why: 'Licence fits. Small Whisper models are known to be weak for Telugu; small is too heavy for low-end phones. Needs measuring.' },
  { name: 'Silero VAD', kind: 'vad', langs: ['en', 'te', 'hi'], licence: 'MIT (upstream; one PyPI page shows CC-BY-NC — check the release LICENSE)', size: '~2.3 MB ONNX', verdict: 'pending', why: 'Small and language-independent; licence to be confirmed against the exact release file.' },
  { name: 'AI4Bharat Indic-TTS (FastPitch + HiFi-GAN)', kind: 'tts', langs: ['te', 'hi'], licence: 'MIT per secondary sources; HS variant shows CC-BY-4.0', size: 'not measured', verdict: 'pending', why: 'Would give a Telugu voice where the phone has none. Licence must be read in the exact checkpoint release; needs ONNX export.' },
  { name: 'Meta MMS-TTS (mms-tts-tel, mms-tts-hin) incl. sherpa-onnx vits-mms', kind: 'tts', langs: ['te', 'hi'], licence: 'CC-BY-NC-4.0', size: '~30–40 MB each (not measured)', verdict: 'rejected', why: 'Non-commercial licence.' },
  { name: 'Piper (piper1-gpl) and its Hindi voices', kind: 'tts', langs: ['hi'], licence: 'GPL-3.0 engine; voices vary', size: '~60 MB per medium voice (not measured)', verdict: 'rejected', why: 'Copyleft engine in a closed app; no legal review.' },
];

export function validatePack(p: VoicePack): string | null {
  if (!/^[a-z0-9-]{3,48}$/.test(p.id)) return 'id';
  if (!Number.isInteger(p.version) || p.version < 1) return 'version';
  if (!/^https:\/\//.test(p.url)) return 'url';
  if (!/^[0-9a-f]{64}$/.test(p.sha256)) return 'sha256';
  if (!(p.bytes > 0 && p.bytes <= MAX_PACK_BYTES)) return 'size';
  if (!p.licence || /\bNC\b|non-?commercial|GPL/i.test(p.licence)) return 'licence';
  return null;
}

export type DownloadGate = 'ok' | 'wifi_required' | 'no_space' | 'invalid';
/** Before a download starts: Wi-Fi only, and room for the pack plus 200 MB left for her recordings. */
export function canDownload(p: VoicePack, env: { wifi: boolean; freeBytes: number }): DownloadGate {
  if (validatePack(p)) return 'invalid';
  if (!env.wifi) return 'wifi_required';
  if (env.freeBytes < p.bytes + 200 * 1048576) return 'no_space';
  return 'ok';
}

/** Where a paused download continues (HTTP Range). A partial file larger than the pack is corrupt: start over. */
export const resumeOffset = (p: VoicePack, partialBytes: number) => (partialBytes > 0 && partialBytes < p.bytes ? partialBytes : 0);

export interface InstalledPack { id: string; version: number; lang: VoiceLang | '*'; kind: PackKind; verified: boolean }

/** Switch: the pack used for a language+kind — her choice if installed and verified, else the newest verified. */
export function activePack(installed: InstalledPack[], lang: VoiceLang, kind: PackKind, chosen?: string): InstalledPack | null {
  const ok = installed.filter((x) => x.verified && x.kind === kind && (x.lang === lang || x.lang === '*'));
  return ok.find((x) => x.id === chosen) ?? ok.sort((a, b) => b.version - a.version)[0] ?? null;
}

export type AsrSupport = 'offline_pack' | 'os_on_device' | 'os_needs_internet' | 'none';
export type TtsSupport = 'offline_pack' | 'os_voice' | 'none';
export interface OsVoice { asrOnDevice: boolean; asrServer: boolean; ttsVoice: boolean }
export interface MatrixRow { lang: VoiceLang; asr: AsrSupport; tts: TtsSupport; offlineVoice: boolean; label: 'offline_voice' | 'offline_listen_only' | 'offline_speak_only' | 'needs_internet' | 'not_available' }

/** One row per language. `runtime` = an offline engine is built into this app (false today). */
export function languageMatrix(installed: InstalledPack[], os: Record<VoiceLang, OsVoice>, runtime: boolean): MatrixRow[] {
  return (['en', 'te', 'hi'] as VoiceLang[]).map((lang) => {
    const o = os[lang];
    const asr: AsrSupport = runtime && activePack(installed, lang, 'asr') ? 'offline_pack' : o.asrOnDevice ? 'os_on_device' : o.asrServer ? 'os_needs_internet' : 'none';
    const tts: TtsSupport = runtime && activePack(installed, lang, 'tts') ? 'offline_pack' : o.ttsVoice ? 'os_voice' : 'none'; // OS voices run on the phone
    const listen = asr === 'offline_pack' || asr === 'os_on_device', speak = tts !== 'none';
    const label = listen && speak ? 'offline_voice' : listen ? 'offline_listen_only' : speak ? 'offline_speak_only' : asr === 'os_needs_internet' ? 'needs_internet' : 'not_available';
    return { lang, asr, tts, offlineVoice: listen && speak, label };
  });
}
