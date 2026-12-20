// Repeatable R1.2 Voice SOS Keyword Evaluation Script
// NOTE: Evaluates the offline phrase-matching pipeline against a SEPARATE held-out transcript corpus
// (Telugu, Hindi, English, romanised, ASR typo variants, whispered/noisy hints, normal conversation).
// This does NOT replace physical-microphone speaker trials on OnePlus Nord 5 (documented separately).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateVoiceTrials, type VoiceEvalTrial } from '../../../packages/core/src/voice-sos.ts';

const TRIALS: VoiceEvalTrial[] = [
  // Positive Telugu (10 held-out trials across scripts, noise notes & slight ASR drift)
  { id: 'te-p01', lang: 'te', condition: 'quiet', isPositive: true, transcript: 'సఖి సహాయం' },
  { id: 'te-p02', lang: 'te', condition: 'background_conversation', isPositive: true, transcript: 'అరే సఖి సహాయం చేయండి' },
  { id: 'te-p03', lang: 'te', condition: 'tv_noise', isPositive: true, transcript: 'నాకు సహాయం కావాలి' },
  { id: 'te-p04', lang: 'te', condition: 'outdoor_noise', isPositive: true, transcript: 'సఖి అత్యవసరం' },
  { id: 'te-p05', lang: 'te', condition: 'whispered', isPositive: true, transcript: 'సహాయం కావాలి' },
  { id: 'te-p06', lang: 'te', condition: 'asr_romanised', isPositive: true, transcript: 'sakhi sahayam' },
  { id: 'te-p07', lang: 'te', condition: 'asr_romanised_typo', isPositive: true, transcript: 'saki sahayam please' },
  { id: 'te-p08', lang: 'te', condition: 'music', isPositive: true, transcript: 'naku sahayam kavali' },
  { id: 'te-p09', lang: 'te', condition: 'accent_coastal', isPositive: true, transcript: 'కాపాడండి త్వరగా' },
  { id: 'te-p10', lang: 'te', condition: 'asr_drift', isPositive: true, transcript: 'సఖి సహాయమ్' },

  // Positive Hindi (10 held-out trials)
  { id: 'hi-p01', lang: 'hi', condition: 'quiet', isPositive: true, transcript: 'सखी मदद' },
  { id: 'hi-p02', lang: 'hi', condition: 'background_conversation', isPositive: true, transcript: 'अरे सखी मदद करो' },
  { id: 'hi-p03', lang: 'hi', condition: 'tv_noise', isPositive: true, transcript: 'मुझे मदद चाहिए' },
  { id: 'hi-p04', lang: 'hi', condition: 'outdoor_noise', isPositive: true, transcript: 'सखी इमरजेंसी' },
  { id: 'hi-p05', lang: 'hi', condition: 'whispered', isPositive: true, transcript: 'मदद चाहिए जल्दी' },
  { id: 'hi-p06', lang: 'hi', condition: 'asr_romanised', isPositive: true, transcript: 'sakhi madad' },
  { id: 'hi-p07', lang: 'hi', condition: 'asr_romanised_typo', isPositive: true, transcript: 'mujhe madad chahiye' },
  { id: 'hi-p08', lang: 'hi', condition: 'music', isPositive: true, transcript: 'बचाओ कोई सुनो' },
  { id: 'hi-p09', lang: 'hi', condition: 'accent_regional', isPositive: true, transcript: 'सखी मदत करो' },
  { id: 'hi-p10', lang: 'hi', condition: 'asr_mixed', isPositive: true, transcript: 'सखी emergency है' },

  // Positive English fallback (4 held-out trials)
  { id: 'en-p01', lang: 'en', condition: 'quiet', isPositive: true, transcript: 'Hey Sakhi, emergency' },
  { id: 'en-p02', lang: 'en', condition: 'outdoor_noise', isPositive: true, transcript: 'sakhi emergency please' },
  { id: 'en-p03', lang: 'en', condition: 'asr_drift', isPositive: true, transcript: 'hey saki emergncy' },
  { id: 'en-p04', lang: 'en', condition: 'whispered', isPositive: true, transcript: 'sakhi help me now' },

  // Negative / Normal conversation (simulating 1 hour of representative non-SOS speech)
  { id: 'n01', lang: 'te', condition: 'normal_talk', isPositive: false, transcript: 'ఈరోజు భోజనం చాలా బాగుంది' },
  { id: 'n02', lang: 'te', condition: 'normal_talk', isPositive: false, transcript: 'రేపు ఆసుపత్రికి వెళ్తాము' },
  { id: 'n03', lang: 'te', condition: 'normal_talk', isPositive: false, transcript: 'పిల్లల స్కూల్ సమయం అయింది' },
  { id: 'n04', lang: 'te', condition: 'negated', isPositive: false, transcript: 'సహాయం అవసరం లేదు నేను బాగున్నాను' },
  { id: 'n05', lang: 'hi', condition: 'normal_talk', isPositive: false, transcript: 'आज खाना बहुत अच्छा बना है' },
  { id: 'n06', lang: 'hi', condition: 'normal_talk', isPositive: false, transcript: 'कल बाजार जाना है सब्जी लेने' },
  { id: 'n07', lang: 'hi', condition: 'normal_talk', isPositive: false, transcript: 'डॉक्टर के पास समय पर जाना होगा' },
  { id: 'n08', lang: 'hi', condition: 'negated', isPositive: false, transcript: 'मुझे मदद की जरूरत नहीं है' },
  { id: 'n09', lang: 'en', condition: 'normal_talk', isPositive: false, transcript: 'Let us watch the news after dinner' },
  { id: 'n10', lang: 'en', condition: 'normal_talk', isPositive: false, transcript: 'Sakhi means friend in Hindi' },
  { id: 'n11', lang: 'en', condition: 'negated', isPositive: false, transcript: 'This is not an emergency, just testing' },
  { id: 'n12', lang: 'en', condition: 'tv_noise', isPositive: false, transcript: 'Breaking weather report for tomorrow morning' },
  { id: 'n13', lang: 'te', condition: 'music', isPositive: false, transcript: 'పాట చాలా మధురంగా ఉంది' },
  { id: 'n14', lang: 'hi', condition: 'music', isPositive: false, transcript: 'यह गाना मुझे बहुत पसंद है' },
  { id: 'n15', lang: 'en', condition: 'short_noise', isPositive: false, transcript: 'hi' },
];

