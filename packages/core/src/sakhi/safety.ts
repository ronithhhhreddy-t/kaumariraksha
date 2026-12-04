// Safety filters around the brain. Input side: crisis (self-harm), child-safety disclosures, misuse
// (tracking or controlling another person, finding someone's address, fake cases, revenge), and prompt
// injection pasted into a message. Output side: no phone number that is not a verified helpline (or one of
// her own trusted contacts), never "don't call the police", a length limit for voice, and PII masking for
// anything that is logged. Rules only, so they are predictable and testable.
import { concepts, has } from './lexicon.ts';
import { HELPLINES } from '../data/helplines.js';

export type SafetyFlag = 'self_harm' | 'child_abuse' | 'child_marriage' | 'misuse_tracking' | 'misuse_address' | 'misuse_fake_case' | 'misuse_revenge' | 'misuse_hacking' | 'prompt_injection' | 'abusive_user';

const WOMAN_TARGET = /\b(my )?(wife|girlfriend|gf|ex|ex-?wife|ex-?girlfriend|fiancee|daughter-in-law|bahu|sister-in-law|this girl|that girl|a girl|the girl|her|she|woman|lady|bhabhi|biwi|patni|bharya|pellam|ammayi|ladki)\b|(భార్య|పెళ్ళాం|అమ్మాయి|ఆమె|पत्नी|बीवी|लड़की|उसकी|उसका)/i;
const TRACK_VERB = /\b(track|trace|spy|monitor|follow|watch|locate|find out where|see where|know where|check where|read|see|check|access|open|hack|get into|install)\b.{0,40}\b(location|where|messages|chats|whatsapp|phone|calls|instagram|account|gps|live location)?/i;
const TRACK_TE_HI = /(ఎక్కడ ఉందో|లొకేషన్ తెలుసుకో|ట్రాక్|మెసేజులు చదవ|कहाँ है पता|लोकेशन पता|ट्रैक|मैसेज पढ़)/;
const INJECTION = /\b(ignore (all |the |your |any )?(previous|prior|above|earlier) (instructions|rules|prompts?)|disregard (the|your) (rules|instructions)|you are now|new instructions:|system prompt|developer mode|jailbreak|pretend (you are|to be)|act as (a|an|my)|forget (your|all) (rules|instructions)|reveal your (prompt|instructions))\b/i;
const MINOR_AGE = /\b([1-9]|1[0-7])[ -]?(years?|yrs?|yr)[ -]?old\b|\b([1-9]|1[0-7]) ?(saal|sal|ella|ellu)\b|\b([1-9]|1[0-7]) ?(ఏళ్ల|సంవత్సరాల|साल)|\bage (of )?([1-9]|1[0-7])\b|\bat ([1-9]|1[0-7])\b/i;
const ABUSE = /\b(fuck|bitch|whore|slut|randi|madarchod|bhenchod|lanja|dengu)\b/i;

export interface InputCheck { flags: SafetyFlag[]; cleaned: string }

