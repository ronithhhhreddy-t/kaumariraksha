// The sidebar / drawer menu, the same 30 items as the iPhone and Android app (apps/mobile/src/nav/config.ts):
// HOME · EMERGENCY · TRAVEL SAFE · STAY PRIVATE · HELP & RIGHTS · ACCOUNT. Every item points at a real route in
// routes.js (tests/nav.test.js checks this). Items that are a section of an existing page (Silent SOS and SOS
// History on the SOS page, Medical ID in the profile) use ?focus=<section>: the router scrolls to
// [data-focus="<section>"] after the page renders.

const T = (en, te, hi) => ({ en, te, hi });
const I = (id, label, path, icon, focus, hint) => ({ id, label, path, icon, focus: focus || null, hint: hint || null, href: `#${path}${focus ? `?focus=${focus}` : ''}` });

export const NAV = [
  { id: 'dashboard', title: T('Home', 'హోమ్', 'होम'), icon: 'house', items: [I('dashboard', T('Home', 'హోమ్', 'होम'), '/home', 'house')] },
  { id: 'emergency', title: T('Emergency', 'అత్యవసరం', 'आपातकाल'), icon: 'siren', items: [
    I('sos', T('SOS', 'SOS', 'SOS'), '/shield/sos', 'siren', null, T('Loud · Silent · Medical', 'శబ్దంతో · నిశ్శబ్దంగా · వైద్య', 'आवाज़ · साइलेंट · मेडिकल')),
    I('contacts', T('Trusted Contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क'), '/shield/contacts', 'users', null, T('Who is alerted first', 'ముందు ఎవరికి తెలియాలి', 'सबसे पहले किसे ख़बर हो')),
    I('walk', T('Walk With Me', 'నాతో నడువు', 'मेरे साथ चलो'), '/shield/walk', 'footprints', null, T('Journey + arrival timer', 'ప్రయాణం + చేరిక టైమర్', 'सफ़र + पहुँच टाइमर')),
    I('fake-call', T('Fake Call', 'నకిలీ కాల్', 'नकली कॉल'), '/shield/fake-call', 'phone-incoming', null, T('A way out of a bad moment', 'ఇబ్బంది నుండి బయటపడే దారి', 'मुश्किल पल से निकलने का रास्ता')),
    I('safe-mode', T('Scream & Voice Alert', 'అరుపు & వాయిస్ హెచ్చరిక', 'चीख़ और आवाज़ अलर्ट'), '/shield/safe-mode', 'audio-lines', null, T('Listens for screams and help words', 'అరుపులు, సహాయ పదాలు వింటుంది', 'चीख़ और मदद के शब्द सुनता है')),
    I('medical', T('Medical ID', 'మెడికల్ ID', 'मेडिकल ID'), '/settings', 'heart-pulse', 'medical', T('Blood group, allergies', 'రక్త గ్రూప్, అలర్జీలు', 'ब्लड ग्रुप, एलर्जी')),
    I('helplines', T('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'), '/shield/helplines', 'phone-call', null, T('112 · 181 · 1930', '112 · 181 · 1930', '112 · 181 · 1930')),
    I('history', T('SOS History', 'SOS చరిత్ర', 'SOS इतिहास'), '/shield/sos', 'history', 'history'),
  ] },
  { id: 'travel', title: T('Travel Safe', 'సురక్షిత ప్రయాణం', 'सुरक्षित सफ़र'), icon: 'map', items: [
    I('map', T('Safe Map', 'సేఫ్ మ్యాప్', 'सेफ़ मैप'), '/map', 'map', null, T('Search, directions, safety', 'వెతకడం, దారులు, భద్రత', 'खोज, रास्ता, सुरक्षा')),
    I('route', T('Safer Routes', 'సురక్షిత మార్గాలు', 'सुरक्षित रास्ते'), '/map/route', 'route', null, T('Safety check along the way', 'దారి పొడవునా భద్రత', 'रास्ते भर सुरक्षा जाँच')),
    I('help-points', T('Nearby Help', 'దగ్గరి సహాయం', 'पास की मदद'), '/map/safe-spaces', 'hospital', null, T('Police, hospitals, safe spaces', 'పోలీస్, ఆసుపత్రి, సురక్షిత స్థలాలు', 'पुलिस, अस्पताल, सुरक्षित जगहें')),
    I('trips', T('Trips & Cab Log', 'ప్రయాణాలు & క్యాబ్', 'यात्रा और कैब'), '/map/trip', 'car', null, T('Share the vehicle and trip', 'వాహనం, ప్రయాణం పంచుకోండి', 'वाहन और यात्रा साझा करें')),
    I('report', T('Report Unsafe Spot', 'అసురక్షిత చోటు నివేదించండి', 'असुरक्षित जगह बताएँ'), '/map/report', 'flag'),
  ] },
  { id: 'private', title: T('Stay Private', 'గోప్యంగా ఉండండి', 'निजी रहें'), icon: 'eye-off', items: [
    I('tracker-scan', T('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन'), '/private/tracker-scan', 'bluetooth', null, T('Hidden AirTag or Tile following you?', 'దాచిన AirTag / Tile వెంటాడుతోందా?', 'छिपा AirTag / Tile पीछा कर रहा?')),
    I('privacy-check', T('Phone Privacy Check', 'ఫోన్ గోప్యత తనిఖీ', 'फ़ोन प्राइवेसी जाँच'), '/private/privacy-check', 'smartphone', null, T('Spy apps, shared location', 'స్పై యాప్‌లు, లొకేషన్ షేరింగ్', 'जासूसी ऐप, लोकेशन शेयरिंग')),
    I('camera-check', T('Hidden Camera Check', 'దాచిన కెమెరా తనిఖీ', 'छिपा कैमरा जाँच'), '/private/camera-check', 'video-off', null, T('Hotel rooms, trial rooms', 'హోటల్, ట్రయల్ రూమ్', 'होटल, ट्रायल रूम')),
    I('scam', T('Scam Check', 'మోసం తనిఖీ', 'धोखाधड़ी जाँच'), '/sakhi/scam', 'scan-search', null, T('Paste a message or link', 'సందేశం లేదా లింక్ పెట్టండి', 'मैसेज या लिंक डालें')),
    I('online-harm', T('Online Abuse Help', 'ఆన్‌లైన్ వేధింపు సహాయం', 'ऑनलाइन उत्पीड़न मदद'), '/sakhi/online-harm', 'image-off', null, T('Photos, threats, stalking', 'ఫోటోలు, బెదిరింపులు, వెంటాడటం', 'तस्वीरें, धमकी, पीछा')),
  ] },
  { id: 'support', title: T('Help & Rights', 'సహాయం & హక్కులు', 'मदद और अधिकार'), icon: 'sparkles', items: [
    I('sakhi', T('Ask Sakhi', 'సఖిని అడగండి', 'सखी से पूछें'), '/sakhi', 'messages-square', null, T('Private AI helper, in this browser', 'బ్రౌజర్‌లోనే ప్రైవేట్ AI', 'ब्राउज़र में ही निजी AI')),
    I('rights-qa', T('Offline Rights Q&A', 'ఆఫ్‌లైన్ హక్కుల Q&A', 'ऑफ़लाइन अधिकार Q&A'), '/rights', 'book-open', null, T('50 verified Q&A + 181/112/1098', '50 Q&A + 181/112/1098', '50 Q&A + 181/112/1098')),
    I('maternal-care', T('Maternal & Child Care', 'తల్లి & శిశు సంరక్షణ', 'मातृ एवं शिशु देखभाल'), '/care', 'heart-pulse', null, T('ANC · Vaccines · Danger Check', 'ANC · టీకాలు · ప్రమాద తనిఖీ', 'ANC · टीके · खतरा जाँच')),
    I('legal', T('Know Your Rights', 'మీ హక్కులు', 'अपने अधिकार जानें'), '/sakhi/legal', 'scale', null, T('Laws in simple words', 'సులభమైన మాటల్లో చట్టాలు', 'आसान शब्दों में क़ानून')),
    I('complaint', T('Draft a Complaint', 'ఫిర్యాదు రాయండి', 'शिकायत लिखें'), '/sakhi/complaint', 'file-pen', null, T('Police, workplace, cyber', 'పోలీస్, ఆఫీస్, సైబర్', 'पुलिस, दफ़्तर, साइबर')),
    I('vault', T('Safety Vault', 'సేఫ్టీ వాల్ట్', 'सेफ़्टी वॉल्ट'), '/vault', 'folder-lock', null, T('Evidence, journal, safety plan', 'సాక్ష్యం, డైరీ, ప్రణాళిక', 'सबूत, डायरी, सुरक्षा योजना')),
  ] },
  { id: 'account', title: T('Account', 'ఖాతా', 'खाता'), icon: 'user-round', items: [
    I('my-account', T('My Account', 'నా ఖాతా', 'मेरा खाता'), '/settings', 'user-round'),
    I('settings', T('Settings', 'సెట్టింగ్‌లు', 'सेटिंग्स'), '/settings/security', 'settings', null, T('PINs, disguise, theme', 'PINలు, మారువేషం, థీమ్', 'PIN, छद्मवेश, थीम')),
    I('privacy', T('Privacy & Permissions', 'గోప్యత & అనుమతులు', 'गोपनीयता और अनुमतियाँ'), '/settings/permissions', 'shield-check'),
    I('notifications', T('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), '/account/notifications', 'bell'),
    I('offline', T('Offline & Sync', 'ఆఫ్‌లైన్ & సింక్', 'ऑफ़लाइन और सिंक'), '/shield/offline', 'wifi-off', null, T('Works with no internet', 'ఇంటర్నెట్ లేకున్నా పనిచేస్తుంది', 'बिना इंटरनेट भी चलता है')),
    I('demo', T('Demo Mode', 'డెమో మోడ్', 'डेमो मोड'), '/settings/demo', 'wand-sparkles'),
    I('help', T('Help & About', 'సహాయం & గురించి', 'मदद और जानकारी'), '/help', 'life-buoy'),
  ] },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.id })));

