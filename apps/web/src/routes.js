// Complete route table (v5: the same focused women's-safety app as the phone; Mother, Yojana, child and disaster
// pages were removed). Every menu item in nav.js opens one of these.
// status: ok = works today on the web · demo = works with a clearly labelled simulator · android = needs the Android app

const shieldA = () => import('./pages/shield-a.js');
const shieldB = () => import('./pages/shield-b.js');
const mapP = () => import('./pages/map.js');
const privateP = () => import('./pages/private.js');
const sakhiP = () => import('./pages/sakhi.js');
const vaultP = () => import('./pages/vault.js');
const settingsP = () => import('./pages/settings.js');
const homeP = () => import('./pages/home.js');
const accountP = () => import('./pages/account.js');

export const GROUPS = [
  { id: 'home', path: '/home', icon: 'house', grad: 'g-orchid', title: { en: 'Home', te: 'హోమ్', hi: 'होम' } },
  { id: 'shield', path: '/shield', icon: 'shield', grad: 'g-rose', title: { en: 'Protect', te: 'రక్షణ', hi: 'सुरक्षा' } },
  { id: 'map', path: '/map', icon: 'map', grad: 'g-plum', title: { en: 'Map', te: 'మ్యాప్', hi: 'मैप' } },
  { id: 'private', path: '/private', icon: 'eye-off', grad: 'g-violet', title: { en: 'Stay Private', te: 'గోప్యంగా ఉండండి', hi: 'निजी रहें' }, short: { en: 'Private', te: 'గోప్యత', hi: 'निजी' } },
  { id: 'sakhi', path: '/sakhi', icon: 'messages-square', grad: 'g-orchid', title: { en: 'Help & Rights', te: 'సహాయం & హక్కులు', hi: 'मदद और अधिकार' }, short: { en: 'Sakhi', te: 'సఖి', hi: 'सखी' } },
  { id: 'more', path: '/more', icon: 'menu', grad: 'g-plum', title: { en: 'More', te: 'మరిన్ని', hi: 'और' } },
  { id: 'settings', path: '/settings', icon: 'settings', grad: 'g-plum', title: { en: 'Settings', te: 'సెట్టింగ్‌లు', hi: 'सेटिंग्स' } },
];

const R = (path, group, icon, title, desc, load, extra = {}) => ({ path, group, icon, title, desc, load, status: 'ok', ...extra });

