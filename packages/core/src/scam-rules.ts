// Explainable scam / "digital arrest" rules (guide §10.4). These are the red-flag FEATURES shown to the
// user. The trained classifier in models/scam.ts gives the label; these rules explain it and act as the
// fallback when the model is missing.

export type ScamGroup = 'authority' | 'threat' | 'payment' | 'isolation' | 'urgency' | 'lure' | 'link' | 'sextortion';

export const GROUPS: Record<ScamGroup, { label: string; words: string[] }> = {
  authority: { label: 'Claims to be police / CBI / customs / courier', words: ['cbi', 'police', 'customs', 'enforcement directorate', 'ed officer', 'ed department', 'narcotics', 'ncb', 'rbi', 'trai', 'cyber cell', 'crime branch', 'income tax', 'court', 'judge', 'officer', 'fedex', 'courier', 'parcel', 'dhl', 'mumbai police', 'telecom department', 'పోలీస్', 'పోలీసు', 'కొరియర్', 'पुलिस', 'कूरियर', 'सीबीआई'] },
  threat: { label: 'Threatens arrest, case or blocking', words: ['arrest', 'digital arrest', 'warrant', 'case filed', 'case registered', 'fir', 'jail', 'money laundering', 'drugs', 'illegal parcel', 'sim will be blocked', 'blocked', 'account frozen', 'freeze', 'frozen', 'suspended', 'అరెస్ట్', 'జైలు', 'गिरफ्तार', 'गिरफ़्तार', 'जेल', 'केस'] },
  payment: { label: 'Asks for money, UPI, gift cards or OTP', words: ['pay', 'payment', 'transfer', 'upi', 'gift card', 'bitcoin', 'crypto', 'verification fee', 'security deposit', 'refund', 'bank details', 'account number', 'otp', 'cvv', 'pin', 'scan qr', 'processing fee', 'డబ్బు', 'పంపండి', 'ఓటీపీ', 'पैसे', 'भेजो', 'ओटीपी'] },
  isolation: { label: 'Keeps you on a video call / tells you to keep it secret', words: ['stay on video call', 'video call', 'skype', "don't tell", 'do not tell', 'keep secret', 'keep it secret', 'confidential', "don't disconnect", 'do not disconnect', "don't hang up", 'stay in the room', 'రహస్యం', 'किसी को मत बताना', 'गुप्त'] },
  urgency: { label: 'Rushes you', words: ['immediately', 'within 1 hour', 'within one hour', 'right now', 'urgent', 'last chance', 'today only', 'వెంటనే', 'तुरंत', 'अभी'] },
  lure: { label: 'Too-good offer (prize, job, loan)', words: ['lottery', 'prize', 'you won', 'you have won', 'reward', 'kbc', 'job offer', 'work from home', 'part time job', 'loan approved', 'instant loan', 'cashback', 'లాటరీ', 'लॉटरी', 'इनाम'] },
  link: { label: 'Asks you to click a link / install an app', words: ['click', 'link', 'apk', 'install', 'anydesk', 'teamviewer', 'screen share', 'kyc update', 'update kyc'] },
  sextortion: { label: 'Threatens to leak a photo or video', words: ['leak', 'viral', 'morphed', 'nude', 'video will be sent', 'send to your family', 'obscene video'] },
};