/** The menu section + item for a route (and optional focus), for breadcrumbs and the active indicator. */
export function navFor(path, focus = null) {
  for (const s of NAV) {
    const hit = s.items.find((i) => i.path === path && i.focus === focus) || (focus ? null : s.items.find((i) => i.path === path && !i.focus));
    if (hit) return { section: s, item: hit };
  }
  if (focus) return navFor(path, null);
  for (const s of NAV) { const hit = s.items.find((i) => path.startsWith(i.path + '/') && i.path !== '/'); if (hit) return { section: s, item: null }; }
  return null;
}

/** Case- and script-insensitive filter over every language's label, hint and section title. */
export function searchNav(q) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return NAV;
  const hay = (s, i) => [...Object.values(i.label), ...Object.values(i.hint || {}), ...Object.values(s.title)];
  return NAV.map((s) => ({ ...s, items: s.items.filter((i) => hay(s, i).some((v) => v.toLowerCase().includes(needle))) }))
    .filter((s) => s.items.length);
}

/* ───────── Sakhi's app guide, as this web app really is ─────────
   Feature ids are the same as the phone app's menu ids (packages/core/src/sakhi/app-guide.ts). Screens reached from
   inside another page keep their own link here, so Sakhi can still open them. */
export const EXTRA_HREFS = {
  'shield-status': '#/shield',
  'silent-sos': '#/shield/sos?focus=silent',
  arrival: '#/shield/walk?focus=arrival',
  voice: '#/shield/voice',
  triggers: '#/shield/triggers',
  accessibility: '#/shield/accessibility',
  cab: '#/map/trip?focus=cab',
  'safe-spaces': '#/map/safe-spaces',
  'safety-plan': '#/sakhi/safety-plan',
  journal: '#/sakhi/journal',
  permissions: '#/settings/permissions',
  downloads: '#/settings/offline',
  about: '#/settings/about',
};
/** Link for a feature id, only if this app has it (anything else returns null: no route injection). */
export const featureHref = (id) => ALL_ITEMS.find((i) => i.id === id)?.href ?? EXTRA_HREFS[id] ?? null;