export const ROUTES = [
  R('/home', 'home', 'house', { en: 'Home', te: 'హోమ్', hi: 'होम' },
    { en: 'Your safety at a glance', te: 'మీ భద్రత ఒక్క చూపులో', hi: 'आपकी सुरक्षा एक नज़र में' },
    () => homeP().then((m) => m.home)),

  // ── Shield
  R('/shield', 'shield', 'shield', { en: 'Protect', te: 'రక్షణ', hi: 'सुरक्षा' },
    { en: 'Every protection tool in one place', te: 'రక్షణ సాధనాలు అన్నీ ఒకే చోట', hi: 'सुरक्षा के सभी साधन एक जगह' },
    () => shieldA().then((m) => m.overview), { overview: true }),
  R('/shield/sos', 'shield', 'siren', { en: 'SOS', te: 'SOS', hi: 'SOS' },
    { en: 'Hold to alert your circle and 112, record evidence and share live location', te: 'మీ వాళ్లకు, 112కి సమాచారం, సాక్ష్యం రికార్డింగ్, లైవ్ లొకేషన్ — నొక్కి ఉంచండి', hi: 'अपनों और 112 को सूचना, सबूत रिकॉर्डिंग और लाइव लोकेशन — दबाए रखें' },
    () => shieldA().then((m) => m.sos)),
  R('/shield/voice', 'shield', 'mic', { en: 'Voice SOS & code word', te: 'వాయిస్ SOS & కోడ్ పదం', hi: 'वॉइस SOS और कोड वर्ड' },
    { en: 'Say “Kapadandi”, “Bachao” or “Help me” — or a secret everyday sentence', te: '“కాపాడండి”, “బచావో” లేదా “Help me” అనండి — లేదా ఒక రహస్య వాక్యం', hi: '“कापाडंडी”, “बचाओ” या “Help me” बोलें — या एक गुप्त वाक्य' },
    () => shieldA().then((m) => m.voice)),
  R('/shield/safe-mode', 'shield', 'audio-lines', { en: 'Safe Mode', te: 'సేఫ్ మోడ్', hi: 'सेफ़ मोड' },
    { en: 'Scream and danger-sound detection with a smart false-alarm filter', te: 'అరుపులు, ప్రమాద శబ్దాల గుర్తింపు — తెలివైన తప్పుడు-అలారం ఫిల్టర్‌తో', hi: 'चीख और खतरे की आवाज़ की पहचान — स्मार्ट झूठे-अलार्म फ़िल्टर के साथ' },
    () => shieldA().then((m) => m.safeMode)),
  R('/shield/walk', 'shield', 'footprints', { en: 'Walk With Me', te: 'నాతో నడువు', hi: 'मेरे साथ चलो' },
    { en: 'An AI escort that checks on you while you walk', te: 'మీరు నడుస్తున్నప్పుడు మిమ్మల్ని పలకరించే AI తోడు', hi: 'चलते समय आपका हाल पूछने वाला AI साथी' },
    () => shieldA().then((m) => m.walk)),
  R('/shield/fake-call', 'shield', 'phone-incoming', { en: 'Fake call', te: 'నకిలీ కాల్', hi: 'नकली कॉल' },
    { en: 'A realistic incoming call to help you leave', te: 'అక్కడి నుంచి బయటపడటానికి నిజమైనట్టు ఉండే కాల్', hi: 'वहाँ से निकलने के लिए असली जैसी कॉल' },
    () => shieldA().then((m) => m.fakeCall)),
  R('/shield/contacts', 'shield', 'users', { en: 'Trusted contacts', te: 'నమ్మకమైన కాంటాక్టులు', hi: 'भरोसेमंद संपर्क' },
    { en: 'Your escalation ladder: who is alerted, and in which order', te: 'ఎవరికి, ఏ క్రమంలో సమాచారం వెళ్తుంది', hi: 'किसे, किस क्रम में सूचना जाएगी' },
    () => shieldB().then((m) => m.contacts)),
  R('/shield/helplines', 'shield', 'phone-call', { en: 'Quick dial', te: 'హెల్ప్‌లైన్లు', hi: 'हेल्पलाइन' },
    { en: '112 · 181 · 1098 · 1930 · 108 · 14416 · 15100', te: '112 · 181 · 1098 · 1930 · 108 · 14416 · 15100', hi: '112 · 181 · 1098 · 1930 · 108 · 14416 · 15100' },
    () => shieldB().then((m) => m.helplines)),
  R('/shield/offline', 'shield', 'wifi-off', { en: 'Zero-signal mode', te: 'సిగ్నల్ లేని మోడ్', hi: 'ज़ीरो-सिग्नल मोड' },
    { en: 'Five layers that keep working with no network', te: 'నెట్‌వర్క్ లేకపోయినా పనిచేసే ఐదు రక్షణ పొరలు', hi: 'नेटवर्क न होने पर भी काम करने वाली पाँच परतें' },
    () => shieldB().then((m) => m.offline), { status: 'demo' }),
  R('/shield/triggers', 'shield', 'zap', { en: 'Triggers', te: 'ట్రిగ్గర్లు', hi: 'ट्रिगर' },
    { en: 'Shake, power button, battery last-gasp and silent tap replies', te: 'ఫోన్ ఊపడం, పవర్ బటన్, బ్యాటరీ చివరి సందేశం, నిశ్శబ్ద సమాధానాలు', hi: 'हिलाना, पावर बटन, बैटरी आख़िरी संदेश और चुप जवाब' },
    () => shieldB().then((m) => m.triggers)),
  R('/shield/accessibility', 'shield', 'accessibility', { en: 'Accessibility SOS', te: 'అందుబాటు SOS', hi: 'सुलभ SOS' },
    { en: 'Deaf-friendly and blind-friendly emergency modes', te: 'వినికిడి, చూపు లోపం ఉన్నవారికి అత్యవసర మోడ్‌లు', hi: 'बधिर और दृष्टिहीन लोगों के लिए आपात मोड' },
    () => shieldB().then((m) => m.accessibility)),

  // ── Safe Map
  R('/map', 'map', 'map', { en: 'Safety map', te: 'భద్రత మ్యాప్', hi: 'सुरक्षा नक्शा' },
    { en: 'Visakhapatnam heatmap, help points and your live safety score', te: 'విశాఖపట్నం హీట్‌మ్యాప్, సహాయ కేంద్రాలు, మీ భద్రత స్కోరు', hi: 'विशाखापत्तनम हीटमैप, सहायता केंद्र और आपका सुरक्षा स्कोर' },
    () => mapP().then((m) => m.map), { overview: true }),
  R('/map/report', 'map', 'flag', { en: 'Report an incident', te: 'సంఘటన నివేదించండి', hi: 'घटना की रिपोर्ट करें' },
    { en: 'Anonymous reports that fade over 30 days — no permanent “bad area” labels', te: 'అనామక నివేదికలు 30 రోజుల్లో మసకబారుతాయి', hi: 'गुमनाम रिपोर्ट 30 दिनों में धुंधली हो जाती हैं' },
    () => mapP().then((m) => m.report)),
  R('/map/trip', 'map', 'car', { en: 'Trips & cab watch', te: 'ప్రయాణం & క్యాబ్ నిఘా', hi: 'यात्रा और कैब निगरानी' },
    { en: 'Log the vehicle, watch the route, get reached-safely alerts', te: 'వాహనం నమోదు, మార్గ పర్యవేక్షణ, సురక్షితంగా చేరిన సమాచారం', hi: 'वाहन दर्ज करें, रास्ते पर नज़र, सुरक्षित पहुँचने की सूचना' },
    () => mapP().then((m) => m.trip), { status: 'demo' }),
  R('/map/route', 'map', 'route', { en: 'Safer route', te: 'సురక్షిత మార్గం', hi: 'सुरक्षित रास्ता' },
    { en: 'Real road routes with time, traffic and a safety check for each', te: 'సమయం, ట్రాఫిక్, భద్రత చెక్‌తో నిజమైన రోడ్ మార్గాలు', hi: 'समय, ट्रैफ़िक और सुरक्षा जाँच के साथ असली सड़क रास्ते' },
    () => mapP().then((m) => m.route)),
  R('/map/safe-spaces', 'map', 'hospital', { en: 'Nearby help', te: 'దగ్గరి సహాయం', hi: 'पास की मदद' },
    { en: 'Shops, pharmacies and hospitals that welcome you in', te: 'మిమ్మల్ని లోపలికి ఆహ్వానించే షాపులు, ఫార్మసీలు', hi: 'दुकानें और फ़ार्मेसी जो आपको अंदर आने देती हैं' },
    () => mapP().then((m) => m.safeSpaces)),

  // ── Stay Private
  R('/private', 'private', 'eye-off', { en: 'Stay Private', te: 'గోప్యంగా ఉండండి', hi: 'निजी रहें' },
    { en: 'Trackers, spy apps, hidden cameras, scams and online abuse', te: 'ట్రాకర్లు, స్పై యాప్‌లు, దాచిన కెమెరాలు, మోసాలు', hi: 'ट्रैकर, जासूसी ऐप, छिपे कैमरे, धोखा और ऑनलाइन उत्पीड़न' },
    () => privateP().then((m) => m.overview), { overview: true }),
  R('/private/tracker-scan', 'private', 'bluetooth', { en: 'Tracker Scan', te: 'ట్రాకర్ స్కాన్', hi: 'ट्रैकर स्कैन' },
    { en: 'Is a hidden AirTag, Tile or SmartTag moving with you?', te: 'దాచిన AirTag, Tile లేదా SmartTag మీతో కదులుతోందా?', hi: 'क्या कोई छिपा AirTag, Tile या SmartTag आपके साथ चल रहा है?' },
    () => privateP().then((m) => m.trackerScan), { status: 'android' }),
  R('/private/privacy-check', 'private', 'smartphone', { en: 'Phone Privacy Check', te: 'ఫోన్ గోప్యత తనిఖీ', hi: 'फ़ोन प्राइवेसी जाँच' },
    { en: 'Signs that someone is watching you through your phone', te: 'మీ ఫోన్ ద్వారా ఎవరైనా గమనిస్తున్నారేమో', hi: 'क्या कोई आपके फ़ोन से नज़र रख रहा है' },
    () => privateP().then((m) => m.privacyCheck)),
  R('/private/camera-check', 'private', 'video-off', { en: 'Hidden Camera Check', te: 'దాచిన కెమెరా తనిఖీ', hi: 'छिपा कैमरा जाँच' },
    { en: 'A guided sweep for hotel rooms, trial rooms and hostels — helps you look, not a guarantee', te: 'హోటల్, ట్రయల్ రూమ్, హాస్టల్ కోసం — చూడటంలో సహాయం, హామీ కాదు', hi: 'होटल, ट्रायल रूम, हॉस्टल के लिए — देखने में मदद, गारंटी नहीं' },
    () => privateP().then((m) => m.cameraCheck)),

  // ── Sakhi & Vault
  R('/sakhi', 'sakhi', 'bot', { en: 'Sakhi assistant', te: 'సఖి సహాయకురాలు', hi: 'सखी सहायक' },
    { en: 'Ask about your rights and your safety — every answer shows its source', te: 'మీ హక్కులు, భద్రత గురించి అడగండి — ప్రతి సమాధానానికి ఆధారం', hi: 'अपने अधिकारों और सुरक्षा के बारे में पूछें — हर जवाब के साथ स्रोत' },
    () => sakhiP().then((m) => m.assistant), { overview: true }),
  R('/sakhi/journal', 'sakhi', 'notebook-pen', { en: 'Safety journal', te: 'భద్రత డైరీ', hi: 'सुरक्षा डायरी' },
    { en: 'Private, encrypted notes — each with a tamper-proof hash', te: 'ప్రైవేట్, ఎన్‌క్రిప్ట్ చేసిన నోట్స్ — ప్రతిదానికి హాష్', hi: 'निजी, एन्क्रिप्टेड नोट्स — हर एक का हैश' },
    () => sakhiP().then((m) => m.journal)),
  R('/sakhi/complaint', 'sakhi', 'file-pen', { en: 'Complaint drafter', te: 'ఫిర్యాదు ముసాయిదా', hi: 'शिकायत मसौदा' },
    { en: 'Drafts for police, One Stop Centre, POSH committee and PWDVA', te: 'పోలీస్, వన్ స్టాప్ సెంటర్, POSH, PWDVA కోసం ముసాయిదా', hi: 'पुलिस, वन स्टॉप सेंटर, POSH और PWDVA के लिए मसौदा' },
    () => sakhiP().then((m) => m.complaint)),
  R('/sakhi/scam', 'sakhi', 'scan-search', { en: 'Scam checker', te: 'మోసం తనిఖీ', hi: 'धोखाधड़ी जाँच' },
    { en: 'Is it a “digital arrest” scam? Check before you pay', te: '“డిజిటల్ అరెస్ట్” మోసమా? డబ్బు ఇచ్చే ముందు తనిఖీ చేయండి', hi: 'क्या यह “डिजिटल अरेस्ट” ठगी है? पैसे देने से पहले जाँचें' },
    () => sakhiP().then((m) => m.scam)),
  R('/sakhi/online-harm', 'sakhi', 'image-off', { en: 'Online harassment help', te: 'ఆన్‌లైన్ వేధింపుల సహాయం', hi: 'ऑनलाइन उत्पीड़न सहायता' },
    { en: 'Morphed photos, takedowns and saving evidence', te: 'మార్ఫ్ చేసిన ఫొటోలు, తొలగింపు, సాక్ష్యాలు', hi: 'मॉर्फ़ की गई तस्वीरें, हटवाना और सबूत' },
    () => sakhiP().then((m) => m.onlineHarm)),
  R('/sakhi/safety-plan', 'sakhi', 'life-buoy', { en: 'DV safety plan', te: 'గృహహింస భద్రత ప్రణాళిక', hi: 'घरेलू हिंसा सुरक्षा योजना' },
    { en: 'An escape checklist kept only inside the vault', te: 'వాల్ట్‌లో మాత్రమే ఉండే తప్పించుకునే జాబితా', hi: 'सिर्फ़ वॉल्ट में रखी बचाव सूची' },
    () => sakhiP().then((m) => m.safetyPlan)),
  R('/sakhi/legal', 'sakhi', 'scale', { en: 'Legal library', te: 'చట్టాల గ్రంథాలయం', hi: 'कानूनी पुस्तकालय' },
    { en: 'Plain-language summaries of the laws that protect you — each with its section and source', te: 'మిమ్మల్ని రక్షించే చట్టాల సులభ సారాంశాలు — సెక్షన్, ఆధారంతో', hi: 'आपकी रक्षा करने वाले कानूनों का सरल सार — धारा और स्रोत के साथ' },
    () => accountP().then((m) => m.legal)),
  R('/vault', 'sakhi', 'folder-lock', { en: 'Vault', te: 'వాల్ట్', hi: 'वॉल्ट' },
    { en: 'Hidden evidence with SHA-256 hashes and a court-ready dossier', te: 'SHA-256 హాష్‌తో దాచిన సాక్ష్యాలు, కోర్టుకు సిద్ధమైన దస్త్రం', hi: 'SHA-256 हैश वाले छिपे सबूत और अदालत के लिए दस्तावेज़' },
    () => vaultP().then((m) => m.vault)),

  // ── More (phone tab bar): the whole menu as cards
  R('/more', 'more', 'menu', { en: 'More', te: 'మరిన్ని', hi: 'और' },
    { en: 'Everything in MOTHER:001', te: 'MOTHER:001లో అన్నీ', hi: 'MOTHER:001 में सब कुछ' },
    () => privateP().then((m) => m.more), { overview: true }),

  // ── Settings
  R('/settings', 'settings', 'user-round', { en: 'Profile & language', te: 'ప్రొఫైల్ & భాష', hi: 'प्रोफ़ाइल और भाषा' },
    { en: 'Name, language, medical info and theme', te: 'పేరు, భాష, వైద్య సమాచారం, థీమ్', hi: 'नाम, भाषा, मेडिकल जानकारी और थीम' },
    () => settingsP().then((m) => m.profile), { overview: true }),
  R('/settings/security', 'settings', 'key-round', { en: 'PINs & disguise', te: 'PINలు & మారువేషం', hi: 'PIN और छद्मवेश' },
    { en: 'Real PIN, duress PIN, the calculator disguise and app settings', te: 'అసలు PIN, ఒత్తిడి PIN, క్యాలిక్యులేటర్ మారువేషం', hi: 'असली PIN, दबाव PIN और कैलकुलेटर छद्मवेश' },
    () => settingsP().then((m) => m.security)),
  R('/settings/offline', 'settings', 'download', { en: 'Offline pack', te: 'ఆఫ్‌లైన్ ప్యాక్', hi: 'ऑफ़लाइन पैक' },
    { en: 'Keep Visakhapatnam data on the phone for no-network use', te: 'నెట్‌వర్క్ లేనప్పుడు వాడేందుకు విశాఖ డేటా', hi: 'बिना नेटवर्क उपयोग के लिए विशाखापत्तनम डेटा' },
    () => settingsP().then((m) => m.offlinePack)),
  R('/settings/permissions', 'settings', 'shield-check', { en: 'Permissions', te: 'అనుమతులు', hi: 'अनुमतियाँ' },
    { en: 'Microphone, location, notifications and motion', te: 'మైక్, లొకేషన్, నోటిఫికేషన్లు, మోషన్', hi: 'माइक, लोकेशन, सूचनाएँ और मोशन' },
    () => settingsP().then((m) => m.permissions)),
  R('/settings/demo', 'settings', 'wand-sparkles', { en: 'Demo mode', te: 'డెమో మోడ్', hi: 'डेमो मोड' },
    { en: 'Test number and simulators — no real emergency calls', te: 'టెస్ట్ నంబర్, సిమ్యులేటర్లు — నిజమైన అత్యవసర కాల్స్ లేవు', hi: 'टेस्ट नंबर और सिम्युलेटर — कोई असली आपात कॉल नहीं' },
    () => settingsP().then((m) => m.demo)),
  R('/settings/about', 'settings', 'info', { en: 'About & feature status', te: 'గురించి & ఫీచర్ స్థితి', hi: 'जानकारी और फ़ीचर स्थिति' },
    { en: 'Every feature and whether it works today', te: 'ప్రతి ఫీచర్, అది ఇప్పుడు పనిచేస్తుందా', hi: 'हर फ़ीचर और क्या वह अभी काम करता है' },
    () => settingsP().then((m) => m.about)),

  // ── Account (v4)
  R('/account/notifications', 'settings', 'bell', { en: 'Notifications', te: 'నోటిఫికేషన్లు', hi: 'सूचनाएँ' },
    { en: 'Reminders, check-ins, SOS updates and messages from your account', te: 'రిమైండర్లు, చెక్-ఇన్‌లు, SOS సమాచారం', hi: 'रिमाइंडर, चेक-इन, SOS अपडेट' },
    () => accountP().then((m) => m.notifications)),
  R('/help', 'settings', 'life-buoy', { en: 'Help centre', te: 'సహాయ కేంద్రం', hi: 'सहायता केंद्र' },
    { en: 'How SOS works, privacy, what the app cannot do, and who to call', te: 'SOS ఎలా పనిచేస్తుంది, గోప్యత, ఎవరికి కాల్ చేయాలి', hi: 'SOS कैसे काम करता है, गोपनीयता, किसे कॉल करें' },
    () => accountP().then((m) => m.help)),
  R('/login', 'settings', 'log-in', { en: 'Sign in', te: 'సైన్ ఇన్', hi: 'साइन इन' }, { en: '', te: '', hi: '' },
    () => accountP().then((m) => m.login), { hidden: true, bare: true, public: true }),
  R('/welcome', 'settings', 'sparkles', { en: 'Welcome', te: 'స్వాగతం', hi: 'स्वागत' }, { en: '', te: '', hi: '' },
    () => accountP().then((m) => m.welcome), { hidden: true, bare: true, public: true }),
  R('/track/:token', 'map', 'map-pin', { en: 'Live location', te: 'లైవ్ లొకేషన్', hi: 'लाइव लोकेशन' }, { en: '', te: '', hi: '' },
    () => accountP().then((m) => m.track), { hidden: true, bare: true, public: true, external: true }),

  // ── Hidden entries
  R('/care', 'sakhi', 'heart-pulse', { en: 'Maternal & Child Care', te: 'తల్లి & శిశు సంరక్షణ', hi: 'मातृ एवं शिशु देखभाल' },
    { en: 'Pregnancy timeline, ANC, TT/Td, child vaccines and danger-sign check', te: 'గర్భ టైమ్‌లైన్, ANC, టీకాలు, ప్రమాద తనిఖీ', hi: 'गर्भावस्था टाइमलाइन, ANC, टीके और खतरा जाँच' },
    () => import('./pages/phase2.js').then((m) => m.carePage)),
  R('/rights', 'sakhi', 'book-open', { en: 'Offline Rights Q&A', te: 'ఆఫ్‌లైన్ హక్కుల Q&A', hi: 'ऑफ़लाइन अधिकार Q&A' },
    { en: '50 curated offline rights Q&A with 181, 112 and 1098 helplines', te: '50 ఆఫ్‌లైన్ హక్కుల Q&A మరియు హెల్ప్‌లైన్లు', hi: '50 ऑफ़लाइन अधिकार Q&A और हेल्पलाइन' },
    () => import('./pages/phase2.js').then((m) => m.rightsPage)),
  R('/calc', 'settings', 'calculator', { en: 'Calculator', te: 'క్యాలిక్యులేటర్', hi: 'कैलकुलेटर' }, { en: '', te: '', hi: '' },
    () => vaultP().then((m) => m.calc), { hidden: true, bare: true }),
];

export function matchRoute(path) {
  const clean = path.replace(/\/+$/, '') || '/home';
  for (const r of ROUTES) {
    const pp = r.path.split('/');
    const cp = clean.split('/');
    if (pp.length !== cp.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(cp[i]);
      else if (pp[i] !== cp[i]) { ok = false; break; }
    }
    // static routes win over param routes
    if (ok && r.path.includes(':')) {
      const staticHit = ROUTES.find((x) => x.path === clean);
      if (staticHit) return { route: staticHit, params: {} };
    }
    if (ok) return { route: r, params };
  }
  return null;
}

export const routeByPath = (p) => ROUTES.find((r) => r.path === p);
export const groupById = (id) => GROUPS.find((g) => g.id === id);
export const routesInGroup = (id) => ROUTES.filter((r) => r.group === id && !r.hidden);
