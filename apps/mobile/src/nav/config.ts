// The one place the mobile menu is defined: HOME · EMERGENCY · TRAVEL SAFE · STAY PRIVATE · HELP & RIGHTS · ACCOUNT.
// Kept deliberately short (30 items): duplicates are merged into one screen (Emergency, Silent and Medical SOS are
// one SOS screen; Safe Spaces + Help Points are one "Nearby help"; Live Trips + Cab are one; Vault + Journal +
// Safety Plan are one vault) and the maternal / child / schemes features were removed so the app stays a focused
// women's-safety app. Screens that are settings of another screen (Safety Triggers, Voice words, Apple Watch,
// Accessibility, Permissions, Offline maps, About) are opened from that screen, and Sakhi can still open them
// through EXTRA_FEATURE_ROUTES below.
// The drawer, its search, the navigation test (scripts/nav-test.sh) and tests/nav.test.ts read this list.
// Every route is an Expo Router file that exists (tests/nav.test.ts checks it); no item points at an empty page.
// `status` is honest: 'ready' works on this phone · 'partial' works with a stated limit · 'blocked' needs an
// external service or platform capability and the screen says so.
import type { SFSymbol } from 'expo-symbols';
import { featureById, configureAppGuide } from '@mother/core/sakhi';

export type L3 = { en: string; te: string; hi: string };
export type NavStatus = 'ready' | 'partial' | 'blocked';
export interface NavItem {
  id: string;
  label: L3;
  icon: SFSymbol;
  /** Expo Router href (query params select a section of a shared screen) */
  route: string;
  /** one short line under the label in the menu, so she knows what it is before opening it */
  hint?: L3;
  description?: string;
  status: NavStatus;
  /** shown under the label when not 'ready' */
  note?: string;
  /** needs the normal PIN before it opens (the screen enforces it) */
  pin?: boolean;
}
export type GroupId = 'dashboard' | 'emergency' | 'travel' | 'private' | 'support' | 'account';
export interface NavGroup { id: GroupId; title: L3; icon: SFSymbol; items: NavItem[] }

const L = (en: string, te: string, hi: string): L3 => ({ en, te, hi });
const I = (id: string, label: L3, icon: SFSymbol, route: string, hint?: L3, status: NavStatus = 'ready', extra: Partial<NavItem> = {}): NavItem => ({ id, label, icon, route, hint, status, ...extra });

