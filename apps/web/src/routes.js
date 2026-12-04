// Complete route table — every page is in the menu (guide §4.3).
// status: ok = works today on the web · demo = works with a clearly labelled simulator · android = needs the Android app

const shieldA = () => import('./pages/shield-a.js');
const shieldB = () => import('./pages/shield-b.js');
const mapP = () => import('./pages/map.js');
const motherP = () => import('./pages/mother.js');
const yojanaP = () => import('./pages/yojana.js');
const sakhiP = () => import('./pages/sakhi.js');
const vaultP = () => import('./pages/vault.js');
const settingsP = () => import('./pages/settings.js');
const homeP = () => import('./pages/home.js');
const accountP = () => import('./pages/account.js');

export const GROUPS = [
  { id: 'home', path: '/home', icon: 'house', grad: 'g-sky', title: { en: 'Home', te: 'హోమ్', hi: 'होम' } },
  { id: 'shield', path: '/shield', icon: 'shield', grad: 'g-rose', title: { en: 'Shield', te: 'షీల్డ్', hi: 'शील्ड' }, pillar: { en: 'Protect', te: 'రక్షణ', hi: 'सुरक्षा' } },
  { id: 'map', path: '/map', icon: 'map', grad: 'g-dusk', title: { en: 'Safe Map', te: 'సేఫ్ మ్యాప్', hi: 'सेफ़ मैप' }, pillar: { en: 'Locate', te: 'స్థానం', hi: 'स्थान' } },
  { id: 'mother', path: '/mother', icon: 'baby', grad: 'g-peach', title: { en: 'Mother', te: 'అమ్మ', hi: 'माँ' }, pillar: { en: 'Nurture', te: 'సంరక్షణ', hi: 'देखभाल' } },
  { id: 'yojana', path: '/yojana', icon: 'landmark', grad: 'g-mint', title: { en: 'Yojana', te: 'యోజన', hi: 'योजना' }, pillar: { en: 'Empower', te: 'సాధికారత', hi: 'सशक्तिकरण' } },
  { id: 'sakhi', path: '/sakhi', icon: 'messages-square', grad: 'g-violet', title: { en: 'Sakhi & Vault', te: 'సఖి & వాల్ట్', hi: 'सखी और वॉल्ट' }, short: { en: 'Sakhi', te: 'సఖి', hi: 'सखी' }, pillar: { en: 'Rights', te: 'హక్కులు', hi: 'अधिकार' } },
  { id: 'settings', path: '/settings', icon: 'settings', grad: 'g-dusk', title: { en: 'Settings', te: 'సెట్టింగ్‌లు', hi: 'सेटिंग्स' } },
];

const R = (path, group, icon, title, desc, load, extra = {}) => ({ path, group, icon, title, desc, load, status: 'ok', ...extra });