type L3 = { en: string; te: string; hi: string };
/** Why each red flag matters, shown under the flag (plain words, her language). */
export const WHY: Record<ScamGroup, { label: L3; why: L3 }> = {
  authority: { label: { en: 'Claims to be police / CBI / customs / courier', te: 'పోలీస్ / CBI / కస్టమ్స్ / కొరియర్ అని చెప్పుకుంటున్నారు', hi: 'पुलिस / CBI / कस्टम / कूरियर होने का दावा' },
    why: { en: 'Scammers pretend to be officials so you obey without checking. Real officers never settle a case over a phone or video call.', te: 'మీరు ఆలోచించకుండా వినాలని మోసగాళ్లు అధికారుల్లా నటిస్తారు. నిజమైన అధికారులు ఫోన్ లేదా వీడియో కాల్‌లో కేసు తేల్చరు.', hi: 'ठग अफ़सर बनकर बात करते हैं ताकि आप बिना जाँचे मान लें। असली अफ़सर फ़ोन या वीडियो कॉल पर केस नहीं निपटाते।' } },
  threat: { label: { en: 'Threatens arrest, a case or blocking', te: 'అరెస్ట్, కేసు లేదా బ్లాక్ చేస్తామని బెదిరిస్తున్నారు', hi: 'गिरफ़्तारी, केस या ब्लॉक करने की धमकी' },
    why: { en: 'Fear stops you from thinking. There is no such thing as a "digital arrest" in Indian law.', te: 'భయం ఆలోచించనివ్వదు. భారత చట్టంలో "డిజిటల్ అరెస్ట్" అనేది లేదు.', hi: 'डर सोचने नहीं देता। भारतीय क़ानून में "डिजिटल अरेस्ट" जैसी कोई चीज़ नहीं है।' } },
  payment: { label: { en: 'Asks for money, UPI, gift cards or an OTP', te: 'డబ్బు, UPI, గిఫ్ట్ కార్డ్ లేదా OTP అడుగుతున్నారు', hi: 'पैसे, UPI, गिफ़्ट कार्ड या OTP माँग रहे हैं' },
    why: { en: 'This is what the scam is for. No bank, police or company needs your OTP or PIN, or money to "verify" you.', te: 'మోసం అసలు లక్ష్యం ఇదే. బ్యాంక్, పోలీస్, కంపెనీ ఎవరికీ మీ OTP, PIN లేదా "వెరిఫై" చేయడానికి డబ్బు అవసరం లేదు.', hi: 'ठगी का असली मक़सद यही है। किसी बैंक, पुलिस या कंपनी को आपका OTP, PIN या "वेरिफ़ाई" के लिए पैसे नहीं चाहिए।' } },
  isolation: { label: { en: 'Keeps you on a call or tells you to keep it secret', te: 'కాల్‌లోనే ఉంచుతున్నారు లేదా రహస్యంగా ఉంచమంటున్నారు', hi: 'कॉल पर रोके रखते हैं या राज़ रखने को कहते हैं' },
    why: { en: 'They do not want you to ask anyone, because one call to family or 1930 ends the scam.', te: 'మీరు ఎవరినీ అడగకూడదని వాళ్ల ఉద్దేశం. కుటుంబానికి లేదా 1930కి ఒక్క కాల్‌తో మోసం ఆగిపోతుంది.', hi: 'वे नहीं चाहते कि आप किसी से पूछें, क्योंकि परिवार या 1930 को एक कॉल से ठगी ख़त्म हो जाती है।' } },
  urgency: { label: { en: 'Rushes you', te: 'తొందరపెడుతున్నారు', hi: 'जल्दबाज़ी करवा रहे हैं' },
    why: { en: 'A deadline is meant to stop you checking. Anything real can wait for you to call back on an official number.', te: 'గడువు పెట్టేది మీరు తనిఖీ చేయకూడదని. నిజమైన విషయం అయితే అధికారిక నంబర్‌కు మీరు కాల్ చేసే వరకు ఆగుతుంది.', hi: 'समय-सीमा इसलिए दी जाती है कि आप जाँच न करें। सच्ची बात हो तो आधिकारिक नंबर पर आपके कॉल करने तक रुक सकती है।' } },
  lure: { label: { en: 'Too-good offer (prize, job, loan)', te: 'నమ్మలేనంత మంచి ఆఫర్ (బహుమతి, ఉద్యోగం, లోన్)', hi: 'बहुत अच्छा ऑफ़र (इनाम, नौकरी, लोन)' },
    why: { en: 'You cannot win a contest you never entered, and real jobs or loans never ask you to pay first.', te: 'మీరు పాల్గొనని పోటీలో గెలవలేరు. నిజమైన ఉద్యోగం, లోన్ ముందు డబ్బు అడగవు.', hi: 'जिस मुक़ाबले में आप शामिल नहीं हुईं, उसमें जीत नहीं सकतीं। असली नौकरी या लोन पहले पैसे नहीं माँगते।' } },
  link: { label: { en: 'Asks you to click a link or install an app', te: 'లింక్ నొక్కమని లేదా యాప్ ఇన్‌స్టాల్ చేయమని అడుగుతున్నారు', hi: 'लिंक दबाने या ऐप इंस्टॉल करने को कह रहे हैं' },
    why: { en: 'Links and screen-sharing apps (AnyDesk, TeamViewer, APK files) can take over your phone and your bank app.', te: 'లింకులు, స్క్రీన్ షేర్ యాప్‌లు (AnyDesk, TeamViewer, APK) మీ ఫోన్‌ను, బ్యాంక్ యాప్‌ను స్వాధీనం చేసుకోగలవు.', hi: 'लिंक और स्क्रीन-शेयर ऐप (AnyDesk, TeamViewer, APK) आपका फ़ोन और बैंक ऐप अपने क़ब्ज़े में ले सकते हैं।' } },
  sextortion: { label: { en: 'Threatens to leak a photo or video', te: 'ఫోటో లేదా వీడియో లీక్ చేస్తామని బెదిరిస్తున్నారు', hi: 'फ़ोटो या वीडियो लीक करने की धमकी' },
    why: { en: 'Paying never stops it; it brings more demands. This is a crime, and help is available without shame.', te: 'డబ్బు ఇస్తే ఆగదు, ఇంకా అడుగుతారు. ఇది నేరం. సిగ్గుపడకుండా సహాయం పొందవచ్చు.', hi: 'पैसे देने से यह रुकता नहीं, और माँगें आती हैं। यह अपराध है, और बिना शर्म मदद मिलती है।' } },
};