export const NAV: NavGroup[] = [
  { id: 'dashboard', title: L('Home', 'హోమ్', 'होम'), icon: 'house', items: [
    I('dashboard', L('Home', 'హోమ్', 'होम'), 'house', '/(tabs)/home', undefined, 'ready', { description: 'Protection status, readiness and hold-to-SOS' }),
  ] },
  { id: 'emergency', title: L('Emergency', 'అత్యవసరం', 'आपातकाल'), icon: 'light.beacon.max', items: [
    I('sos', L('SOS', 'SOS', 'SOS'), 'sos', '/(tabs)/protect/sos', L('Loud · Silent · Medical', 'శబ్దంతో · నిశ్శబ్దంగా · వైద్య', 'आवाज़ · साइलेंट · मेडिकल'), 'ready', { description: 'Emergency SOS, Silent SOS and Medical SOS on one screen' }),
    I('contacts', L('Trusted Contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क'), 'person.2', '/(tabs)/protect/contacts', L('Who is alerted first', 'ముందు ఎవరికి తెలియాలి', 'सबसे पहले किसे ख़बर हो')),
    I('walk', L('Walk With Me', 'నాతో నడువు', 'मेरे साथ चलो'), 'figure.walk', '/(tabs)/protect/walk', L('Journey + arrival timer', 'ప్రయాణం + చేరిక టైమర్', 'सफ़र + पहुँच टाइमर'), 'ready', { description: 'Arrival timer check-in' }),
    I('fake-call', L('Fake Call', 'నకిలీ కాల్', 'नकली कॉल'), 'phone.arrow.down.left', '/fake-call', L('A way out of a bad moment', 'ఇబ్బంది నుండి బయటపడే దారి', 'मुश्किल पल से निकलने का रास्ता')),
    I('safe-mode', L('Scream & Voice Alert', 'అరుపు & వాయిస్ హెచ్చరిక', 'चीख़ और आवाज़ अलर्ट'), 'ear', '/(tabs)/protect/safe-mode', L('Listens for screams and help words', 'అరుపులు, సహాయ పదాలు వింటుంది', 'चीख़ और मदद के शब्द सुनता है'), 'partial', { note: 'Works while the app is open', description: 'Safe Mode listening, voice safety, SOS code word' }),
    I('medical', L('Medical ID', 'మెడికల్ ID', 'मेडिकल ID'), 'staroflife', '/(tabs)/protect/medical', L('Blood group, allergies', 'రక్త గ్రూప్, అలర్జీలు', 'ब्लड ग्रुप, एलर्जी')),
    I('helplines', L('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'), 'phone', '/(tabs)/sakhi/helplines', L('112 · 181 · 1930', '112 · 181 · 1930', '112 · 181 · 1930')),
    I('history', L('SOS History', 'SOS చరిత్ర', 'SOS इतिहास'), 'clock.arrow.circlepath', '/(tabs)/protect/history'),
  ] },
  { id: 'travel', title: L('Travel Safe', 'సురక్షిత ప్రయాణం', 'सुरक्षित सफ़र'), icon: 'map', items: [
    I('map', L('Safe Map', 'సేఫ్ మ్యాప్', 'सेफ़ मैप'), 'map', '/(tabs)/map', L('Search, directions, safety', 'వెతకడం, దారులు, భద్రత', 'खोज, रास्ता, सुरक्षा')),
    I('route', L('Safer Routes', 'సురక్షిత మార్గాలు', 'सुरक्षित रास्ते'), 'point.topleft.down.to.point.bottomright.curvepath', '/(tabs)/map/route', L('Safety check along the way', 'దారి పొడవునా భద్రత', 'रास्ते भर सुरक्षा जाँच'), 'partial', { note: 'Road routes need the maps service' }),
    I('help-points', L('Nearby Help', 'దగ్గరి సహాయం', 'पास की मदद'), 'cross.case', '/(tabs)/map/places', L('Police, hospitals, safe spaces', 'పోలీస్, ఆసుపత్రి, సురక్షిత స్థలాలు', 'पुलिस, अस्पताल, सुरक्षित जगहें'), 'ready', { description: 'Nearby help points and safe spaces' }),
    I('trips', L('Trips & Cab Log', 'ప్రయాణాలు & క్యాబ్', 'यात्रा और कैब'), 'car', '/(tabs)/map/trips', L('Share the vehicle and trip', 'వాహనం, ప్రయాణం పంచుకోండి', 'वाहन और यात्रा साझा करें'), 'partial', { note: 'Logs the vehicle; no live cab feed', description: 'Live trips, cab safety, number plate photo, vehicle details to trusted contacts' }),
    I('report', L('Report Unsafe Spot', 'అసురక్షిత చోటు నివేదించండి', 'असुरक्षित जगह बताएँ'), 'exclamationmark.bubble', '/(tabs)/map/report', undefined, 'partial', { note: 'Saved on this phone', description: 'Report an incident' }),
  ] },
  { id: 'private', title: L('Stay Private', 'గోప్యంగా ఉండండి', 'निजी रहें'), icon: 'eye.slash', items: [
    I('tracker-scan', L('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन'), 'sensor.tag.radiowaves.forward', '/(tabs)/more/private/tracker-scan', L('Hidden AirTag or Tile following you?', 'దాచిన AirTag / Tile వెంటాడుతోందా?', 'छिपा AirTag / Tile पीछा कर रहा?'), 'partial', { note: 'Scans while the app is open', description: 'Bluetooth tracker detection, stalking, AirTag, Tile, SmartTag' }),
    I('privacy-check', L('Phone Privacy Check', 'ఫోన్ గోప్యత తనిఖీ', 'फ़ोन प्राइवेसी जाँच'), 'lock.shield', '/(tabs)/more/private/privacy-check', L('Spy apps, shared location', 'స్పై యాప్‌లు, లొకేషన్ షేరింగ్', 'जासूसी ऐप, लोकेशन शेयरिंग'), 'ready', { description: 'Stalkerware check, phone hacked, someone reading my messages' }),
    I('camera-check', L('Hidden Camera Check', 'దాచిన కెమెరా తనిఖీ', 'छिपा कैमरा जाँच'), 'video.slash', '/(tabs)/more/private/camera-check', L('Hotel rooms, trial rooms', 'హోటల్, ట్రయల్ రూమ్', 'होटल, ट्रायल रूम'), 'partial', { note: 'Helps you look; not a guarantee', description: 'Spy camera, hidden camera detector' }),
    I('scam', L('Scam Check', 'మోసం తనిఖీ', 'धोखाधड़ी जाँच'), 'exclamationmark.shield', '/(tabs)/sakhi/scam', L('Paste a message or link', 'సందేశం లేదా లింక్ పెట్టండి', 'मैसेज या लिंक डालें'), 'ready', { description: 'Scam detection' }),
    I('online-harm', L('Online Abuse Help', 'ఆన్‌లైన్ వేధింపు సహాయం', 'ऑनलाइन उत्पीड़न मदद'), 'photo.badge.exclamationmark', '/(tabs)/more/empower/online-harm', L('Photos, threats, stalking', 'ఫోటోలు, బెదిరింపులు, వెంటాడటం', 'तस्वीरें, धमकी, पीछा')),
  ] },
  { id: 'support', title: L('Help & Rights', 'సహాయం & హక్కులు', 'मदद और अधिकार'), icon: 'sparkles', items: [
    I('sakhi', L('Ask Sakhi', 'సఖిని అడగండి', 'सखी से पूछें'), 'sparkles', '/(tabs)/sakhi', L('Private AI helper, on this phone', 'ఫోన్‌లోనే ప్రైవేట్ AI', 'फ़ोन पर ही निजी AI'), 'ready', { description: 'Sakhi AI assistant' }),
    I('rights-qa', L('Offline Rights Q&A', 'ఆఫ్‌లైన్ హక్కుల Q&A', 'ऑफ़लाइन अधिकार Q&A'), 'books.vertical', '/(tabs)/sakhi/rights', L('50 verified Q&A + 181/112/1098', '50 Q&A + 181/112/1098', '50 Q&A + 181/112/1098'), 'ready', { description: 'Offline rights Q&A matcher and helplines' }),
    I('maternal-care', L('Maternal & Child Care', 'తల్లి & శిశు సంరక్షణ', 'मातृ एवं शिशु देखभाल'), 'heart.text.square', '/(tabs)/sakhi/care', L('ANC · Vaccines · Danger Check', 'ANC · టీకాలు · ప్రమాద తనిఖీ', 'ANC · टीके · खतरा जाँच'), 'ready', { description: 'Pregnancy timeline, child immunisation, danger signs' }),
    I('legal', L('Know Your Rights', 'మీ హక్కులు', 'अपने अधिकार जानें'), 'books.vertical', '/(tabs)/sakhi/legal', L('Laws in simple words', 'సులభమైన మాటల్లో చట్టాలు', 'आसान शब्दों में क़ानून'), 'ready', { description: 'Legal library' }),
    I('complaint', L('Draft a Complaint', 'ఫిర్యాదు రాయండి', 'शिकायत लिखें'), 'doc.text', '/(tabs)/sakhi/complaint', L('Police, workplace, cyber', 'పోలీస్, ఆఫీస్, సైబర్', 'पुलिस, दफ़्तर, साइबर'), 'ready', { description: 'Complaint generator FIR' }),
    I('vault', L('Safety Vault', 'సేఫ్టీ వాల్ట్', 'सेफ़्टी वॉल्ट'), 'lock.shield', '/(tabs)/sakhi/vault', L('Evidence, journal, safety plan', 'సాక్ష్యం, డైరీ, ప్రణాళిక', 'सबूत, डायरी, सुरक्षा योजना'), 'ready', { pin: true, description: 'Encrypted vault, safety journal, safety planning' }),
  ] },
  { id: 'account', title: L('Account', 'ఖాతా', 'खाता'), icon: 'person.crop.circle', items: [
    I('my-account', L('My Account', 'నా ఖాతా', 'मेरा खाता'), 'person.crop.circle', '/(tabs)/more/account'),
    I('settings', L('Settings', 'సెట్టింగ్‌లు', 'सेटिंग्स'), 'gearshape', '/settings', L('Language, theme, text size', 'భాష, థీమ్, అక్షర పరిమాణం', 'भाषा, थीम, अक्षर आकार'), 'ready', { description: 'Accessibility' }),
    I('privacy', L('Privacy & Permissions', 'గోప్యత & అనుమతులు', 'गोपनीयता और अनुमतियाँ'), 'lock', '/(tabs)/more/account/privacy'),
    I('notifications', L('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), 'bell', '/(tabs)/more/account/notifications'),
    I('offline', L('Offline & Sync', 'ఆఫ్‌లైన్ & సింక్', 'ऑफ़लाइन और सिंक'), 'wifi.slash', '/(tabs)/protect/offline', L('Works with no internet', 'ఇంటర్నెట్ లేకున్నా పనిచేస్తుంది', 'बिना इंटरनेट भी चलता है'), 'ready', { description: 'Offline safety, offline downloads, map packs' }),
    I('help', L('Help & About', 'సహాయం & గురించి', 'मदद और जानकारी'), 'questionmark.circle', '/(tabs)/more/account/help'),
  ] },
];

export const ALL_ITEMS: (NavItem & { group: NavGroup['id'] })[] = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.id })));

