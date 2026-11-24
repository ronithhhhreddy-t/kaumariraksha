// National helplines (India). Numbers from official helpline lists; re-verify before public launch.
export const HELPLINES = [
  { number: '112', icon: 'siren', tone: 'accent', name: { en: 'Emergency (police, fire, ambulance)', te: 'అత్యవసర సేవలు (పోలీస్, అగ్నిమాపక, అంబులెన్స్)', hi: 'आपातकाल (पुलिस, फ़ायर, एम्बुलेंस)' }, purpose: { en: 'Any emergency, anywhere in India. Works from any phone.', te: 'భారతదేశంలో ఎక్కడైనా ఏ అత్యవసరానికైనా.', hi: 'भारत में कहीं भी, किसी भी आपात स्थिति में।' }, langs: 'All' },
  { number: '181', icon: 'heart-handshake', tone: 'accent', name: { en: 'Women Helpline', te: 'మహిళా హెల్ప్‌లైన్', hi: 'महिला हेल्पलाइन' }, purpose: { en: 'Violence, harassment, counselling and referral to One Stop Centres.', te: 'హింస, వేధింపులు, కౌన్సెలింగ్, వన్ స్టాప్ సెంటర్‌కు పంపడం.', hi: 'हिंसा, उत्पीड़न, परामर्श और वन स्टॉप सेंटर तक मदद।' }, langs: 'te · hi · en' },
  { number: '1098', icon: 'baby', tone: 'warn', name: { en: 'Childline', te: 'చైల్డ్‌లైన్', hi: 'चाइल्डलाइन' }, purpose: { en: 'Any child in danger, lost, abused or forced into marriage.', te: 'ప్రమాదంలో, తప్పిపోయిన, వేధింపులకు గురైన లేదా బాల్య వివాహం ఎదుర్కొంటున్న పిల్లలు.', hi: 'खतरे में, खोया, शोषित या बाल विवाह के ख़तरे वाला कोई भी बच्चा।' }, langs: 'All' },
  { number: '1930', icon: 'scan-search', tone: 'info', name: { en: 'Cyber Crime Helpline', te: 'సైబర్ క్రైమ్ హెల్ప్‌లైన్', hi: 'साइबर क्राइम हेल्पलाइन' }, purpose: { en: 'Online fraud, “digital arrest” scams, morphed photos. Call fast to freeze money.', te: 'ఆన్‌లైన్ మోసం, “డిజిటల్ అరెస్ట్”, మార్ఫ్ ఫొటోలు. డబ్బు ఆపడానికి త్వరగా కాల్ చేయండి.', hi: 'ऑनलाइन धोखा, “डिजिटल अरेस्ट”, मॉर्फ़ तस्वीरें। पैसे रोकने के लिए तुरंत कॉल करें।' }, langs: 'All' },
  { number: '108', icon: 'ambulance', tone: 'ok', name: { en: 'Ambulance', te: 'అంబులెన్స్', hi: 'एम्बुलेंस' }, purpose: { en: 'Medical emergencies, including pregnancy and newborn danger signs.', te: 'గర్భం, నవజాత శిశువు ప్రమాద సంకేతాలతో సహా వైద్య అత్యవసరాలు.', hi: 'गर्भावस्था और नवजात के खतरे के संकेत सहित चिकित्सा आपात स्थिति।' }, langs: 'All' },
  { number: '14416', icon: 'brain', tone: 'sky', name: { en: 'Tele-MANAS (mental health)', te: 'టెలి-మనస్ (మానసిక ఆరోగ్యం)', hi: 'टेली-मानस (मानसिक स्वास्थ्य)' }, purpose: { en: 'Free 24×7 counselling — stress, postpartum low mood, crisis.', te: 'ఉచిత 24×7 కౌన్సెలింగ్ — ఒత్తిడి, ప్రసవానంతర మనోవేదన.', hi: 'मुफ़्त 24×7 परामर्श — तनाव, प्रसव के बाद उदासी, संकट।' }, langs: 'te · hi · en +' },
  { number: '15100', icon: 'scale', tone: 'info', name: { en: 'NALSA free legal aid', te: 'NALSA ఉచిత న్యాయ సహాయం', hi: 'NALSA मुफ़्त कानूनी सहायता' }, purpose: { en: 'Free lawyer and legal advice. Women and children qualify regardless of income.', te: 'ఉచిత న్యాయవాది, సలహా. మహిళలు, పిల్లలకు ఆదాయంతో సంబంధం లేకుండా.', hi: 'मुफ़्त वकील और सलाह। महिलाएँ और बच्चे आय की परवाह किए बिना पात्र।' }, langs: 'All' },
];

// Verification (see docs/DATA_VERIFICATION.md). Official page that lists each number, and the date it was checked.
const MS = 'https://missionshakti.wcd.gov.in/';
const HELPLINE_SOURCES = {
  112: MS, 181: 'https://missionshakti.wcd.gov.in/about', 1098: MS, 1930: 'https://cybercrime.gov.in/home',
  14416: 'https://telemanas.mohfw.gov.in/home', 15100: 'https://nalsa.gov.in/womens-assistance/',
  108: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2269699&reg=3&lang=1',
};
for (const h of HELPLINES) {
  const src = HELPLINE_SOURCES[h.number];
  Object.assign(h, src ? { verified: true, source: src, verified_on: '2026-11-24' } : { verified: false, source: 'Not yet confirmed on an official page' });
}
