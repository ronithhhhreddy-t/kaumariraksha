// Help points around Visakhapatnam and the Araku road.
// Checked 2026-11-24 (docs/DATA_VERIFICATION.md). Only entries with `verified: true` were confirmed on an
// official page; every other entry is still DEMO DATA with approximate pins, and its `source` says why it is
// unverified. Per the guide (§11) nothing unverified ships. No local phone numbers are listed on purpose —
// the app routes to national helplines until verified numbers are added.

export const HP_TYPES = {
  osc: { label: { en: 'One Stop Centre', te: 'వన్ స్టాప్ సెంటర్', hi: 'वन स्टॉप सेंटर' }, icon: 'heart-handshake', color: '#e5254f' },
  police: { label: { en: 'Police', te: 'పోలీస్', hi: 'पुलिस' }, icon: 'shield', color: '#2f7bff' },
  shelter: { label: { en: 'Night shelter', te: 'రాత్రి ఆశ్రయం', hi: 'रैन बसेरा' }, icon: 'tent', color: '#6e56cf' },
  phc: { label: { en: '24×7 PHC / hospital', te: '24×7 PHC / ఆసుపత్రి', hi: '24×7 PHC / अस्पताल' }, icon: 'hospital', color: '#12a06a' },
  anganwadi: { label: { en: 'Anganwadi', te: 'అంగన్వాడీ', hi: 'आंगनवाड़ी' }, icon: 'school', color: '#e98a0c' },
  checkpost: { label: { en: 'Check-post', te: 'చెక్-పోస్ట్', hi: 'चेक-पोस्ट' }, icon: 'radio-tower', color: '#111114' },
  safe: { label: { en: 'Safe space', te: 'సురక్షిత ప్రదేశం', hi: 'सुरक्षित स्थान' }, icon: 'store', color: '#0ea5a4' },
  relief: { label: { en: 'Relief shelter', te: 'సహాయ శిబిరం', hi: 'राहत शिविर' }, icon: 'life-buoy', color: '#0b5a43' },
};

const P = (id, type, name, lat, lng, extra = {}) => ({ id, type, name, lat, lng, staffed24x7: true, hours: '24×7', verified: false, source: 'Demo data — verify before launch', ...extra });