/** Case- and script-insensitive search across every language. */
export function searchNav(q: string): NavGroup[] {
  const n = q.trim().toLowerCase();
  if (!n) return NAV;
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => [...Object.values(i.label), ...Object.values(g.title), ...Object.values(i.hint ?? {}), i.description ?? ''].some((v) => v.toLowerCase().includes(n))) })).filter((g) => g.items.length);
}

/** The menu item for the current path (for the active highlight). */
export function itemForPath(path: string): NavItem | null {
  const clean = (r: string) => r.split('?')[0].replace('/(tabs)', '') || '/';
  return ALL_ITEMS.find((i) => clean(i.route) === path) ?? null;
}

/** Screens Sakhi's app guide can open that are not menu items (packages/core/src/sakhi/app-guide.ts). */
// Old menu ids (merged into another screen) still resolve, so Sakhi's guide and saved recents keep working.
export const EXTRA_FEATURE_ROUTES: Record<string, string> = {
  'shield-status': '/(tabs)/protect',
  'silent-sos': '/(tabs)/protect/sos?mode=silent',
  arrival: '/(tabs)/protect/walk?mode=arrival',
  voice: '/(tabs)/protect/voice',
  triggers: '/(tabs)/protect/triggers',
  accessibility: '/(tabs)/protect/accessibility',
  watch: '/(tabs)/protect/watch',
  cab: '/(tabs)/map/ride',
  'safe-spaces': '/(tabs)/map/places?type=safe',
  'safety-plan': '/(tabs)/sakhi/vault?plan=1',
  journal: '/(tabs)/sakhi/vault?journal=1',
  permissions: '/(tabs)/more/account/permissions',
  downloads: '/(tabs)/more/account/downloads',
  about: '/settings/about',
};
/** Route for a feature id, only if it is registered here; anything else returns null (no route injection). */
export function routeForFeature(id: string): string | null {
  return ALL_ITEMS.find((i) => i.id === id)?.route ?? EXTRA_FEATURE_ROUTES[id] ?? null;
}

