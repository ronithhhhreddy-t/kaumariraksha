// What a recognised sentence means while the app is only listening (screen off, Safe Mode, fake call).
//   emergency  → the coordinator starts its 5-second countdown (source 'voice'); entering the PIN stops it
//   codeword   → her own secret sentence (source 'codeword', silent)
//   wake       → she called Sakhi: open a conversation, nothing else
//   none       → carry on listening
// Deterministic word rules only. A language model never decides this, and this file never starts anything itself.
// One ordinary word is weak evidence: "help" inside a long sentence ("help me with the homework") does nothing,
// while "help!", "help help" and "Sakhi, help" do. Phrases that only mean danger count anywhere.
import { detectVoiceSos, normalize, similarity } from './voice-match.ts';

export type Heard = { kind: 'none' } | { kind: 'wake'; rest: string } | { kind: 'emergency'; match: string } | { kind: 'codeword'; match: string };

// The recogniser writes her name in the script of the language it is listening in, and often mishears it.
const SAKHI = ['sakhi', 'saki', 'sakki', 'sakhee', 'sakhy', 'shakhi', 'saakhi', 'saqi', 'suki', 'సఖి', 'సఖీ', 'శకి', 'సాకి', 'సకి', 'సాఖి', 'सखी', 'सखि', 'साखी', 'साकी', 'सकी', 'शाखी'];
const CALL_WORDS = new Set(['hey', 'hi', 'hello', 'ok', 'okay', 'హే', 'హాయ్', 'హలో', 'ఓకే', 'हे', 'हाय', 'हैलो', 'हेलो', 'ओके']);
/** Said alone, said twice, or said to Sakhi. */
const SHORT = ['help', 'emergency', 'danger', 'police', 'sos', 'sahayam', 'madad', 'హెల్ప్', 'ఎమర్జెన్సీ', 'సహాయం', 'సాయం', 'ప్రమాదం', 'పోలీస్', 'అత్యవసరం', 'हेल्प', 'इमरजेंसी', 'मदद', 'खतरा', 'ख़तरा', 'पुलिस', 'सहायता'];
/** Only said in danger: counts anywhere in a sentence. English words are also written in Telugu / Hindi script. */
// Telugu list widened after ml/eval/telugu-kws found the Phase-2 phrase "నాకు సహాయం కావాలి" was heard word for word and
// still ignored. Colloquial spellings the recogniser writes (చెయ్యండి) are listed too.
const STRONG = ['హెల్ప్ మీ', 'సేవ్ మీ', 'నన్ను కాపాడండి', 'కాపాడండి', 'కాపాడు', 'రక్షించండి', 'నన్ను రక్షించండి', 'నన్ను వదలండి', 'నన్ను వదిలేయండి',
  'సహాయం చేయండి', 'సహాయం చెయ్యండి', 'నాకు సహాయం కావాలి', 'సహాయం కావాలి', 'సఖి సహాయం', 'సఖి అత్యవసరం', 'సఖి హెల్ప్',
  'हेल्प मी', 'सेव मी', 'मुझे बचाओ', 'मुझे बचा लो', 'बचाओ', 'बचाइए', 'मेरी मदद करो', 'मुझे मदद चाहिए', 'मदद चाहिए', 'सखी मदद', 'सखी इमरजेंसी', 'मुझे छोड़ दो', 'call the police', 'leave me alone', 'let me go', 'please save me', 'help me please',
  // distress said as a sentence, not a cry (Phase 2 list): heard in the fake call and Safe Mode
  'someone is following me', 'somebody is following me', 'he is following me', 'they are following me', 'i am in danger', 'im in danger', 'call for help', 'help me someone',
  'sahayam kavali', 'naku sahayam kavali', 'pramadamlo unnanu', 'nannu follow chestunnaru', 'follow chestunnaru', 'nannu kapadu',
  'ప్రమాదంలో ఉన్నాను', 'నేను ప్రమాదంలో ఉన్నాను', 'నన్ను ఫాలో చేస్తున్నారు', 'ఫాలో చేస్తున్నారు', 'నన్ను వెంబడిస్తున్నారు',
  'mujhe khatra hai', 'khatre mein hoon', 'khatre me hu', 'peecha kar raha hai', 'peecha kar rahi hai', 'pichha kar raha hai', 'madad karo', 'mujhe madad chahiye',
  'मुझे खतरा है', 'मुझे ख़तरा है', 'खतरे में हूँ', 'ख़तरे में हूँ', 'पीछा कर रहा है', 'पीछा कर रही है', 'पीछा कर रहे हैं'];
const FILLER = new Set(['please', 'plz', 'me', 'anyone', 'somebody', 'someone', 'now', 'ప్లీజ్', 'మీ', 'ఎవరైనా', 'నాకు', 'నన్ను', 'అమ్మా', 'అమ్మ', 'దయచేసి', 'అయ్యో', 'చెయ్యండి', 'బాబోయ్', 'प्लीज', 'प्लीज़', 'मी', 'कोई', 'मुझे', 'చేయండి', 'చేయి', 'కావాలి', 'करो', 'चाहिए']);
// "how do I call the police", "he said let me go to the shop" — asked about or reported, not shouted
const TALKING_ABOUT = /\b(how (do|to|can)|what (is|if)|said|says|told|song|movie|serial|film|homework)\b|(అన్నాడు|అన్నది|అని చెప్ప|సినిమా|సీరియల్|పాట|ఎలా|ఎక్కడ|స్టేషన్|హోంవర్క్|చేస్తావా|చేసి పెట్టు|కహాఁ|कहा|कहाँ|थाना|होमवर्क|बोला|गाना|फ़िल्म|फिल्म|सीरियल|कैसे)/i;