/** One matched phrase, with its position in the text she pasted (for highlighting). */
export interface ScamPhrase { group: ScamGroup; text: string; start: number; end: number }
export interface ScamFlag { key: ScamGroup; label: string; words: string[]; labelL: L3; why: L3 }
export interface ScamResult { verdict: 'scam' | 'likely' | 'careful' | 'unclear'; title: string; advice: string; flags: ScamFlag[]; phrases: ScamPhrase[] }

const LATIN = /^[\x00-\x7f]+$/;
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
// Latin words match as whole words (so "pin" is not found inside "shopping"); Telugu / Devanagari as written.
const PATTERNS = (Object.entries(GROUPS) as [ScamGroup, (typeof GROUPS)[ScamGroup]][]).map(([k, g]) => ({
  key: k, words: g.words.map((w) => ({ w, re: new RegExp(LATIN.test(w) ? `(?<![a-z0-9])${esc(w.trim())}(?![a-z0-9])` : esc(w.trim()), 'giu') })),
}));

export function scamPhrases(text: string): ScamPhrase[] {
  const t = String(text || '').normalize('NFKC');
  const out: ScamPhrase[] = [];
  for (const p of PATTERNS) for (const { re } of p.words) {
    re.lastIndex = 0;
    for (let m = re.exec(t); m; m = re.exec(t)) out.push({ group: p.key, text: m[0], start: m.index, end: m.index + m[0].length });
  }
  // keep the longest phrase where two overlap ("digital arrest" over "arrest")
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  return out.filter((x, i) => !out.some((y, j) => j !== i && y.start <= x.start && y.end >= x.end && (y.end - y.start > x.end - x.start || (j < i && y.end - y.start === x.end - x.start))));
}

export function scamFlags(text: string, phrases = scamPhrases(text)): ScamFlag[] {
  const out: ScamFlag[] = [];
  for (const k of Object.keys(GROUPS) as ScamGroup[]) {
    const words = [...new Set(phrases.filter((p) => p.group === k).map((p) => p.text.toLowerCase()))];
    if (words.length) out.push({ key: k, label: GROUPS[k].label, words, labelL: WHY[k].label, why: WHY[k].why });
  }
  return out;
}