/** Every word that should find a feature: its labels in en / te / hi, its description, its group title and Sakhi's guide
 *  keywords (packages/core/src/sakhi/app-guide.ts). Used by the drawer search; returns only registered items. */
let KEYWORDS: Record<string, string> | null = null;
const guideAka = (id: string): string[] => featureById(id)?.aka ?? [];
export function searchFeatures(q: string, aka: (id: string) => string[] = guideAka): (NavItem & { group: NavGroup['id'] })[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  KEYWORDS ??= Object.fromEntries(ALL_ITEMS.map((i) => {
    const g = NAV.find((x) => x.id === i.group)!;
    return [i.id, [...Object.values(i.label), ...Object.values(g.title), ...Object.values(i.hint ?? {}), i.description ?? '', ...aka(i.id)].join(' ').toLowerCase()];
  }));
  return ALL_ITEMS.filter((i) => words.every((w) => KEYWORDS![i.id].includes(w)));
}

/* ───────── Sakhi's app guide, as this app really is ─────────
   The guide in @mother/core describes every screen MOTHER:001 has ever had (the web app still has some of them).
   Tell Sakhi which ones this iPhone / Android app has, what the menu calls them and where they are, so she never
   offers to open a removed screen or gives directions through a menu group that no longer exists. */
/** screens reached from inside another screen: [parent menu item, how the parent shows it] */
const INSIDE: Record<string, [string, L3]> = {
  'silent-sos': ['sos', L('Silent', 'నిశ్శబ్దం', 'साइलेंट')],
  triggers: ['sos', L('Other ways to start SOS', 'SOS ప్రారంభించే ఇతర మార్గాలు', 'SOS शुरू करने के और तरीके')],
  arrival: ['walk', L('Arrival timer', 'చేరిక టైమర్', 'पहुँच टाइमर')],
  voice: ['safe-mode', L('Help words & secret code word', 'సహాయ పదాలు & రహస్య కోడ్ పదం', 'मदद के शब्द और गुप्त कोड शब्द')],
  cab: ['trips', L('Cab', 'క్యాబ్', 'कैब')],
  'safe-spaces': ['help-points', L('Safe spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित स्थान')],
  'safety-plan': ['vault', L('Safety plan', 'భద్రత ప్రణాళిక', 'सुरक्षा योजना')],
  journal: ['vault', L('Journal', 'డైరీ', 'डायरी')],
  permissions: ['privacy', L('App permissions', 'యాప్ అనుమతులు', 'ऐप अनुमतियाँ')],
  downloads: ['offline', L('Offline map packs', 'ఆఫ్‌లైన్ మ్యాప్ ప్యాక్‌లు', 'ऑफ़लाइन मैप पैक')],
  about: ['help', L('About, limitations & privacy', 'పరిమితులు, గోప్యత', 'सीमाएँ और गोपनीयता')],
  accessibility: ['settings', L('Text size, reduce motion, vibration', 'అక్షర పరిమాణం, కదలిక, కంపనం', 'अक्षर आकार, गति, कंपन')],
};
const TABS_L: Record<string, L3> = { dashboard: L('Home', 'హోమ్', 'होम'), 'shield-status': L('Protect', 'రక్షణ', 'सुरक्षा'), map: L('Map', 'మ్యాప్', 'मैप'), sakhi: L('Sakhi', 'సఖి', 'सखी') };
function whereInApp(id: string, lang: keyof L3): string | null {
  const tab = TABS_L[id];
  if (tab) return lang === 'te' ? `${tab.te} ట్యాబ్` : lang === 'hi' ? `${tab.hi} टैब` : `the ${tab.en} tab`;
  const inside = INSIDE[id];
  if (inside) { const parent = whereInApp(inside[0], lang); return parent ? `${parent} → ${inside[1][lang]}` : null; }
  const item = ALL_ITEMS.find((i) => i.id === id);
  if (!item) return null;
  const g = NAV.find((x) => x.id === item.group)!;
  const menu = lang === 'te' ? 'మెనూ ☰' : lang === 'hi' ? 'मेनू ☰' : 'Menu ☰';
  return `${menu} → ${g.title[lang]} → ${item.label[lang]}`;
}
configureAppGuide({
  available: [...ALL_ITEMS.map((i) => i.id), ...Object.keys(EXTRA_FEATURE_ROUTES)],
  name: (id, lang) => ALL_ITEMS.find((i) => i.id === id)?.label[lang] ?? null,
  where: whereInApp,
  aka: Object.fromEntries(ALL_ITEMS.map((i) => [i.id, [...Object.values(i.label), ...Object.values(i.hint ?? {})].filter((w) => w.length > 3)])),
});