// Telugu yes/no questions end in -ా on the verb: కావాలా, చేస్తావా, ఉందా, వస్తారా
const TE_QUESTION = /[\u0C00-\u0C7F]+(ావా|ాలా|ుందా|ారా|ానా|ాడా|ిందా)(\s|$)/;

const isLatin = (w: string) => /^[a-z0-9]+$/.test(w);
const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && isLatin(a) === isLatin(b) && similarity(a, b) >= 0.8);
const isName = (w: string) => SAKHI.some((n) => w === normalize(n));
const shortWord = (w: string) => SHORT.find((k) => same(w, normalize(k)));

export function understandHeard(transcript: string, opts: { codeWord?: string; voice?: boolean } = {}): Heard {
  const t = normalize(transcript);
  if (!t) return { kind: 'none' };
  const hit = detectVoiceSos(transcript, opts.codeWord ?? '');
  if (hit?.kind === 'codeword') return { kind: 'codeword', match: hit.match };
  const words = t.split(' ');
  const nameAt = words.findIndex(isName);
  const emergencyOn = opts.voice !== false;
  if (emergencyOn) {
    const about = TALKING_ABOUT.test(transcript) && nameAt < 0;
    if (hit && !about) return { kind: 'emergency', match: hit.match };
    const strong = STRONG.find((p) => ` ${t} `.includes(` ${normalize(p)} `));
    if (strong && !about) return { kind: 'emergency', match: strong };
    const shorts = words.map(shortWord).filter(Boolean) as string[];
    const others = words.filter((w) => !shortWord(w) && !FILLER.has(w) && !isName(w) && !CALL_WORDS.has(w));
    if (shorts.length && !about && (nameAt >= 0 ? others.length <= 2 : others.length === 0 || (shorts.length >= 2 && others.length <= 2))) return { kind: 'emergency', match: shorts[0] };
  }
  // her name only wakes Sakhi at the start ("Sakhi …", "hey Sakhi …") or when it is nearly all she said
  if (nameAt >= 0 && (nameAt === 0 || words.slice(0, nameAt).every((w) => CALL_WORDS.has(w)) || words.length <= 3)) {
    const raw = transcript.normalize('NFKC').trim().split(/\s+/);
    return { kind: 'wake', rest: raw.slice(nameAt + 1).join(' ').replace(/^[,.!\s]+/, '') };
  }
  return { kind: 'none' };
}

/** Offline Telugu (Vosk, Android) hears each utterance twice: once restricted to the help-word grammar, which is
 *  robust in noise but drops every word it does not know, and once free-form, which keeps the sentence around the
 *  help word. The grammar proposes; the free-form transcript decides when it heard a real sentence.
 *  Measured in ml/eval/telugu-kws (synthetic voice only — see that report before quoting numbers). */
export function understandTeluguPair(grammarText: string, freeText: string, opts: { codeWord?: string } = {}): Heard {
  const free = understandHeard(freeText, opts);
  if (free.kind === 'emergency' || free.kind === 'codeword') return free;
  const g = understandHeard(grammarText, opts);
  if (g.kind !== 'emergency') return free.kind === 'wake' ? free : g.kind === 'wake' ? g : free;
  const fw = normalize(freeText).split(' ').filter(Boolean);
  const gw = normalize(grammarText).split(' ').filter(Boolean);
  // asked or talked about ("పనిలో సహాయం కావాలా?", "హోంవర్క్ లో సహాయం"): the grammar cannot write a question, the free text can
  if (TALKING_ABOUT.test(freeText) || TE_QUESTION.test(freeText)) return free;
  // the free transcript kept clearly more words: the help word sat inside an ordinary sentence
  if (fw.length >= gw.length + 2) return free;
  // it heard something else at that moment ("హోలీ" where the grammar wrote "పోలీస్")
  if (fw.length && !gw.some((w) => fw.some((f) => same(w, f) || similarity(w, f) >= 0.6))) return free;
  // nothing intelligible free-form (noise): one lone word from the grammar is too weak on its own
  if (!fw.length && gw.length < 2 && !STRONG.some((p) => normalize(p) === gw.join(' '))) return { kind: 'none' };
  return g;
}

/** One word heard while the mic was open hands-free is usually the room (a TV, someone nearby): only real short
 *  answers and help words count; anything else ends hands-free quietly instead of getting a reply. */
const SHORT_ANSWER = /^(yes|yeah|no|nope|ok|okay|stop|help|haan|ha|han|nahi|nahin|theek|avunu|avnu|ledu|kaadu|sare|వద్దు|అవును|లేదు|కాదు|సరే|హా|हाँ|हां|नहीं|ठीक|रुको|ఆపు)$/i;
export function handsFreeWorthy(text: string): boolean {
  const w = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (w.length >= 2) return true;
  if (!w.length) return false;
  return SHORT_ANSWER.test(w[0].replace(/[^\p{L}\p{M}]/gu, '')) || understandHeard(text).kind !== 'none';
}