export const HELP_POINTS = [
  P('osc-kgh', 'osc', { en: 'Sakhi One Stop Centre · KGH campus', te: 'సఖి వన్ స్టాప్ సెంటర్ · KGH', hi: 'सखी वन स्टॉप सेंटर · KGH' }, 17.7106, 83.3057, { note: 'Near Pediatric Ward, King George Hospital, Maharanipeta, Visakhapatnam 530002. Contact via 181. Pin is on the KGH campus (about 270 m from its OpenStreetMap centre). Open 24×7: OSCs "are operational 24x7x365 days" (Mission Shakti).', verified: true, hours_verified: true, source: 'https://missionshakti.wcd.gov.in/directory', hours_source: 'https://missionshakti.wcd.gov.in/appointmentBooking', verified_on: '2026-11-24' }),
  P('osc-paderu', 'osc', { en: 'Sakhi One Stop Centre · Paderu (ASR district)', te: 'సఖి వన్ స్టాప్ సెంటర్ · పాడేరు', hi: 'सखी वन स्टॉप सेंटर · पाडेरू' }, 18.0808, 82.6735, { note: 'Government General Hospital, Sundruputtu village, Paderu mandal, Alluri Sitharama Raju district (Mission Shakti directory). Contact via 181. Pin is the OpenStreetMap location of GGH Paderu, not yet checked against this address.' }),
  P('osc-anakapalli', 'osc', { en: 'Sakhi One Stop Centre · Anakapalli', te: 'సఖి వన్ స్టాప్ సెంటర్ · అనకాపల్లి', hi: 'सखी वन स्टॉप सेंटर · अनकापल्ली' }, 17.6845, 83.0067, { note: 'Ramunaidu colony, near NTR hospital, Anakapalli (Mission Shakti directory). Contact via 181. Pin is the OpenStreetMap location of NTR Government Hospital, not yet checked against this address.' }),
  P('pol-dwk', 'police', { en: 'Dwaraka police station', te: 'ద్వారకా పోలీస్ స్టేషన్', hi: 'द्वारका पुलिस स्टेशन' }, 17.7282, 83.3046, { note: 'Dwaraka PS, ACP Dwaraka Sub-Division, Visakhapatnam Commissionerate (AP Police station list). Pin not yet checked.' }),
  P('pol-gaj', 'police', { en: 'Gajuwaka police station', te: 'గాజువాక పోలీస్ స్టేషన్', hi: 'गाजुवाका पुलिस स्टेशन' }, 17.6840, 83.1933, { note: 'Gajuwaka PS, ACP South, Visakhapatnam Commissionerate (AP Police station list). Pin moved to the OpenStreetMap location (the old demo pin was about 2 km away); OpenStreetMap is not an official source.' }),
  P('pol-mvp', 'police', { en: 'Police station · MVP Colony area', te: 'పోలీస్ స్టేషన్ · MVP కాలనీ', hi: 'पुलिस स्टेशन · MVP कॉलोनी' }, 17.7420, 83.3330),
  P('pol-air', 'police', { en: 'Airport police station', te: 'ఎయిర్‌పోర్ట్ పోలీస్ స్టేషన్', hi: 'एयरपोर्ट पुलिस स्टेशन' }, 17.7180, 83.2300, { note: 'Airport PS, ACP West, Visakhapatnam Commissionerate (AP Police station list). Pin not yet checked.' }),
  P('pol-mdw', 'police', { en: 'Police station · Madhurawada area', te: 'పోలీస్ స్టేషన్ · మధురవాడ', hi: 'पुलिस स्टेशन · मधुरवाड़ा' }, 17.8160, 83.3550),
  P('sh-rtc', 'shelter', { en: 'GVMC night shelter · RTC Complex area', te: 'GVMC రాత్రి ఆశ్రయం · RTC కాంప్లెక్స్', hi: 'GVMC रैन बसेरा · RTC कॉम्प्लेक्स' }, 17.7238, 83.3108, { hours: 'Night' }),
  P('sh-rly', 'shelter', { en: 'GVMC night shelter · Railway Station area', te: 'GVMC రాత్రి ఆశ్రయం · రైల్వే స్టేషన్', hi: 'GVMC रैन बसेरा · रेलवे स्टेशन' }, 17.7215, 83.2905, { hours: 'Night' }),
  P('sh-gaj', 'shelter', { en: 'Women’s shelter home · Gajuwaka area', te: 'మహిళా ఆశ్రయ గృహం · గాజువాక', hi: 'महिला आश्रय गृह · गाजुवाका' }, 17.6930, 83.2190),
  P('phc-vic', 'phc', { en: 'Govt. maternity hospital · Old City area', te: 'ప్రభుత్వ ప్రసూతి ఆసుపత్రి · పాత నగరం', hi: 'सरकारी प्रसूति अस्पताल · पुराना शहर' }, 17.7075, 83.2995),
  P('phc-gaj', 'phc', { en: 'Urban health centre · Gajuwaka', te: 'అర్బన్ హెల్త్ సెంటర్ · గాజువాక', hi: 'शहरी स्वास्थ्य केंद्र · गाजुवाका' }, 17.6905, 83.2150),
  P('phc-pen', 'phc', { en: 'Urban health centre · Pendurthi', te: 'అర్బన్ హెల్త్ సెంటర్ · పెందుర్తి', hi: 'शहरी स्वास्थ्य केंद्र · पेंदुर्ती' }, 17.8100, 83.2050),
  P('phc-bhe', 'phc', { en: 'Community health centre · Bheemunipatnam', te: 'కమ్యూనిటీ హెల్త్ సెంటర్ · భీమునిపట్నం', hi: 'सामुदायिक स्वास्थ्य केंद्र · भीमुनिपट्टनम' }, 17.8890, 83.4510),
  P('phc-ara', 'phc', { en: 'Area hospital · Araku Valley', te: 'ఏరియా ఆసుపత్రి · అరకు లోయ', hi: 'क्षेत्रीय अस्पताल · अराकू घाटी' }, 18.3290, 82.8740),
  P('aw-gaj', 'anganwadi', { en: 'Anganwadi centre · Gajuwaka', te: 'అంగన్వాడీ కేంద్రం · గాజువాక', hi: 'आंगनवाड़ी केंद्र · गाजुवाका' }, 17.6850, 83.2050, { staffed24x7: false, hours: '9:00–16:00' }),
  P('aw-mvp', 'anganwadi', { en: 'Anganwadi centre · MVP Colony', te: 'అంగన్వాడీ కేంద్రం · MVP కాలనీ', hi: 'आंगनवाड़ी केंद्र · MVP कॉलोनी' }, 17.7390, 83.3290, { staffed24x7: false, hours: '9:00–16:00' }),
  P('aw-akk', 'anganwadi', { en: 'Anganwadi centre · Akkayyapalem', te: 'అంగన్వాడీ కేంద్రం · అక్కయ్యపాలెం', hi: 'आंगनवाड़ी केंद्र · अक्कय्यपालेम' }, 17.7310, 83.2950, { staffed24x7: false, hours: '9:00–16:00' }),
  P('cp-ana', 'checkpost', { en: 'Forest check-post · Ananthagiri ghat', te: 'అటవీ చెక్-పోస్ట్ · అనంతగిరి ఘాట్', hi: 'वन चेक-पोस्ट · अनंतगिरी घाट' }, 18.2170, 82.9940),
  P('cp-tyd', 'checkpost', { en: 'Check-post · Tyda', te: 'చెక్-పోస్ట్ · టైడా', hi: 'चेक-पोस्ट · टायडा' }, 18.2660, 83.0160),
  P('cp-ara', 'police', { en: 'Police station · Araku', te: 'పోలీస్ స్టేషన్ · అరకు', hi: 'पुलिस स्टेशन · अराकू' }, 18.3270, 82.8760, { note: 'Araku PS, Araku Circle, Paderu SDPO, Alluri Sitharama Raju district (AP Police station list). Pin not yet checked.' }),
  P('cp-kot', 'checkpost', { en: 'Highway check-post · Kothavalasa road', te: 'హైవే చెక్-పోస్ట్ · కొత్తవలస రోడ్', hi: 'हाईवे चेक-पोस्ट · कोठावलसा रोड' }, 17.8960, 83.1930),
  P('ss-dwk', 'safe', { en: '24×7 pharmacy · Dwaraka Nagar', te: '24×7 ఫార్మసీ · ద్వారకా నగర్', hi: '24×7 फ़ार्मेसी · द्वारका नगर' }, 17.7265, 83.3070),
  P('ss-sir', 'safe', { en: '24×7 pharmacy · Siripuram', te: '24×7 ఫార్మసీ · సిరిపురం', hi: '24×7 फ़ार्मेसी · सिरिपुरम' }, 17.7195, 83.3170),
  P('ss-ram', 'safe', { en: '24×7 hospital · Ram Nagar', te: '24×7 ఆసుపత్రి · రామ్ నగర్', hi: '24×7 अस्पताल · राम नगर' }, 17.7215, 83.3125),
  P('ss-mdw', 'safe', { en: 'Petrol bunk · NH16 Madhurawada', te: 'పెట్రోల్ బంక్ · NH16 మధురవాడ', hi: 'पेट्रोल पंप · NH16 मधुरवाड़ा' }, 17.8040, 83.3510),
  P('ss-gaj', 'safe', { en: 'Petrol bunk · Gajuwaka junction', te: 'పెట్రోల్ బంక్ · గాజువాక జంక్షన్', hi: 'पेट्रोल पंप · गाजुवाका जंक्शन' }, 17.6895, 83.2085),
  P('rl-bhe', 'relief', { en: 'Cyclone shelter · Bheemunipatnam', te: 'తుఫాను ఆశ్రయం · భీమునిపట్నం', hi: 'चक्रवात आश्रय · भीमुनिपट्टनम' }, 17.8920, 83.4470, { staffed24x7: false, hours: 'During alerts' }),
  P('rl-pud', 'relief', { en: 'Cyclone shelter · Pudimadaka', te: 'తుఫాను ఆశ్రయం · పూడిమడక', hi: 'चक्रवात आश्रय · पूडिमडका' }, 17.5000, 83.0080, { staffed24x7: false, hours: 'During alerts' }),
  P('rl-gaj', 'relief', { en: 'Relief camp · Municipal school, Gajuwaka', te: 'సహాయ శిబిరం · మున్సిపల్ పాఠశాల, గాజువాక', hi: 'राहत शिविर · नगरपालिका स्कूल, गाजुवाका' }, 17.6870, 83.2170, { staffed24x7: false, hours: 'During alerts' }),
  P('rl-mvp', 'relief', { en: 'Relief camp · Community hall, MVP Colony', te: 'సహాయ శిబిరం · కమ్యూనిటీ హాల్, MVP కాలనీ', hi: 'राहत शिविर · सामुदायिक भवन, MVP कॉलोनी' }, 17.7440, 83.3360, { staffed24x7: false, hours: 'During alerts' }),
];