/** Split the text into plain and flagged pieces, in order, for showing the exact red-flag phrases. */
export function highlightScam(text: string, phrases: ScamPhrase[]): { text: string; group: ScamGroup | null }[] {
  const t = String(text || '').normalize('NFKC');
  const out: { text: string; group: ScamGroup | null }[] = [];
  let at = 0;
  for (const p of phrases) { if (p.start < at) continue; if (p.start > at) out.push({ text: t.slice(at, p.start), group: null }); out.push({ text: t.slice(p.start, p.end), group: p.group }); at = p.end; }
  if (at < t.length) out.push({ text: t.slice(at), group: null });
  return out;
}

export function checkScam(text: string): ScamResult {
  const phrases = scamPhrases(text);
  const flags = scamFlags(text, phrases);
  const has = (k: ScamGroup) => flags.some((f) => f.key === k);
  let verdict: ScamResult['verdict'] = 'unclear';
  let title = 'No known scam pattern found';
  let advice = 'Still be careful: never share an OTP or PIN, and verify by calling the official number yourself.';
  if (has('authority') && has('threat') && (has('payment') || has('isolation'))) {
    verdict = 'scam';
    title = '“Digital arrest” scam';
    advice = 'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up now. Do not pay. Call 1930.';
  } else if (has('sextortion')) {
    verdict = 'scam';
    title = 'Sextortion threat';
    advice = 'Do not pay — paying leads to more demands. Save evidence, report at cybercrime.gov.in or 1930. StopNCII.org can help stop images spreading.';
  } else if ((has('payment') && (has('urgency') || has('lure') || has('threat') || has('link'))) || (has('lure') && has('link'))) {
    verdict = 'likely';
    title = 'Likely a scam';
    advice = 'Do not pay or share OTP / PIN. Contact the organisation using a number you find yourself. If you paid, call 1930 within the hour.';
  } else if (flags.length) {
    verdict = 'careful';
    title = 'Be careful';
    advice = 'Some warning signs. Verify independently before you do anything.';
  }
  return { verdict, title, advice, flags, phrases };
}

/** Telugu / Hindi for every verdict title and advice line the checker can show (rules and model). Unknown text
 *  is returned as written, so a new English line is never hidden; tests check every line has both languages. */
