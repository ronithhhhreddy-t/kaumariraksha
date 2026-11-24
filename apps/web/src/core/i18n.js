// Telugu, Hindi and English. Shell, navigation, page titles and every emergency string are translated.
import * as store from './store.js';

export const LANGS = [
  { code: 'en', label: 'EN', name: 'English', speech: 'en-IN' },
  { code: 'te', label: 'తె', name: 'తెలుగు', speech: 'te-IN' },
  { code: 'hi', label: 'हि', name: 'हिन्दी', speech: 'hi-IN' },
];

const D = {
  tagline: { en: 'Protect · Locate · Nurture · Empower', te: 'రక్షణ · స్థానం · సంరక్షణ · సాధికారత', hi: 'सुरक्षा · स्थान · देखभाल · सशक्तिकरण' },
  menu: { en: 'Menu', te: 'మెనూ', hi: 'मेनू' },
  starred: { en: 'Starred', te: 'ఇష్టమైనవి', hi: 'पसंदीदा' },
  recent: { en: 'Recent', te: 'ఇటీవలివి', hi: 'हाल के' },
  noRecent: { en: 'Pages you open appear here', te: 'మీరు తెరిచిన పేజీలు ఇక్కడ కనిపిస్తాయి', hi: 'आप जो पेज खोलेंगे वे यहाँ दिखेंगे' },
  holdSos: { en: 'Hold 3 s for SOS', te: 'SOS కోసం 3 సె. నొక్కి ఉంచండి', hi: 'SOS के लिए 3 सेकंड दबाए रखें' },
  keepHolding: { en: 'Keep holding…', te: 'నొక్కి ఉంచండి…', hi: 'दबाए रखें…' },
  sosActive: { en: 'SOS active', te: 'SOS యాక్టివ్', hi: 'SOS सक्रिय' },
  helpOnWay: { en: 'Your circle is being alerted', te: 'మీ వాళ్లకు సమాచారం వెళ్తోంది', hi: 'आपके अपनों को सूचना जा रही है' },
  cancelSos: { en: 'Cancel SOS', te: 'SOS రద్దు చేయండి', hi: 'SOS रद्द करें' },
  sosCancelled: { en: 'SOS cancelled', te: 'SOS రద్దు అయింది', hi: 'SOS रद्द हुआ' },
  imFine: { en: "I'm fine", te: 'నేను బాగున్నాను', hi: 'मैं ठीक हूँ' },
  areYouOk: { en: 'Are you okay?', te: 'మీరు బాగున్నారా?', hi: 'क्या आप ठीक हैं?' },
  sayImFine: { en: "Tap or say “I'm fine”", te: '“నేను బాగున్నాను” అని నొక్కండి లేదా చెప్పండి', hi: '“मैं ठीक हूँ” दबाएँ या बोलें' },
  call: { en: 'Call', te: 'కాల్', hi: 'कॉल' },
  open: { en: 'Open', te: 'తెరువు', hi: 'खोलें' },
  save: { en: 'Save', te: 'సేవ్', hi: 'सहेजें' },
  cancel: { en: 'Cancel', te: 'రద్దు', hi: 'रद्द' },
  close: { en: 'Close', te: 'మూసివేయి', hi: 'बंद करें' },
  start: { en: 'Start', te: 'ప్రారంభించు', hi: 'शुरू करें' },
  stop: { en: 'Stop', te: 'ఆపు', hi: 'रोकें' },
  next: { en: 'Next', te: 'తర్వాత', hi: 'आगे' },
  back: { en: 'Back', te: 'వెనక్కి', hi: 'पीछे' },
  done: { en: 'Done', te: 'పూర్తి', hi: 'पूरा' },
  share: { en: 'Share', te: 'షేర్', hi: 'साझा करें' },
  add: { en: 'Add', te: 'జోడించు', hi: 'जोड़ें' },
  edit: { en: 'Edit', te: 'మార్చు', hi: 'बदलें' },
  delete: { en: 'Delete', te: 'తొలగించు', hi: 'हटाएँ' },
  test: { en: 'Test', te: 'పరీక్ష', hi: 'जाँचें' },
  demo: { en: 'Demo', te: 'డెమో', hi: 'डेमो' },
  demoMode: { en: 'Demo mode', te: 'డెమో మోడ్', hi: 'डेमो मोड' },
  demoBanner: { en: 'Demo mode · no real emergency calls', te: 'డెమో మోడ్ · నిజమైన అత్యవసర కాల్స్ లేవు', hi: 'डेमो मोड · कोई असली आपात कॉल नहीं' },
  goodMorning: { en: 'Good morning', te: 'శుభోదయం', hi: 'सुप्रभात' },
  goodAfternoon: { en: 'Good afternoon', te: 'శుభ మధ్యాహ్నం', hi: 'नमस्कार' },
  goodEvening: { en: 'Good evening', te: 'శుభ సాయంత్రం', hi: 'शुभ संध्या' },
  safe: { en: 'Safe', te: 'సురక్షితం', hi: 'सुरक्षित' },
  careful: { en: 'Be careful', te: 'జాగ్రత్త', hi: 'सावधान' },
  unsafe: { en: 'Unsafe', te: 'అసురక్షితం', hi: 'असुरक्षित' },
  safetyScore: { en: 'Safety score', te: 'భద్రత స్కోరు', hi: 'सुरक्षा स्कोर' },
  amISafe: { en: 'Am I safe here?', te: 'నేను ఇక్కడ సురక్షితమేనా?', hi: 'क्या मैं यहाँ सुरक्षित हूँ?' },
  trustedCircle: { en: 'Trusted circle', te: 'నమ్మకమైన వాళ్ళు', hi: 'भरोसेमंद लोग' },
  quickActions: { en: 'Quick actions', te: 'త్వరిత చర్యలు', hi: 'त्वरित कार्य' },
  today: { en: 'Today', te: 'ఈరోజు', hi: 'आज' },
  notDiagnosis: { en: 'This is not a diagnosis. When in doubt, see a doctor or call 108.', te: 'ఇది రోగ నిర్ధారణ కాదు. అనుమానం ఉంటే డాక్టర్‌ను కలవండి లేదా 108కి కాల్ చేయండి.', hi: 'यह निदान नहीं है। संदेह हो तो डॉक्टर से मिलें या 108 पर कॉल करें।' },
  notLegalAdvice: { en: 'This is information, not legal advice. Free legal aid: call 15100 (NALSA).', te: 'ఇది సమాచారం మాత్రమే, న్యాయ సలహా కాదు. ఉచిత న్యాయ సహాయం: 15100 (NALSA).', hi: 'यह जानकारी है, कानूनी सलाह नहीं। मुफ़्त कानूनी सहायता: 15100 (NALSA)।' },
  dangerSign: { en: 'Danger sign · see a doctor now', te: 'ప్రమాద సంకేతం · వెంటనే డాక్టర్‌ను కలవండి', hi: 'खतरे का संकेत · अभी डॉक्टर से मिलें' },
  call108: { en: 'Call 108 ambulance', te: '108 అంబులెన్స్‌కు కాల్', hi: '108 एम्बुलेंस को कॉल' },
  incomingCall: { en: 'Incoming call…', te: 'ఇన్‌కమింగ్ కాల్…', hi: 'इनकमिंग कॉल…' },
  accept: { en: 'Accept', te: 'స్వీకరించు', hi: 'उठाएँ' },
  decline: { en: 'Decline', te: 'తిరస్కరించు', hi: 'काटें' },
  reachedSafely: { en: 'Reached safely', te: 'సురక్షితంగా చేరాను', hi: 'सुरक्षित पहुँच गई' },
  offline: { en: 'Offline', te: 'ఆఫ్‌లైన్', hi: 'ऑफ़लाइन' },
  online: { en: 'Online', te: 'ఆన్‌లైన్', hi: 'ऑनलाइन' },
  worksToday: { en: 'Works today', te: 'ఇప్పుడే పనిచేస్తుంది', hi: 'अभी काम करता है' },
  demoTag: { en: 'Demo', te: 'డెమో', hi: 'डेमो' },
  planned: { en: 'Planned', te: 'ప్రణాళికలో', hi: 'योजना में' },
  androidOnly: { en: 'Android app', te: 'Android యాప్', hi: 'Android ऐप' },
  lightTheme: { en: 'Light', te: 'లైట్', hi: 'लाइट' },
  darkTheme: { en: 'Dark', te: 'డార్క్', hi: 'डार्क' },
  search: { en: 'Search', te: 'వెతకండి', hi: 'खोजें' },
  seeAll: { en: 'See all', te: 'అన్నీ చూడండి', hi: 'सभी देखें' },
};

const listeners = new Set();
let current = 'en';

export function initLang() {
  const s = store.get('settings') || {};
  current = s.lang || (navigator.language || 'en').slice(0, 2);
  if (!LANGS.some((l) => l.code === current)) current = 'en';
  document.documentElement.lang = current;
}

export const lang = () => current;
export const speechLang = (code = current) => LANGS.find((l) => l.code === code)?.speech || 'en-IN';

export function setLang(code) {
  if (!LANGS.some((l) => l.code === code)) return;
  current = code;
  document.documentElement.lang = code;
  store.update('settings', (s) => ({ ...s, lang: code }), {});
  listeners.forEach((fn) => fn(code));
}
export const onLang = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Translate a dictionary key. */
export function t(key, vars) {
  const e = D[key];
  let s = e ? e[current] || e.en : key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
}

/** Pick from an inline {en, te, hi} object (falls back to English). */
export function L(obj) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[current] || obj.en || '';
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 12 ? t('goodMorning') : h < 17 ? t('goodAfternoon') : t('goodEvening');
}