// Why each unverified entry is still unverified (checked 2026-11-24). Shown as the pin's `source` on the map.
const AP_POLICE = 'https://citizen.appolice.gov.in/our-organization/police-stations';
const MS_DIR = 'https://missionshakti.wcd.gov.in/directory';
const WHY_BY_ID = {
  'osc-paderu': `Centre confirmed at ${MS_DIR} (2026-11-24); pin from OpenStreetMap, not yet checked`,
  'osc-anakapalli': `Centre confirmed at ${MS_DIR} (2026-11-24); pin from OpenStreetMap, not yet checked`,
  'pol-dwk': `Station confirmed at ${AP_POLICE} (2026-11-24); pin not yet checked`,
  'pol-gaj': `Station confirmed at ${AP_POLICE} (2026-11-24); pin from OpenStreetMap, not an official source`,
  'pol-air': `Station confirmed at ${AP_POLICE} (2026-11-24); pin not yet checked`,
  'pol-mvp': 'Unverified demo pin: the official AP Police list has no station named for MVP Colony',
  'pol-mdw': 'Unverified demo pin: the official AP Police list has no station named for Madhurawada',
  'cp-ara': `Station confirmed at ${AP_POLICE} (2026-11-24); pin not yet checked`,
};
const WHY_UNVERIFIED = {
  osc: 'Unverified demo pin',
  police: 'Unverified demo pin: not matched to the official AP Police station list',
  shelter: 'Unverified demo pin: no official GVMC night-shelter list found',
  phc: 'Unverified demo pin: no official list of government health facilities with addresses found',
  anganwadi: 'Unverified demo pin: generic entry, no specific centre named',
  checkpost: 'Unverified demo pin: no official check-post list found',
  safe: 'Unverified demo pin: private business, cannot be verified from government sources',
  relief: 'Unverified demo pin: no official cyclone-shelter list found',
};
for (const p of HELP_POINTS) {
  if (p.verified) continue;
  p.source = WHY_BY_ID[p.id] || WHY_UNVERIFIED[p.type];
}

/** Named places for trip / route pickers (approximate). */
export const PLACES = [
  { id: 'rk', name: 'RK Beach', lat: 17.7142, lng: 83.3235 },
  { id: 'rly', name: 'Visakhapatnam Railway Station', lat: 17.7215, lng: 83.2899 },
  { id: 'air', name: 'Visakhapatnam Airport', lat: 17.7212, lng: 83.2245 },
  { id: 'au', name: 'Andhra University', lat: 17.7299, lng: 83.3195 },
  { id: 'gaj', name: 'Gajuwaka', lat: 17.6868, lng: 83.2185 },
  { id: 'home', name: 'Home (Dwaraka Nagar)', lat: 17.7231, lng: 83.3012 },
  { id: 'mvp', name: 'MVP Colony', lat: 17.7406, lng: 83.3364 },
  { id: 'mdw', name: 'Madhurawada IT SEZ', lat: 17.8070, lng: 83.3570 },
  { id: 'kgh', name: 'King George Hospital', lat: 17.7106, lng: 83.3057 },
  { id: 'ara', name: 'Araku Valley', lat: 18.3273, lng: 82.8756 },
];