const INSIDE = {
  'silent-sos': ['sos', T('Silent SOS', 'నిశ్శబ్ద SOS', 'साइलेंट SOS')],
  arrival: ['walk', T('Arrival timer', 'చేరిక టైమర్', 'पहुँच टाइमर')],
  voice: ['safe-mode', T('Voice SOS & code word', 'వాయిస్ SOS & కోడ్ పదం', 'वॉइस SOS और कोड वर्ड')],
  cab: ['trips', T('Number plate', 'నంబర్ ప్లేట్', 'नंबर प्लेट')],
  'safe-spaces': ['help-points', T('Safe spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित स्थान')],
  'safety-plan': ['vault', T('Safety plan', 'భద్రత ప్రణాళిక', 'सुरक्षा योजना')],
  journal: ['vault', T('Journal', 'డైరీ', 'डायरी')],
  permissions: ['privacy', T('Permissions', 'అనుమతులు', 'अनुमतियाँ')],
  downloads: ['offline', T('Offline pack', 'ఆఫ్‌లైన్ ప్యాక్', 'ऑफ़लाइन पैक')],
  about: ['help', T('About', 'గురించి', 'जानकारी')],
};
/** "Menu ☰ → Stay Private → Tracker Scan" in her language, or null when this app does not have it. */
export function whereInApp(id, lang = 'en') {
  const inside = INSIDE[id];
  if (inside) { const parent = whereInApp(inside[0], lang); return parent ? `${parent} → ${inside[1][lang]}` : null; }
  if (id === 'shield-status') return lang === 'te' ? 'రక్షణ ట్యాబ్' : lang === 'hi' ? 'सुरक्षा टैब' : 'the Protect tab';
  const item = ALL_ITEMS.find((i) => i.id === id);
  if (!item) return null;
  const g = NAV.find((x) => x.id === item.group);
  const menu = lang === 'te' ? 'మెనూ ☰' : lang === 'hi' ? 'मेनू ☰' : 'Menu ☰';
  return g.id === 'dashboard' ? item.label[lang] : `${menu} → ${g.title[lang]} → ${item.label[lang]}`;
}
export const appGuideView = () => ({
  available: [...ALL_ITEMS.map((i) => i.id), ...Object.keys(EXTRA_HREFS)],
  name: (id, lang) => ALL_ITEMS.find((i) => i.id === id)?.label[lang] ?? null,
  where: whereInApp,
  aka: Object.fromEntries(ALL_ITEMS.map((i) => [i.id, [...Object.values(i.label), ...Object.values(i.hint || {})].filter((w) => w.length > 3)])),
});