export const ROUTES = [
  R('/home', 'home', 'house', { en: 'Home', te: 'హోమ్', hi: 'होम' },
    { en: 'Your safety at a glance', te: 'మీ భద్రత ఒక్క చూపులో', hi: 'आपकी सुरक्षा एक नज़र में' },
    () => homeP().then((m) => m.home)),

  // ── Shield
  R('/shield', 'shield', 'shield', { en: 'Shield', te: 'షీల్డ్', hi: 'शील्ड' },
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
  R('/shield/night-drop', 'shield', 'moon', { en: 'Night drop & shelter', te: 'రాత్రి డ్రాప్ & ఆశ్రయం', hi: 'रात की ड्रॉप और आश्रय' },
    { en: 'Request a safe drop home or a shelter bed', te: 'సురక్షితమైన డ్రాప్ లేదా ఆశ్రయం కోరండి', hi: 'सुरक्षित ड्रॉप या आश्रय में बिस्तर माँगें' },
    () => shieldB().then((m) => m.nightDrop), { status: 'demo' }),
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
  R('/map/safe-spaces', 'map', 'store', { en: '24×7 safe spaces', te: '24×7 సురక్షిత ప్రదేశాలు', hi: '24×7 सुरक्षित स्थान' },
    { en: 'Shops, pharmacies and hospitals that welcome you in', te: 'మిమ్మల్ని లోపలికి ఆహ్వానించే షాపులు, ఫార్మసీలు', hi: 'दुकानें और फ़ार्मेसी जो आपको अंदर आने देती हैं' },
    () => mapP().then((m) => m.safeSpaces)),
  R('/map/disaster', 'map', 'cloud-rain-wind', { en: 'Cyclone & flood', te: 'తుఫాను & వరద', hi: 'चक्रवात और बाढ़' },
    { en: 'Alerts, relief shelters and the priority list for mothers and newborns', te: 'హెచ్చరికలు, సహాయ శిబిరాలు, తల్లులు-శిశువుల ప్రాధాన్య జాబితా', hi: 'चेतावनी, राहत शिविर और माँ-शिशु प्राथमिकता सूची' },
    () => mapP().then((m) => m.disaster), { status: 'demo' }),
  R('/map/child-qr', 'map', 'qr-code', { en: 'Lost-child QR', te: 'తప్పిపోయిన పిల్లల QR', hi: 'खोए बच्चे का QR' },
    { en: 'BalaSuraksha tag: anyone who finds your child can alert you in one scan', te: 'బాలసురక్ష ట్యాగ్: ఒక్క స్కాన్‌తో మీకు సమాచారం', hi: 'बालसुरक्षा टैग: एक स्कैन में आपको सूचना' },
    () => mapP().then((m) => m.childQr)),

  // ── Mother
  R('/mother', 'mother', 'baby', { en: 'Mother', te: 'అమ్మ', hi: 'माँ' },
    { en: 'Daily care for you and your baby', te: 'మీకు, మీ బిడ్డకు రోజువారీ సంరక్షణ', hi: 'आपकी और आपके शिशु की रोज़ की देखभाल' },
    () => motherP().then((m) => m.overview), { overview: true }),
  R('/mother/danger-signs', 'mother', 'heart-pulse', { en: 'MatruKavach danger signs', te: 'మాతృకవచ్ ప్రమాద సంకేతాలు', hi: 'मातृकवच खतरे के संकेत' },
    { en: 'Tap or speak the symptoms — any danger sign gets 108 in one tap', te: 'లక్షణాలు నొక్కండి లేదా చెప్పండి — ఒక్క నొక్కుతో 108', hi: 'लक्षण दबाएँ या बोलें — एक टैप में 108' },
    () => motherP().then((m) => m.dangerSigns)),
  R('/mother/vaccines', 'mother', 'syringe', { en: 'MCP card & vaccines', te: 'MCP కార్డ్ & టీకాలు', hi: 'MCP कार्ड और टीके' },
    { en: 'Vaccination timeline, calendar and reminders', te: 'టీకాల టైమ్‌లైన్, క్యాలెండర్, రిమైండర్లు', hi: 'टीकाकरण समय-सारिणी, कैलेंडर और रिमाइंडर' },
    () => motherP().then((m) => m.vaccines)),
  R('/mother/manasu', 'mother', 'smile', { en: 'Manasu check-in', te: 'మనసు చెక్-ఇన్', hi: 'मनसु चेक-इन' },
    { en: 'A gentle weekly mood check after delivery', te: 'ప్రసవం తర్వాత వారానికోసారి మనసు పరిశీలన', hi: 'प्रसव के बाद हर हफ़्ते मन का हाल' },
    () => motherP().then((m) => m.manasu)),
  R('/mother/nutrition', 'mother', 'salad', { en: 'Poshan Thali', te: 'పోషణ్ థాలీ', hi: 'पोषण थाली' },
    { en: 'Local, budget meals for pregnancy and breastfeeding', te: 'గర్భం, పాలిచ్చే సమయానికి స్థానిక, తక్కువ ఖర్చు భోజనం', hi: 'गर्भावस्था और स्तनपान के लिए स्थानीय, किफ़ायती भोजन' },
    () => motherP().then((m) => m.nutrition)),
  R('/mother/asha', 'mother', 'hand-heart', { en: 'ASHA link', te: 'ఆశా లింక్', hi: 'आशा लिंक' },
    { en: 'Share your check-up status with your ASHA worker', te: 'మీ ఆశా కార్యకర్తతో మీ స్థితి పంచుకోండి', hi: 'अपनी आशा कार्यकर्ता के साथ स्थिति साझा करें' },
    () => motherP().then((m) => m.asha)),
  R('/mother/kids', 'mother', 'toy-brick', { en: "Kids' safety mode", te: 'పిల్లల భద్రత మోడ్', hi: 'बच्चों का सुरक्षा मोड' },
    { en: 'Safe-touch stories, safe adults and a big child SOS button', te: 'సురక్షిత స్పర్శ కథలు, నమ్మకమైన పెద్దలు, పిల్లల SOS', hi: 'सुरक्षित स्पर्श की कहानियाँ, भरोसेमंद बड़े और बच्चों का SOS' },
    () => motherP().then((m) => m.kids)),

  // ── Yojana
  R('/yojana', 'yojana', 'landmark', { en: 'Scheme finder', te: 'పథకాల శోధన', hi: 'योजना खोजें' },
    { en: 'Answer a few questions to find the government schemes you are entitled to', te: 'కొన్ని ప్రశ్నలకు జవాబిచ్చి, మీకు అర్హత ఉన్న ప్రభుత్వ పథకాలు తెలుసుకోండి', hi: 'कुछ सवालों के जवाब देकर अपनी हक़ की सरकारी योजनाएँ खोजें' },
    () => yojanaP().then((m) => m.finder), { overview: true }),
  R('/yojana/applications', 'yojana', 'clipboard-check', { en: 'My applications', te: 'నా దరఖాస్తులు', hi: 'मेरे आवेदन' },
    { en: 'Filled forms, documents and their status', te: 'నింపిన ఫారాలు, పత్రాలు, వాటి స్థితి', hi: 'भरे हुए फ़ॉर्म, दस्तावेज़ और उनकी स्थिति' },
    () => yojanaP().then((m) => m.applications)),
  R('/yojana/:id', 'yojana', 'file-text', { en: 'Scheme detail', te: 'పథకం వివరాలు', hi: 'योजना विवरण' },
    { en: 'Benefits, documents and how to apply', te: 'ప్రయోజనాలు, పత్రాలు, దరఖాస్తు విధానం', hi: 'लाभ, दस्तावेज़ और आवेदन कैसे करें' },
    () => yojanaP().then((m) => m.detail), { hidden: true }),

  // ── Sakhi & Vault
  R('/sakhi', 'sakhi', 'bot', { en: 'Sakhi assistant', te: 'సఖి సహాయకురాలు', hi: 'सखी सहायक' },
    { en: 'Ask about your rights and schemes — every answer shows its source', te: 'మీ హక్కులు, పథకాల గురించి అడగండి — ప్రతి సమాధానానికి ఆధారం', hi: 'अपने अधिकारों और योजनाओं के बारे में पूछें — हर जवाब के साथ स्रोत' },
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
  R('/sakhi/missing-child', 'sakhi', 'user-search', { en: 'Missing-child pack', te: 'తప్పిపోయిన పిల్లల ప్యాక్', hi: 'गुमशुदा बच्चे का पैक' },
    { en: 'Everything police and 1098 need in the first hour, in one tap', te: 'మొదటి గంటలో పోలీసులు, 1098కు కావలసినవన్నీ', hi: 'पहले घंटे में पुलिस और 1098 को जो चाहिए, एक टैप में' },
    () => sakhiP().then((m) => m.missingChild)),
  R('/sakhi/online-harm', 'sakhi', 'image-off', { en: 'Online harassment help', te: 'ఆన్‌లైన్ వేధింపుల సహాయం', hi: 'ऑनलाइन उत्पीड़न सहायता' },
    { en: 'Morphed photos, takedowns and saving evidence', te: 'మార్ఫ్ చేసిన ఫొటోలు, తొలగింపు, సాక్ష్యాలు', hi: 'मॉर्फ़ की गई तस्वीरें, हटवाना और सबूत' },
    () => sakhiP().then((m) => m.onlineHarm)),
  R('/sakhi/tracker-scan', 'sakhi', 'bluetooth', { en: 'Tracker scan', te: 'ట్రాకర్ స్కాన్', hi: 'ट्रैकर स्कैन' },
    { en: 'Find unknown Bluetooth trackers following you', te: 'మిమ్మల్ని అనుసరిస్తున్న తెలియని బ్లూటూత్ ట్రాకర్లు', hi: 'आपका पीछा करने वाले अनजान ब्लूटूथ ट्रैकर' },
    () => sakhiP().then((m) => m.trackerScan), { status: 'android' }),
  R('/sakhi/safety-plan', 'sakhi', 'life-buoy', { en: 'DV safety plan', te: 'గృహహింస భద్రత ప్రణాళిక', hi: 'घरेलू हिंसा सुरक्षा योजना' },
    { en: 'An escape checklist kept only inside the vault', te: 'వాల్ట్‌లో మాత్రమే ఉండే తప్పించుకునే జాబితా', hi: 'सिर्फ़ वॉल्ट में रखी बचाव सूची' },
    () => sakhiP().then((m) => m.safetyPlan)),
  R('/sakhi/legal', 'sakhi', 'scale', { en: 'Legal library', te: 'చట్టాల గ్రంథాలయం', hi: 'कानूनी पुस्तकालय' },
    { en: 'Plain-language summaries of the laws that protect you — each with its section and source', te: 'మిమ్మల్ని రక్షించే చట్టాల సులభ సారాంశాలు — సెక్షన్, ఆధారంతో', hi: 'आपकी रक्षा करने वाले कानूनों का सरल सार — धारा और स्रोत के साथ' },
    () => accountP().then((m) => m.legal)),
  R('/vault', 'sakhi', 'folder-lock', { en: 'Vault', te: 'వాల్ట్', hi: 'वॉल्ट' },
    { en: 'Hidden evidence with SHA-256 hashes and a court-ready dossier', te: 'SHA-256 హాష్‌తో దాచిన సాక్ష్యాలు, కోర్టుకు సిద్ధమైన దస్త్రం', hi: 'SHA-256 हैश वाले छिपे सबूत और अदालत के लिए दस्तावेज़' },
    () => vaultP().then((m) => m.vault)),

  // ── Settings
  R('/settings', 'settings', 'user-round', { en: 'Profile & language', te: 'ప్రొఫైల్ & భాష', hi: 'प्रोफ़ाइल और भाषा' },
    { en: 'Name, language, medical info and theme', te: 'పేరు, భాష, వైద్య సమాచారం, థీమ్', hi: 'नाम, भाषा, मेडिकल जानकारी और थीम' },
    () => settingsP().then((m) => m.profile), { overview: true }),
  R('/settings/security', 'settings', 'key-round', { en: 'PINs & disguise', te: 'PINలు & మారువేషం', hi: 'PIN और छद्मवेश' },
    { en: 'Real PIN, duress PIN and the calculator disguise', te: 'అసలు PIN, ఒత్తిడి PIN, క్యాలిక్యులేటర్ మారువేషం', hi: 'असली PIN, दबाव PIN और कैलकुलेटर छद्मवेश' },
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
  R('/calc', 'settings', 'calculator', { en: 'Calculator', te: 'క్యాలిక్యులేటర్', hi: 'कैलकुलेटर' }, { en: '', te: '', hi: '' },
    () => vaultP().then((m) => m.calc), { hidden: true, bare: true }),
  R('/found/:token', 'map', 'qr-code', { en: 'Found a child?', te: 'పిల్లవాడు దొరికాడా?', hi: 'बच्चा मिला?' }, { en: '', te: '', hi: '' },
    () => mapP().then((m) => m.found), { hidden: true, bare: true }),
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
    // static routes win over param routes (e.g. /yojana/applications vs /yojana/:id)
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
