// Telugu / Hindi / English strings shared by the iPhone app, the watch (exported to Localizable.xcstrings)
// and the admin portal. ⚠ Safety-critical strings (marked `critical`) need a native-speaker review before
// launch — tracked in docs/REVIEWS.md.
export type Lang = 'en' | 'te' | 'hi';
export type Entry = { en: string; te: string; hi: string; critical?: boolean };

export const LANGS: { code: Lang; label: string; name: string; speech: string }[] = [
  { code: 'en', label: 'EN', name: 'English', speech: 'en-IN' },
  { code: 'te', label: 'తె', name: 'తెలుగు', speech: 'te-IN' },
  { code: 'hi', label: 'हि', name: 'हिन्दी', speech: 'hi-IN' },
];

export const STRINGS = {
  appName: { en: 'MOTHER:001', te: 'MOTHER:001', hi: 'MOTHER:001' },
  tagline: { en: 'Protect · Locate · Nurture · Empower', te: 'రక్షణ · స్థానం · సంరక్షణ · సాధికారత', hi: 'सुरक्षा · स्थान · देखभाल · सशक्तिकरण' },
  // tabs
  tabShield: { en: 'Shield', te: 'రక్ష', hi: 'रक्षा' },
  tabMap: { en: 'Safe Map', te: 'సేఫ్ మ్యాప్', hi: 'सेफ मैप' },
  tabMother: { en: 'Mother', te: 'అమ్మ', hi: 'माँ' },
  tabYojana: { en: 'Yojana', te: 'యోజన', hi: 'योजना' },
  tabSakhi: { en: 'Sakhi', te: 'సఖి', hi: 'सखी' },
  askSakhi: { en: 'Ask Sakhi or search', te: 'సఖిని అడగండి లేదా వెతకండి', hi: 'सखी से पूछें या खोजें' },
  // SOS
  holdSos: { en: 'Hold 3 s for SOS', te: 'SOS కోసం 3 సె. నొక్కి ఉంచండి', hi: 'SOS के लिए 3 सेकंड दबाए रखें', critical: true },
  keepHolding: { en: 'Keep holding…', te: 'నొక్కి ఉంచండి…', hi: 'दबाए रखें…', critical: true },
  sosActive: { en: 'SOS active', te: 'SOS యాక్టివ్', hi: 'SOS सक्रिय', critical: true },
  helpOnWay: { en: 'Your circle is being alerted', te: 'మీ వాళ్లకు సమాచారం వెళ్తోంది', hi: 'आपके अपनों को सूचना जा रही है', critical: true },
  cancelSos: { en: 'Cancel SOS', te: 'SOS రద్దు చేయండి', hi: 'SOS रद्द करें', critical: true },
  sosCancelled: { en: 'SOS cancelled', te: 'SOS రద్దు అయింది', hi: 'SOS रद्द हुआ', critical: true },
  countdownTitle: { en: 'Starting SOS', te: 'SOS మొదలవుతోంది', hi: 'SOS शुरू हो रहा है', critical: true },
  countdownSub: { en: 'Enter your PIN to cancel', te: 'రద్దు చేయడానికి మీ PIN ఇవ్వండి', hi: 'रद्द करने के लिए अपना PIN डालें', critical: true },
  areYouOk: { en: 'Are you okay?', te: 'మీరు బాగున్నారా?', hi: 'क्या आप ठीक हैं?', critical: true },
  imOk: { en: "I'm OK", te: 'నేను బాగున్నాను', hi: 'मैं ठीक हूँ', critical: true },
  needHelp: { en: 'Need help', te: 'సహాయం కావాలి', hi: 'मदद चाहिए', critical: true },
  helpCalled: { en: 'Help is being called', te: 'సహాయం కోసం కాల్ చేస్తున్నాం', hi: 'मदद बुलाई जा रही है', critical: true },
  sendingLocation: { en: 'Sending your location', te: 'మీ స్థానం పంపుతున్నాం', hi: 'आपकी लोकेशन भेजी जा रही है', critical: true },
  silentSos: { en: 'Silent SOS', te: 'నిశ్శబ్ద SOS', hi: 'साइलेंट SOS', critical: true },
  medicalSos: { en: 'Medical SOS', te: 'వైద్య SOS', hi: 'मेडिकल SOS', critical: true },
  call112: { en: 'Call 112', te: '112కి కాల్', hi: '112 पर कॉल', critical: true },
  call108: { en: 'Call 108 ambulance', te: '108 అంబులెన్స్‌కు కాల్', hi: '108 एम्बुलेंस को कॉल', critical: true },
  callNow: { en: 'Call now', te: 'ఇప్పుడే కాల్', hi: 'अभी कॉल करें', critical: true },
  fakeCall: { en: 'Fake call', te: 'నకిలీ కాల్', hi: 'नकली कॉल' },
  walkWithMe: { en: 'Walk With Me', te: 'నాతో నడవండి', hi: 'मेरे साथ चलें' },
  shareLocation: { en: 'Share location', te: 'స్థానం షేర్', hi: 'लोकेशन शेयर' },
  imSafe: { en: "I'm safe", te: 'నేను సురక్షితం', hi: 'मैं सुरक्षित हूँ' },
  protected: { en: 'Protected', te: 'రక్షణలో ఉన్నారు', hi: 'सुरक्षित' },
  phoneConnected: { en: 'iPhone connected', te: 'iPhone కనెక్ట్ అయింది', hi: 'iPhone जुड़ा है' },
  phoneUnreachable: { en: 'iPhone not reachable', te: 'iPhone అందుబాటులో లేదు', hi: 'iPhone उपलब्ध नहीं' },
  demoBanner: { en: 'Demo mode · no real emergency calls', te: 'డెమో మోడ్ · నిజమైన అత్యవసర కాల్స్ లేవు', hi: 'डेमो मोड · कोई असली आपात कॉल नहीं', critical: true },
  // PIN
  enterPin: { en: 'Enter PIN', te: 'PIN ఇవ్వండి', hi: 'PIN डालें' },
  wrongPin: { en: 'Wrong PIN', te: 'తప్పు PIN', hi: 'गलत PIN' },
  tooManyTries: { en: 'Too many tries — wait {s} s', te: 'చాలా ప్రయత్నాలు — {s} సె. ఆగండి', hi: 'बहुत प्रयास — {s} सेकंड रुकें' },
  normalPin: { en: 'Normal PIN', te: 'సాధారణ PIN', hi: 'सामान्य PIN' },
  sosPin: { en: 'SOS PIN', te: 'SOS PIN', hi: 'SOS PIN' },
  pinExplain: { en: 'Normal PIN opens the app. SOS PIN opens it too, but silently calls for help.', te: 'సాధారణ PIN యాప్ తెరుస్తుంది. SOS PIN కూడా తెరుస్తుంది, కానీ నిశ్శబ్దంగా సహాయం కోరుతుంది.', hi: 'सामान्य PIN ऐप खोलता है। SOS PIN भी खोलता है, लेकिन चुपचाप मदद बुलाता है।', critical: true },
  // generic
  next: { en: 'Next', te: 'తర్వాత', hi: 'आगे' },
  back: { en: 'Back', te: 'వెనక్కి', hi: 'पीछे' },
  skip: { en: 'Skip', te: 'దాటవేయి', hi: 'छोड़ें' },
  done: { en: 'Done', te: 'పూర్తి', hi: 'पूरा' },
  save: { en: 'Save', te: 'సేవ్', hi: 'सहेजें' },
  cancel: { en: 'Cancel', te: 'రద్దు', hi: 'रद्द' },
  close: { en: 'Close', te: 'మూసివేయి', hi: 'बंद करें' },
  start: { en: 'Start', te: 'ప్రారంభించు', hi: 'शुरू करें' },
  stop: { en: 'Stop', te: 'ఆపు', hi: 'रोकें' },
  settings: { en: 'Settings', te: 'సెట్టింగ్స్', hi: 'सेटिंग्स' },
  safe: { en: 'Safe', te: 'సురక్షితం', hi: 'सुरक्षित' },
  careful: { en: 'Be careful', te: 'జాగ్రత్త', hi: 'सावधान' },
  unsafe: { en: 'Unsafe', te: 'అసురక్షితం', hi: 'असुरक्षित' },
  amISafe: { en: 'Am I safe here?', te: 'నేను ఇక్కడ సురక్షితమేనా?', hi: 'क्या मैं यहाँ सुरक्षित हूँ?' },
  trustedCircle: { en: 'Trusted circle', te: 'నమ్మకమైన వాళ్ళు', hi: 'भरोसेमंद लोग' },
  quickActions: { en: 'Quick actions', te: 'త్వరిత చర్యలు', hi: 'त्वरित कार्य' },
  notDiagnosis: { en: 'This is not a diagnosis. When in doubt, see a doctor or call 108.', te: 'ఇది రోగ నిర్ధారణ కాదు. అనుమానం ఉంటే డాక్టర్‌ను కలవండి లేదా 108కి కాల్ చేయండి.', hi: 'यह निदान नहीं है। संदेह हो तो डॉक्टर से मिलें या 108 पर कॉल करें।', critical: true },
  notLegalAdvice: { en: 'This is information, not legal advice. Free legal aid: call 15100 (NALSA).', te: 'ఇది సమాచారం మాత్రమే, న్యాయ సలహా కాదు. ఉచిత న్యాయ సహాయం: 15100 (NALSA).', hi: 'यह जानकारी है, कानूनी सलाह नहीं। मुफ़्त कानूनी सहायता: 15100 (NALSA)।' },
  dangerSign: { en: 'Danger sign · see a doctor now', te: 'ప్రమాద సంకేతం · వెంటనే డాక్టర్‌ను కలవండి', hi: 'खतरे का संकेत · अभी डॉक्टर से मिलें', critical: true },
  unverified: { en: 'Unverified', te: 'ధృవీకరించలేదు', hi: 'असत्यापित' },
  verified: { en: 'Verified', te: 'ధృవీకరించబడింది', hi: 'सत्यापित' },
  needsReview: { en: 'Needs professional review', te: 'నిపుణుల సమీక్ష అవసరం', hi: 'विशेषज्ञ समीक्षा आवश्यक' },
  offline: { en: 'Offline', te: 'ఆఫ్‌లైన్', hi: 'ऑफ़लाइन' },
  online: { en: 'Online', te: 'ఆన్‌లైన్', hi: 'ऑनलाइन' },
  goodMorning: { en: 'Good morning', te: 'శుభోదయం', hi: 'सुप्रभात' },
  goodAfternoon: { en: 'Good afternoon', te: 'శుభ మధ్యాహ్నం', hi: 'नमस्कार' },
  goodEvening: { en: 'Good evening', te: 'శుభ సాయంత్రం', hi: 'शुभ संध्या' },
} satisfies Record<string, Entry>;

export type StringKey = keyof typeof STRINGS;

export function t(key: StringKey, lang: Lang = 'en', vars?: Record<string, string | number>): string {
  const e = STRINGS[key] as Entry | undefined;
  let s = e ? e[lang] || e.en : String(key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
/** Pick the right language from a {en, te, hi} object. */
export const L = (obj: Partial<Entry> | string | null | undefined, lang: Lang = 'en'): string => (typeof obj === 'string' ? obj : (obj?.[lang] || obj?.en || ''));

export function greeting(lang: Lang, d: Date = new Date()): string {
  const h = d.getHours();
  return t(h < 12 ? 'goodMorning' : h < 17 ? 'goodAfternoon' : 'goodEvening', lang);
}

/** Missing translations (used by the content-pack checks and a unit test). */
export const missingTranslations = (): string[] => Object.entries(STRINGS).filter(([, e]) => !e.en || !e.te || !e.hi).map(([k]) => k);