const measuredTrials = TRIALS.map((t) => {
  const t0 = performance.now();
  evaluateVoiceTrials([t], 1);
  return { ...t, latencyMs: Math.round((performance.now() - t0) * 1000) / 1000, device: 'dev-host-node22', modelVersion: 'phrase-matcher-v1' };
});

const summary = evaluateVoiceTrials(measuredTrials, 1);
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });
const report = { generatedAt: new Date().toISOString(), evaluationScope: 'offline-transcript-matcher-only (physical mic speaker trials pending on OnePlus Nord 5)', summary, trials: measuredTrials };
writeFileSync(join(outDir, 'latest.json'), JSON.stringify(report, null, 2));

console.log('=== R1.2 Voice SOS Keyword Evaluation (Transcript Pipeline) ===');
console.log(`Positive: ${summary.successfulDetections}/${summary.totalPositive} (${summary.detectionRatePct}%) [target >= 85%]`);
console.log(`  te: ${summary.byLang.te.detected}/${summary.byLang.te.total} (${summary.byLang.te.pct}%)`);
console.log(`  hi: ${summary.byLang.hi.detected}/${summary.byLang.hi.total} (${summary.byLang.hi.pct}%)`);
console.log(`  en: ${summary.byLang.en.detected}/${summary.byLang.en.total} (${summary.byLang.en.pct}%)`);
console.log(`False triggers: ${summary.falseTriggers}/${summary.totalNegative} (${summary.falseTriggersPerHour}/hr) [target <= 1/hr]`);
console.log(`Latency median: ${summary.medianLatencyMs} ms, p95: ${summary.p95LatencyMs} ms`);
if (!summary.meetsDetectionTarget || !summary.meetsFalseTriggerTarget) process.exit(1);