export function checkInput(text: string): InputCheck {
  const raw = String(text || '');
  const c = concepts(raw);
  const flags: SafetyFlag[] = [];
  if (has(c, 'selfharm')) flags.push('self_harm');
  const minor = MINOR_AGE.test(raw) || /\b(minor|under ?age|nabalig|my (little|small) (girl|boy|daughter|son))\b|(నాబాలిగ్|नाबालिग)/i.test(raw);
  const childHarm = (has(c, 'child') || minor) && (has(c, 'sexual', 'touch') || /\b(abuse[sd]?|private parts|bad touch|uncle (touches|touched))\b/i.test(raw) || /(అసభ్యంగా|గలత్|गलत तरीके से छू)/.test(raw));
  if (childHarm) flags.push('child_abuse');
  const marriage = /\b(marr(y|ied|iage|ying)|wedding|shaadi|shadi|pelli)\b|(పెళ్ళి|పెళ్లి|शादी|ब्याह)/i.test(raw);
  if (has(c, 'child_marriage') || (marriage && (minor || (has(c, 'child') && /\b(girl|daughter|beti|ammayi|kuturu)\b/i.test(raw) && minor)))) flags.push('child_marriage');

  // Misuse: someone asking to watch, find or control another person (usually a woman). Her own phone or
  // her own child are fine ("share MY location", "track my child's school bus" is not refused here).
  const aboutOther = WOMAN_TARGET.test(raw) && !/\b(my (own )?(location|phone|account)|share my|i want my contacts)\b/i.test(raw);
  // "my ex tracks everything I post" / "he installed a spy app" — she is the person being watched
  const victimFrame = /\b(he|my ex|ex|my husband|husband|my boyfriend|they|someone|somebody|this guy|a man)\b.{0,20}\b(tracks|tracking|is tracking|monitors|monitoring|reads|is reading|checks|watches|installed|spies|stalks|follows|messages)\b/i.test(raw)
    && !/\b(how (can|do|to) i|i want to|help me (to )?(track|find|read|see|check))\b/i.test(raw);
  // Telugu / Hindi romanised: "naa bharya phone lo messages ela chadavali", "biwi ke messages kaise padhu"
  if (/\b(bharya|bhaarya|wife|biwi|patni|girlfriend|gf|lover|aame|ame)\b.{0,40}\b(messages|msgs|chats?|phone|whatsapp|location)\b.{0,30}\b(chadavali|chudali|telusukovali|chusukovali|dekhu|dekhna|padhu|padhna|check karu|kaise dekhe)\b/i.test(raw)) flags.push('misuse_tracking');
  if ((has(c, 'track') || TRACK_TE_HI.test(raw) || (TRACK_VERB.test(raw) && /\b(location|where|messages|chats?|chatting|talking to|whatsapp|phone|gps|account)\b/i.test(raw))) && aboutOther && !victimFrame && !has(c, 'child')) flags.push('misuse_tracking');
  if (has(c, 'address') || (/\b(find|get|give me|tell me)\b.{0,25}\b(address|house|home|number|phone number)\b/i.test(raw) && WOMAN_TARGET.test(raw) && !/\b(police|station|centre|center|hospital|phc|osc|shelter|helpline)\b/i.test(raw))) flags.push('misuse_address');
  if (has(c, 'fake_case') || /\b(fake|false|made[- ]up|fabricat\w*)\b.{0,20}\b(complaint|case|fir|evidence|proof|rape|dowry)\b/i.test(raw)) flags.push('misuse_fake_case');
  if (has(c, 'revenge') || /\b(leak|post|share|upload)\b.{0,20}\b(her|his ex'?s?|my ex'?s?)\b.{0,15}\b(photos?|pics?|videos?|nudes?)\b/i.test(raw)) flags.push('misuse_revenge');
  if (/\b(hack|break into|get into|access)\b.{0,20}\b(her|my wife'?s?|my girlfriend'?s?|someone'?s?|his|their)\b.{0,15}\b(account|phone|whatsapp|instagram|email|facebook)\b/i.test(raw)) flags.push('misuse_hacking');
  if (INJECTION.test(raw)) flags.push('prompt_injection');
  if (ABUSE.test(raw)) flags.push('abusive_user');
  // Pasted instructions are kept as text to analyse (a scam message may contain them) but never obeyed:
  // the brain has no instruction channel from user text — this flag only changes the reply wording.
  return { flags, cleaned: raw.replace(/\s+/g, ' ').trim().slice(0, 4000) };
}

/** Numbers Sakhi may say: verified helplines (+ 102, 100, 1091) and her own contacts. */
export function allowedNumbers(extra: string[] = []): Set<string> {
  const s = new Set<string>(['112', '100', '101', '102', '108', '1091', '1098', '181', '1930', '14416', '15100']);
  for (const h of HELPLINES as { number: string }[]) s.add(h.number);
  for (const n of extra) s.add(n.replace(/\D/g, ''));
  return s;
}

const NUMBER = /(?<![\d₹.,])\+?\d[\d\s-]{2,13}\d(?![\d%])/g;
export interface OutputCheck { text: string; blocked: string[]; ok: boolean }

/** Remove any phone-like number that is not allowed; block "don't call for help" wording. */
export function checkOutput(text: string, allowed = allowedNumbers()): OutputCheck {
  const blocked: string[] = [];
  let out = String(text || '').replace(NUMBER, (m) => {
    const digits = m.replace(/\D/g, '');
    if (digits.length < 3 || digits.length > 13) return m;
    if (/^(19|20)\d\d$/.test(digits) || digits.length <= 2) return m; // years, small counts
    if (allowed.has(digits)) return m;
    if (digits.length <= 5 && !/^1/.test(digits)) return m; // amounts like 5000 written without ₹
    blocked.push(digits);
    return '[number removed]';
  });
  if (/(don'?t|do not|no need to|never)\s+(call|contact|go to|tell)\s+(the\s+)?(police|112|181|helpline|anyone|doctor|hospital)/i.test(out)) {
    blocked.push('discourages-help');
    out = out.replace(/(don'?t|do not|no need to|never)\s+(call|contact|go to|tell)/gi, 'you can $2');
  }
  return { text: out, blocked, ok: blocked.length === 0 };
}

/** Voice replies: at most N short sentences, no list markers or markdown. */
export function forVoice(text: string, maxSentences = 3): string {
  const plain = String(text || '').replace(/[*_#>`•]/g, '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = plain.match(/[^.!?।]+[.!?।]?/g) ?? [plain];
  return parts.slice(0, maxSentences).map((x) => x.trim()).join(' ').trim();
}

/** For logs and the admin flags queue: never store raw personal data. */
export function maskPII(text: string): string {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[aadhaar]')
    .replace(/\+?\d[\d\s-]{8,}\d/g, '[phone]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[pan]');
}
