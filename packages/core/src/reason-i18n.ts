// Telugu / Hindi for the English reason lines that the SOS planner (agent/planner.ts) and the safety score
// (safety-score.ts) produce. Those modules keep English (logs, tests, audit); screens show reasonText(text, lang).
// Unknown text is returned unchanged, so a new English line still shows, in English, rather than nothing.
type L = 'te' | 'hi';
const FIXED: Record<string, [string, string]> = {
  'Battery below 15% — location every 60 s to save power': ['బ్యాటరీ 15% కన్నా తక్కువ — పవర్ ఆదా కోసం ప్రతి 60 సెకన్లకు లొకేషన్', 'बैटरी 15% से कम — बिजली बचाने के लिए हर 60 सेकंड में लोकेशन'],
  'Poor or no data — location every 30 s': ['డేటా బలహీనం లేదా లేదు — ప్రతి 30 సెకన్లకు లొకేషన్', 'डेटा कमज़ोर या नहीं — हर 30 सेकंड में लोकेशन'],
  'Good network — live location every 5 s': ['నెట్‌వర్క్ బాగుంది — ప్రతి 5 సెకన్లకు లైవ్ లొకేషన్', 'नेटवर्क अच्छा — हर 5 सेकंड में लाइव लोकेशन'],
  'Encrypted audio evidence in 15-second clips; sent to the support team only if you allowed it': ['15 సెకన్ల ఎన్‌క్రిప్టెడ్ ఆడియో క్లిప్‌లు; మీరు అనుమతిస్తేనే సహాయ బృందానికి వెళ్తాయి', '15 सेकंड की एन्क्रिप्टेड ऑडियो क्लिप; सहायता टीम को तभी जाती है जब आपने अनुमति दी हो'],
  'Encrypted audio evidence kept in the vault until the network is better': ['నెట్‌వర్క్ మెరుగయ్యే వరకు ఎన్‌క్రిప్టెడ్ ఆడియో వాల్ట్‌లోనే ఉంటుంది', 'नेटवर्क बेहतर होने तक एन्क्रिप्टेड ऑडियो वॉल्ट में रहेगा'],
  '2G: text-only payload under 1 KB, 9 s timeout, then SMS': ['2G: 1 KB లోపు టెక్స్ట్ మాత్రమే, 9 సెకన్లు వేచి, ఆపై SMS', '2G: 1 KB से कम केवल टेक्स्ट, 9 सेकंड इंतज़ार, फिर SMS'],
  'The support team sees the SOS and your live location': ['సహాయ బృందానికి SOS, మీ లైవ్ లొకేషన్ కనిపిస్తాయి', 'सहायता टीम को SOS और आपकी लाइव लोकेशन दिखती है'],
  'iOS cannot send SMS by itself — one tap sends the prefilled SMS': ['iOS స్వయంగా SMS పంపలేదు — ఒక్క ట్యాప్‌తో సిద్ధంగా ఉన్న SMS వెళ్తుంది', 'iOS खुद SMS नहीं भेज सकता — एक टैप से तैयार SMS जाता है'],
  'One tap sends the prefilled SMS': ['ఒక్క ట్యాప్‌తో సిద్ధంగా ఉన్న SMS వెళ్తుంది', 'एक टैप से तैयार SMS जाता है'],
  'WhatsApp link as a second channel': ['రెండో మార్గంగా WhatsApp లింక్', 'दूसरे रास्ते के रूप में WhatsApp लिंक'],
  'No signal at all — signed SOS packet to nearby MOTHER:001 phones over Bluetooth': ['సిగ్నల్ అస్సలు లేదు — బ్లూటూత్ ద్వారా దగ్గరలోని MOTHER:001 ఫోన్లకు సంతకం చేసిన SOS', 'बिल्कुल सिग्नल नहीं — ब्लूटूथ से पास के MOTHER:001 फ़ोनों को हस्ताक्षरित SOS'],
  'Offline compass to the nearest staffed help point': ['దగ్గరలోని సిబ్బంది ఉన్న సహాయ కేంద్రానికి ఆఫ్‌లైన్ దిక్సూచి', 'सबसे पास के स्टाफ़ वाले सहायता केंद्र तक ऑफ़लाइन कम्पास'],
  'Siren on (your setting) because nothing can be sent right now': ['ఇప్పుడు ఏదీ పంపలేనందున సైరన్ ఆన్ (మీ సెట్టింగ్)', 'अभी कुछ भेजा नहीं जा सकता, इसलिए सायरन चालू (आपकी सेटिंग)'],
  'Apple Watch shows each step and can cancel / call': ['Apple Watch ప్రతి దశ చూపిస్తుంది, రద్దు / కాల్ చేయగలదు', 'Apple Watch हर कदम दिखाती है और रद्द / कॉल कर सकती है'],
  'Pre-recorded voice: "Help is being called"': ['ముందే రికార్డ్ చేసిన స్వరం: "సహాయం పిలుస్తున్నాం"', 'पहले से रिकॉर्ड आवाज़: "मदद बुलाई जा रही है"'],
  'Late night': ['అర్ధరాత్రి', 'देर रात'],
  'Getting late': ['ఆలస్యమవుతోంది', 'देर हो रही है'],
  'Staffed help point close by': ['సిబ్బంది ఉన్న సహాయ కేంద్రం దగ్గర్లో', 'स्टाफ़ वाला सहायता केंद्र पास में'],
  'Isolated area': ['నిర్జన ప్రాంతం', 'सुनसान इलाका'],
  'Weak or no signal': ['సిగ్నల్ బలహీనం లేదా లేదు', 'सिग्नल कमज़ोर या नहीं'],
  'Battery below 15%': ['బ్యాటరీ 15% కన్నా తక్కువ', 'बैटरी 15% से कम'],
  'Off your planned route': ['మీ ప్రణాళిక మార్గం నుండి దూరంగా', 'तय रास्ते से हटकर'],
};
const PATTERNS: [RegExp, string, string][] = [
  [/^Nearest staffed help ([\d.]+) km away$/, 'సిబ్బంది ఉన్న సమీప సహాయం $1 కి.మీ. దూరంలో', 'सबसे पास स्टाफ़ वाली मदद $1 कि.मी. दूर'],
  [/^(\d+) recent report\(s\) within 500 m$/, '500 మీ. లోపల $1 ఇటీవలి రిపోర్టులు', '500 मी. के भीतर $1 हाल की रिपोर्ट'],
  [/^Call contact 1$/, 'మొదటి కాంటాక్ట్‌కు కాల్', 'पहले संपर्क को कॉल'],
  [/^Call (\d+)$/, '$1కి కాల్', '$1 पर कॉल'],
  [/^Medical: (\d+) first$/, 'వైద్యం: ముందు $1', 'चिकित्सा: पहले $1'],
  [/^Medical: 102 first \(JSSK: pregnancy \/ infant transport\)$/, 'వైద్యం: ముందు 102 (JSSK: గర్భిణి / శిశువు రవాణా)', 'चिकित्सा: पहले 102 (JSSK: गर्भावस्था / शिशु परिवहन)'],
];
const SIGNAL: [string, string] = [' సిగ్నల్ 2 బార్లకు చేరగానే', ' सिग्नल 2 बार होते ही'];

export function reasonText(text: string, lang: string): string {
  if (lang !== 'te' && lang !== 'hi') return text;
  const i = (lang as L) === 'te' ? 0 : 1;
  if (FIXED[text]) return FIXED[text][i];
  // planner call line: "<head>[ when signal reaches 2 bars][ · note]" — translate the head and the signal part
  const [main, ...notes] = text.split(' · ');
  const sig = main.endsWith(' when signal reaches 2 bars');
  const head = sig ? main.slice(0, -' when signal reaches 2 bars'.length) : main;
  for (const [re, te, hi] of PATTERNS) {
    if (re.test(head)) return [head.replace(re, i === 0 ? te : hi) + (sig ? SIGNAL[i] : ''), ...notes].join(' · ');
  }
  return text;
}