export const SCAM_TEXT_L: Record<string, { te: string; hi: string }> = {
  'No known scam pattern found': { te: 'తెలిసిన మోసం సంకేతాలు లేవు', hi: 'कोई जाना-पहचाना धोखा नहीं मिला' },
  'Still be careful: never share an OTP or PIN, and verify by calling the official number yourself.': { te: 'అయినా జాగ్రత్త: OTP, PIN ఎవరికీ చెప్పకండి; అధికారిక నంబర్‌కు మీరే కాల్ చేసి నిర్ధారించుకోండి.', hi: 'फिर भी सावधान रहें: OTP या PIN कभी न बताएँ; आधिकारिक नंबर पर ख़ुद कॉल करके पुष्टि करें।' },
  '“Digital arrest” scam': { te: '"డిజిటల్ అరెస్ట్" మోసం', hi: '"डिजिटल अरेस्ट" धोखा' },
  'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up now. Do not pay. Call 1930.': { te: 'పోలీస్, CBI, కోర్టులు వీడియో కాల్‌లో ఎవరినీ అరెస్ట్ చేయవు, కేసు "క్లియర్" చేయడానికి డబ్బు అడగవు. వెంటనే కాల్ కట్ చేయండి. డబ్బు ఇవ్వకండి. 1930కి కాల్ చేయండి.', hi: 'पुलिस, CBI या अदालत वीडियो कॉल पर किसी को गिरफ़्तार नहीं करती, न केस "क्लियर" करने के पैसे माँगती है। अभी फ़ोन काटें। पैसे न दें। 1930 पर कॉल करें।' },
  'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up. Do not pay. Call 1930.': { te: 'పోలీస్, CBI, కోర్టులు వీడియో కాల్‌లో ఎవరినీ అరెస్ట్ చేయవు, కేసు "క్లియర్" చేయడానికి డబ్బు అడగవు. కాల్ కట్ చేయండి. డబ్బు ఇవ్వకండి. 1930కి కాల్ చేయండి.', hi: 'पुलिस, CBI या अदालत वीडियो कॉल पर किसी को गिरफ़्तार नहीं करती, न केस "क्लियर" करने के पैसे माँगती है। फ़ोन काटें। पैसे न दें। 1930 पर कॉल करें।' },
  'Sextortion threat': { te: 'ఫోటో/వీడియో బెదిరింపు (సెక్స్‌టార్షన్)', hi: 'फ़ोटो/वीडियो से ब्लैकमेल (सेक्सटॉर्शन)' },
  'Do not pay — paying leads to more demands. Save evidence, report at cybercrime.gov.in or 1930. StopNCII.org can help stop images spreading.': { te: 'డబ్బు ఇవ్వకండి — ఇస్తే ఇంకా అడుగుతారు. సాక్ష్యం దాచుకోండి, cybercrime.gov.in లేదా 1930లో ఫిర్యాదు చేయండి. ఫోటోలు వ్యాపించకుండా StopNCII.org సహాయపడుతుంది.', hi: 'पैसे न दें — देने पर और माँगें आती हैं। सबूत रखें, cybercrime.gov.in या 1930 पर शिकायत करें। तस्वीरें फैलने से रोकने में StopNCII.org मदद करता है।' },
  'Do not pay — paying leads to more demands. Save evidence and report at cybercrime.gov.in or call 1930. StopNCII.org can help stop images spreading.': { te: 'డబ్బు ఇవ్వకండి — ఇస్తే ఇంకా అడుగుతారు. సాక్ష్యం దాచుకోండి, cybercrime.gov.in లో ఫిర్యాదు చేయండి లేదా 1930కి కాల్ చేయండి. ఫోటోలు వ్యాపించకుండా StopNCII.org సహాయపడుతుంది.', hi: 'पैसे न दें — देने पर और माँगें आती हैं। सबूत रखें, cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें। तस्वीरें फैलने से रोकने में StopNCII.org मदद करता है।' },
  'Likely a scam': { te: 'మోసం అయ్యే అవకాశం ఎక్కువ', hi: 'धोखा होने की संभावना ज़्यादा' },
  'Do not pay or share OTP / PIN. Contact the organisation using a number you find yourself. If you paid, call 1930 within the hour.': { te: 'డబ్బు ఇవ్వకండి, OTP / PIN చెప్పకండి. మీరే వెతికిన నంబర్‌తో ఆ సంస్థను సంప్రదించండి. డబ్బు పంపి ఉంటే గంటలోపు 1930కి కాల్ చేయండి.', hi: 'पैसे न दें, OTP / PIN न बताएँ। ख़ुद ढूँढे नंबर से उस संस्था से बात करें। पैसे भेज दिए हों तो घंटे भर में 1930 पर कॉल करें।' },
  'Be careful': { te: 'జాగ్రత్త', hi: 'सावधान रहें' },
  'Some warning signs. Verify independently before you do anything.': { te: 'కొన్ని హెచ్చరిక సంకేతాలు ఉన్నాయి. ఏదైనా చేసే ముందు మీరే నిర్ధారించుకోండి.', hi: 'कुछ चेतावनी के संकेत हैं। कुछ भी करने से पहले ख़ुद पुष्टि करें।' },
  'Fake KYC / bank message': { te: 'నకిలీ KYC / బ్యాంక్ సందేశం', hi: 'नकली KYC / बैंक संदेश' },
  'Banks never ask for OTP, PIN or KYC through a link. Call the number on your card or passbook. If money left your account, call 1930 now.': { te: 'బ్యాంకులు లింక్ ద్వారా OTP, PIN, KYC ఎప్పుడూ అడగవు. మీ కార్డ్ లేదా పాస్‌బుక్‌పై ఉన్న నంబర్‌కు కాల్ చేయండి. ఖాతా నుండి డబ్బు పోయి ఉంటే ఇప్పుడే 1930కి కాల్ చేయండి.', hi: 'बैंक लिंक से OTP, PIN या KYC कभी नहीं माँगते। अपने कार्ड या पासबुक पर लिखे नंबर पर कॉल करें। खाते से पैसे गए हों तो अभी 1930 पर कॉल करें।' },
  'Fake lottery / prize': { te: 'నకిలీ లాటరీ / బహుమతి', hi: 'नकली लॉटरी / इनाम' },
  'You cannot win a prize you never entered. Never pay a “fee” to receive money. Block and report: 1930.': { te: 'మీరు పాల్గొనని పోటీలో గెలవలేరు. డబ్బు రావడానికి "ఫీజు" ఎప్పుడూ కట్టకండి. బ్లాక్ చేసి 1930కి ఫిర్యాదు చేయండి.', hi: 'जिसमें आपने भाग नहीं लिया, उसमें इनाम नहीं जीत सकतीं। पैसे पाने के लिए "फ़ीस" कभी न दें। ब्लॉक करें और 1930 पर शिकायत करें।' },
  'Fake job or loan offer': { te: 'నకిలీ ఉద్యోగం లేదా లోన్ ఆఫర్', hi: 'नकली नौकरी या लोन ऑफ़र' },
  'Real jobs and loans do not ask you to pay first. Check the company yourself. If you paid, call 1930 within the hour.': { te: 'నిజమైన ఉద్యోగాలు, లోన్లు ముందు డబ్బు అడగవు. కంపెనీని మీరే తనిఖీ చేయండి. డబ్బు పంపి ఉంటే గంటలోపు 1930కి కాల్ చేయండి.', hi: 'असली नौकरी और लोन पहले पैसे नहीं माँगते। कंपनी की ख़ुद जाँच करें। पैसे दे दिए हों तो घंटे भर में 1930 पर कॉल करें।' },
  'Fake delivery / courier message': { te: 'నకిలీ డెలివరీ / కొరియర్ సందేశం', hi: 'नकली डिलीवरी / कूरियर संदेश' },
  'Courier companies do not ask for payment through random links. Check on the official app or website.': { te: 'కొరియర్ కంపెనీలు తెలియని లింకుల ద్వారా డబ్బు అడగవు. అధికారిక యాప్ లేదా వెబ్‌సైట్‌లో చూడండి.', hi: 'कूरियर कंपनियाँ अनजान लिंक से पैसे नहीं माँगतीं। आधिकारिक ऐप या वेबसाइट पर देखें।' },
  'Investment / trading scam': { te: 'పెట్టుబడి / ట్రేడింగ్ మోసం', hi: 'निवेश / ट्रेडिंग धोखा' },
  '“Guaranteed” high returns are a trap. Do not transfer money or install trading apps from strangers. Report at 1930.': { te: '"గ్యారంటీ" అధిక లాభాలు ఒక ఉచ్చు. తెలియని వారు చెప్పిన ట్రేడింగ్ యాప్‌లు వేయకండి, డబ్బు పంపకండి. 1930కి ఫిర్యాదు చేయండి.', hi: '"गारंटी" वाला ऊँचा मुनाफ़ा जाल है। अनजान लोगों के कहने पर पैसे न भेजें, ट्रेडिंग ऐप न डालें। 1930 पर शिकायत करें।' },
  'Looks safe': { te: 'సురక్షితంగా కనిపిస్తోంది', hi: 'सुरक्षित लगता है' },
  'No scam pattern found. Still never share an OTP or PIN, and verify by calling the official number yourself.': { te: 'మోసం సంకేతాలు లేవు. అయినా OTP, PIN ఎవరికీ చెప్పకండి; అధికారిక నంబర్‌కు మీరే కాల్ చేసి నిర్ధారించుకోండి.', hi: 'धोखे का कोई संकेत नहीं। फिर भी OTP या PIN कभी न बताएँ; आधिकारिक नंबर पर ख़ुद कॉल करके पुष्टि करें।' },
};
export function scamText(en: string, lang: 'en' | 'te' | 'hi'): string { return lang === 'en' ? en : SCAM_TEXT_L[en]?.[lang] ?? en; }
