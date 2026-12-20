// Mother & child health data. ⚠ Needs review by a health professional before launch (§11).

// DANGER_SIGNS checked 2026-11-24 against the official Mother and Child Protection (MCP) card of MoHFW and
// MWCD (NHM copy): pregnancy danger signs on page 4, newborn danger signs ("Neonatal Care") on page 28, and the
// ANM's newborn check items on page 5. Wording was aligned with the card where the card is broader (no guesses);
// items that are NOT on the card are kept and listed in `review` for a health professional.
export const DANGER_SIGNS_SOURCE = {
  verified: 'partial',
  verified_on: '2026-11-24',
  source: 'https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Card_English_version.pdf',
  review: [
    'p-pain (severe belly pain) is not among the card’s danger signs',
    'p-move (baby moving less) is not among the card’s danger signs (the card only records fetal movement at check-ups)',
    'n-breath: the card says "difficulty in breathing"; the "60 or more a minute" threshold is not on the card',
    'n-chest and n-cord appear on the card only as items the ANM checks, not in the family danger-sign box',
    'Telugu and Hindi wording of p-bleed, p-fever, p-swell, p-anaemia, p-labour, n-cry and n-stool (new or changed) needs review',
  ],
};

export const DANGER_SIGNS = [
  // pregnancy
  { id: 'p-bleed', group: 'pregnancy', icon: 'droplets', text: { en: 'Any bleeding in pregnancy, or heavy bleeding during or after delivery', te: 'గర్భంలో ఏ రక్తస్రావమైనా, లేదా ప్రసవ సమయంలో / తర్వాత ఎక్కువ రక్తస్రావం', hi: 'गर्भावस्था में कोई भी खून आना, या प्रसव के दौरान / बाद ज़्यादा खून आना' }, kw: ['bleeding', 'blood', 'raktham', 'రక్తం', 'రక్తస్రావం', 'khoon', 'खून'] },
  { id: 'p-head', group: 'pregnancy', icon: 'brain', text: { en: 'Severe headache or blurred vision', te: 'తీవ్రమైన తలనొప్పి లేదా మసక చూపు', hi: 'तेज़ सिरदर्द या धुंधला दिखना' }, kw: ['headache', 'blurred', 'blur', 'thalanoppi', 'తలనొప్పి', 'masaka', 'sirdard', 'सिरदर्द', 'धुंधला'] },
  { id: 'p-fits', group: 'pregnancy', icon: 'zap', text: { en: 'Fits (convulsions)', te: 'ఫిట్స్ (మూర్ఛ)', hi: 'दौरे (झटके)' }, kw: ['fits', 'fit', 'convulsion', 'moorcha', 'మూర్ఛ', 'ఫిట్స్', 'daure', 'दौरे', 'झटके'] },
  { id: 'p-fever', group: 'pregnancy', icon: 'flame', text: { en: 'High fever in pregnancy or within a month after delivery', te: 'గర్భంలో లేదా ప్రసవం తర్వాత నెలలోపు అధిక జ్వరం', hi: 'गर्भावस्था में या प्रसव के एक महीने के भीतर तेज़ बुखार' }, kw: ['fever', 'jvaram', 'jwaram', 'జ్వరం', 'bukhar', 'बुखार'] },
  { id: 'p-pain', group: 'pregnancy', icon: 'circle-alert', text: { en: 'Severe pain in the belly', te: 'తీవ్రమైన కడుపు నొప్పి', hi: 'पेट में तेज़ दर्द' }, kw: ['belly pain', 'stomach pain', 'abdominal', 'kadupu noppi', 'కడుపు నొప్పి', 'pet dard', 'पेट दर्द', 'पेट में दर्द'] },
  { id: 'p-move', group: 'pregnancy', icon: 'baby', text: { en: 'Baby moving less than usual', te: 'బిడ్డ కదలికలు తగ్గడం', hi: 'बच्चे का कम हिलना' }, kw: ['moving less', 'not moving', 'no movement', 'kadalika', 'కదలిక', 'కదలడం లేదు', 'hil nahi', 'हिल नहीं', 'कम हिल'] },
  { id: 'p-swell', group: 'pregnancy', icon: 'hand', text: { en: 'Swelling all over the body, or of the face and hands', te: 'శరీరమంతా వాపు, లేదా ముఖం, చేతుల వాపు', hi: 'पूरे शरीर में सूजन, या चेहरे और हाथों में सूजन' }, kw: ['swelling', 'swollen', 'vapu', 'వాపు', 'వాచాయి', 'వాచింది', 'వాచిపోయ', 'ఉబ్బాయి', 'ఉబ్బింది', 'soojan', 'सूजन', 'सूज गए', 'सूज गई', 'सूज गया'] },
  { id: 'p-water', group: 'pregnancy', icon: 'waves', text: { en: 'Water leaking before labour pains', te: 'నొప్పులు రాకముందే నీరు కారడం', hi: 'दर्द से पहले पानी आना' }, kw: ['water leaking', 'water broke', 'neeru', 'నీరు', 'pani', 'पानी'] },
  { id: 'p-anaemia', group: 'pregnancy', icon: 'heart-pulse', text: { en: 'Severe anaemia, with or without breathlessness', te: 'తీవ్రమైన రక్తహీనత, ఆయాసంతో లేదా లేకుండా', hi: 'गंभीर खून की कमी (एनीमिया), साँस फूलने के साथ या बिना' }, kw: ['anaemia', 'anemia', 'breathless', 'breathlessness', 'short of breath', 'rakthaheenatha', 'రక్తహీనత', 'ఆయాసం', 'खून की कमी', 'एनीमिया', 'साँस फूल', 'सांस फूल'] },
  { id: 'p-labour', group: 'pregnancy', icon: 'hourglass', text: { en: 'Labour pains for more than 12 hours', te: '12 గంటలకు పైగా ప్రసవ నొప్పులు', hi: '12 घंटे से ज़्यादा प्रसव पीड़ा' }, kw: ['12 hours', 'long labour', 'long labor', 'prolonged labour', 'prolonged labor', '12 గంటలు', '12 घंटे'] },
  // newborn
  { id: 'n-feed', group: 'newborn', icon: 'milk', text: { en: 'Baby not feeding well', te: 'బిడ్డ సరిగా పాలు తాగడం లేదు', hi: 'शिशु ठीक से दूध नहीं पी रहा' }, kw: ['not feeding', 'not drinking', 'no milk', 'palu', 'పాలు', 'doodh', 'दूध'] },
  { id: 'n-fits', group: 'newborn', icon: 'zap', text: { en: 'Baby has fits', te: 'బిడ్డకు ఫిట్స్ వస్తున్నాయి', hi: 'शिशु को दौरे पड़ रहे हैं' }, kw: ['baby fits', 'fits', 'moorcha', 'మూర్ఛ', 'daure', 'दौरे'] },
  { id: 'n-breath', group: 'newborn', icon: 'wind', text: { en: 'Fast breathing (60 or more a minute)', te: 'వేగంగా శ్వాస (నిమిషానికి 60 లేదా ఎక్కువ)', hi: 'तेज़ साँस (मिनट में 60 या अधिक)' }, kw: ['fast breathing', 'breathing fast', 'swasa', 'శ్వాస', 'saans', 'साँस', 'सांस'] },
  { id: 'n-chest', group: 'newborn', icon: 'activity', text: { en: 'Chest drawing in while breathing', te: 'శ్వాస తీసుకునేటప్పుడు ఛాతీ లోపలికి పోవడం', hi: 'साँस लेते समय छाती अंदर धँसना' }, kw: ['chest', 'chest drawing', 'chathi', 'ఛాతీ', 'chhati', 'छाती'] },
  { id: 'n-temp', group: 'newborn', icon: 'thermometer', text: { en: 'Fever, or very cold to touch', te: 'జ్వరం లేదా శరీరం బాగా చల్లగా ఉండటం', hi: 'बुखार या शरीर बहुत ठंडा' }, kw: ['cold', 'very cold', 'challaga', 'చల్లగా', 'thanda', 'ठंडा', 'fever', 'జ్వరం', 'बुखार'] },
  { id: 'n-floppy', group: 'newborn', icon: 'moon', text: { en: 'Very sleepy, floppy or not moving', te: 'బాగా నిద్రమత్తుగా, మెత్తగా, కదలకుండా', hi: 'बहुत सुस्त, ढीला या हिल नहीं रहा' }, kw: ['sleepy', 'floppy', 'not moving', 'nidra', 'నిద్ర', 'sust', 'सुस्त'] },
  { id: 'n-yellow', group: 'newborn', icon: 'sun', text: { en: 'Yellow palms or soles', te: 'అరచేతులు లేదా అరికాళ్లు పసుపు రంగు', hi: 'हथेलियाँ या तलवे पीले' }, kw: ['yellow', 'jaundice', 'pasupu', 'పసుపు', 'peela', 'पीला', 'पीले'] },
  { id: 'n-cry', group: 'newborn', icon: 'volume-2', text: { en: 'Baby is unable to cry', te: 'బిడ్డ ఏడవలేకపోవడం', hi: 'शिशु रो नहीं पा रहा' }, kw: ['not crying', 'unable to cry', 'cannot cry', 'can not cry', 'ఏడవడం లేదు', 'ఏడవలేక', 'रो नहीं'] },
  { id: 'n-stool', group: 'newborn', icon: 'droplets', text: { en: 'Blood in the baby’s stool', te: 'బిడ్డ మలంలో రక్తం', hi: 'शिशु के मल में खून' }, kw: ['blood in stool', 'bloody stool', 'blood in potty', 'మలంలో రక్తం', 'मल में खून', 'पॉटी में खून'] },
  { id: 'n-cord', group: 'newborn', icon: 'circle-alert', text: { en: 'Red skin or pus around the cord', te: 'బొడ్డు చుట్టూ ఎరుపు లేదా చీము', hi: 'नाभि के आसपास लाली या मवाद' }, kw: ['cord', 'pus', 'boddu', 'బొడ్డు', 'nabhi', 'नाभि'] },
];

// National Immunization Schedule (India). Checked 2026-11-24 against the PIB backgrounder of 17 Mar 2026 and the
// NHM NIS PDF (VACCINE_SOURCE below). Every visit and dose matches except the items in VACCINE_SOURCE.review,
// which are left as they were for a health professional to decide (not changed on a guess).
export const VACCINE_SOURCE = {
  verified_on: '2026-11-24',
  sources: [
    'https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/mar/doc2026320830601.pdf',
    'https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/report/National_%20Immunization_Schedule.pdf',
  ],
  review: [
    'fIPV-3 at 9–12 months is not in either official table (only a news report mentions a third fIPV dose)',
    'HPV vaccine for 14-year-old girls (national campaign launched 28 Feb 2026) is not in this list',
  ],
};

export const VACCINE_VISITS = [
  { id: 'birth', ageDays: 0, label: { en: 'At birth', te: 'పుట్టినప్పుడు', hi: 'जन्म पर' }, doses: ['BCG', 'OPV-0', 'Hepatitis B (birth dose)'] },
  { id: 'w6', ageDays: 42, label: { en: '6 weeks', te: '6 వారాలు', hi: '6 सप्ताह' }, doses: ['OPV-1', 'Pentavalent-1', 'Rotavirus-1', 'fIPV-1', 'PCV-1'] },
  { id: 'w10', ageDays: 70, label: { en: '10 weeks', te: '10 వారాలు', hi: '10 सप्ताह' }, doses: ['OPV-2', 'Pentavalent-2', 'Rotavirus-2'] },
  { id: 'w14', ageDays: 98, label: { en: '14 weeks', te: '14 వారాలు', hi: '14 सप्ताह' }, doses: ['OPV-3', 'Pentavalent-3', 'Rotavirus-3', 'fIPV-2', 'PCV-2'] },
  { id: 'm9', ageDays: 270, label: { en: '9–12 months', te: '9–12 నెలలు', hi: '9–12 महीने' }, doses: ['MR-1 (measles-rubella)', 'PCV booster', 'fIPV-3', 'JE-1 (in endemic districts)', 'Vitamin A (1st dose)'] },
  { id: 'm16', ageDays: 480, label: { en: '16–24 months', te: '16–24 నెలలు', hi: '16–24 महीने' }, doses: ['MR-2', 'DPT booster-1', 'OPV booster', 'JE-2 (in endemic districts)', 'Vitamin A (2nd dose, then every 6 months to age 5)'] },
  { id: 'y5', ageDays: 1825, label: { en: '5–6 years', te: '5–6 సంవత్సరాలు', hi: '5–6 वर्ष' }, doses: ['DPT booster-2'] },
  { id: 'y10', ageDays: 3650, label: { en: '10 years', te: '10 సంవత్సరాలు', hi: '10 वर्ष' }, doses: ['Td'] },
  { id: 'y16', ageDays: 5840, label: { en: '16 years', te: '16 సంవత్సరాలు', hi: '16 वर्ष' }, doses: ['Td'] },
];

export function visitDue(child, visit) {
  const d = new Date(child.dob + 'T00:00:00');
  d.setDate(d.getDate() + visit.ageDays);
  return d;
}

/** Status per visit: done | overdue | due (within 7 days) | upcoming */
export function vaccineStatus(child, given = {}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return VACCINE_VISITS.map((v) => {
    const due = visitDue(child, v);
    const done = Boolean(given[`${child.id}:${v.id}`]);
    const days = Math.round((due - today) / 86400000);
    const status = done ? 'done' : days < -14 ? 'overdue' : days <= 7 ? 'due' : 'upcoming';
    return { visit: v, due, days, done, status, givenOn: given[`${child.id}:${v.id}`] || null };
  });
}

// Mood check-in (written for this app; not a validated clinical scale — a screening aid only).
export const MANASU_QUESTIONS = [
  { id: 'q1', text: { en: 'In the past week, have you been able to laugh and enjoy small things?', te: 'గత వారంలో చిన్న విషయాలకు నవ్వగలిగారా, ఆనందించగలిగారా?', hi: 'पिछले हफ़्ते क्या आप छोटी-छोटी बातों पर हँस पाईं और खुश हो पाईं?' }, reverse: true },
  { id: 'q2', text: { en: 'Have you felt sad, low or tearful?', te: 'మీకు దిగులుగా, నిరుత్సాహంగా లేదా ఏడుపు వచ్చేలా అనిపించిందా?', hi: 'क्या आप उदास, निराश या रोने जैसी महसूस करती रहीं?' } },
  { id: 'q3', text: { en: 'Have you felt worried or scared for no clear reason?', te: 'స్పష్టమైన కారణం లేకుండా భయం లేదా ఆందోళన అనిపించిందా?', hi: 'क्या बिना वजह चिंता या डर लगा?' } },
  { id: 'q4', text: { en: 'Has sleep been hard even when the baby sleeps?', te: 'బిడ్డ నిద్రపోయినప్పుడు కూడా మీకు నిద్ర పట్టడం కష్టంగా ఉందా?', hi: 'क्या शिशु के सोने पर भी आपको नींद नहीं आई?' } },
  { id: 'q5', text: { en: 'Have things felt too much to cope with?', te: 'విషయాలు తట్టుకోలేనంత ఎక్కువగా అనిపించాయా?', hi: 'क्या सब कुछ संभालना बहुत भारी लगा?' } },
  { id: 'q6', text: { en: 'Have you felt alone, with no one to share with?', te: 'పంచుకోవడానికి ఎవరూ లేనట్టు ఒంటరిగా అనిపించిందా?', hi: 'क्या अकेलापन लगा, जैसे बात करने वाला कोई नहीं?' } },
  { id: 'q7', crisis: true, text: { en: 'Have you had thoughts of harming yourself?', te: 'మీకు మిమ్మల్ని మీరు గాయపరచుకోవాలనే ఆలోచనలు వచ్చాయా?', hi: 'क्या आपको खुद को नुकसान पहुँचाने के विचार आए?' } },
];
export const MANASU_OPTIONS = [
  { v: 0, label: { en: 'Not at all', te: 'అస్సలు లేదు', hi: 'बिल्कुल नहीं' } },
  { v: 1, label: { en: 'Sometimes', te: 'కొన్నిసార్లు', hi: 'कभी-कभी' } },
  { v: 2, label: { en: 'Often', te: 'తరచుగా', hi: 'अक्सर' } },
  { v: 3, label: { en: 'Most of the time', te: 'ఎక్కువ సమయం', hi: 'ज़्यादातर समय' } },
];

// Poshan Thali — local Andhra / Telangana meals. ⚠ Nutritionist review pending; general guidance only.
export const MEALS = [
  { id: 'ragi', slot: 'breakfast', stage: 'both', cost: 12, name: { en: 'Ragi java with jaggery', te: 'బెల్లంతో రాగి జావ', hi: 'गुड़ के साथ रागी दलिया' }, nutrients: ['Iron', 'Calcium'] },
  { id: 'pesarattu', slot: 'breakfast', stage: 'both', cost: 18, name: { en: 'Pesarattu with ginger chutney', te: 'అల్లం చట్నీతో పెసరట్టు', hi: 'अदरक चटनी के साथ पेसरट्टू' }, nutrients: ['Protein', 'Folate'] },
  { id: 'idli', slot: 'breakfast', stage: 'both', cost: 20, name: { en: 'Idli with sambar', te: 'ఇడ్లీ సాంబార్', hi: 'इडली सांबर' }, nutrients: ['Protein'] },
  { id: 'palakura', slot: 'lunch', stage: 'both', cost: 30, name: { en: 'Palakura pappu (spinach dal) with rice', te: 'పాలకూర పప్పు అన్నం', hi: 'पालक दाल और चावल' }, nutrients: ['Iron', 'Folate', 'Protein'] },
  { id: 'gongura', slot: 'lunch', stage: 'both', cost: 30, name: { en: 'Gongura pappu with rice', te: 'గోంగూర పప్పు అన్నం', hi: 'गोंगुरा दाल और चावल' }, nutrients: ['Iron', 'Protein'] },
  { id: 'munagaku', slot: 'lunch', stage: 'feeding', cost: 25, name: { en: 'Drumstick-leaf (munagaku) pappu', te: 'మునగాకు పప్పు', hi: 'सहजन पत्ती की दाल' }, nutrients: ['Iron', 'Calcium'] },
  { id: 'fish', slot: 'lunch', stage: 'both', cost: 45, name: { en: 'Local fish curry with rice', te: 'చేపల పులుసు అన్నం', hi: 'मछली करी और चावल' }, nutrients: ['Protein', 'Omega-3'] },
  { id: 'egg', slot: 'dinner', stage: 'both', cost: 35, name: { en: 'Egg curry, rice and curd', te: 'గుడ్డు కూర, అన్నం, పెరుగు', hi: 'अंडा करी, चावल और दही' }, nutrients: ['Protein', 'Calcium'] },
  { id: 'jonna', slot: 'dinner', stage: 'both', cost: 25, name: { en: 'Jonna rotte with tomato pappu', te: 'జొన్న రొట్టె, టమాటా పప్పు', hi: 'ज्वार रोटी और टमाटर दाल' }, nutrients: ['Fibre', 'Protein'] },
  { id: 'curdrice', slot: 'dinner', stage: 'both', cost: 18, name: { en: 'Curd rice with cucumber', te: 'దోసకాయతో పెరుగన్నం', hi: 'खीरे के साथ दही चावल' }, nutrients: ['Calcium'] },
  { id: 'sprouts', slot: 'snack', stage: 'pregnancy', cost: 12, name: { en: 'Sprouted green gram salad', te: 'మొలకెత్తిన పెసల సలాడ్', hi: 'अंकुरित मूंग सलाद' }, nutrients: ['Protein', 'Folate'] },
  { id: 'palli', slot: 'snack', stage: 'both', cost: 8, name: { en: 'Peanut-jaggery laddu (palli undalu)', te: 'పల్లి ఉండలు', hi: 'मूंगफली-गुड़ लड्डू' }, nutrients: ['Protein', 'Iron'] },
  { id: 'nuvvulu', slot: 'snack', stage: 'feeding', cost: 8, name: { en: 'Sesame-jaggery laddu (nuvvula undalu)', te: 'నువ్వుల ఉండలు', hi: 'तिल-गुड़ लड्डू' }, nutrients: ['Iron', 'Calcium'] },
  { id: 'banana', slot: 'snack', stage: 'both', cost: 12, name: { en: 'Banana with boiled chana', te: 'అరటిపండు, ఉడికించిన శనగలు', hi: 'केला और उबले चने' }, nutrients: ['Energy', 'Protein'] },
  { id: 'milk', slot: 'night', stage: 'both', cost: 10, name: { en: 'Warm milk', te: 'గోరువెచ్చని పాలు', hi: 'गुनगुना दूध' }, nutrients: ['Calcium', 'Protein'] },
];

export const STORIES = [
  { id: 's1', icon: 'shield', title: { en: 'My body belongs to me', te: 'నా శరీరం నాది', hi: 'मेरा शरीर मेरा है' },
    text: { en: 'Your body is yours. The parts covered by your innerwear are private. If anyone touches you there, or asks you to keep a touch secret, say NO, move away, and tell a safe adult.', te: 'నీ శరీరం నీదే. లోదుస్తులు కప్పే భాగాలు ప్రైవేట్. ఎవరైనా అక్కడ తాకితే, లేదా ఆ స్పర్శను రహస్యంగా ఉంచమంటే, వద్దు అని గట్టిగా చెప్పు, దూరంగా వెళ్ళు, నమ్మకమైన పెద్దవాళ్లకు చెప్పు.', hi: 'तुम्हारा शरीर तुम्हारा है। अंदर के कपड़ों से ढके हिस्से निजी हैं। अगर कोई वहाँ छुए या छूने की बात छिपाने को कहे, तो ज़ोर से ना कहो, दूर जाओ और किसी भरोसेमंद बड़े को बताओ।' } },
  { id: 's2', icon: 'hand', title: { en: "It's okay to say NO", te: 'వద్దు అనడం తప్పు కాదు', hi: 'ना कहना ठीक है' },
    text: { en: 'If anyone makes you feel scared or uncomfortable — even someone you know — you can say NO loudly. Saying no is not rude. You will not be in trouble.', te: 'ఎవరైనా — తెలిసినవాళ్లైనా — నిన్ను భయపెడితే లేదా ఇబ్బంది పెడితే, గట్టిగా వద్దు అని చెప్పొచ్చు. వద్దు అనడం మర్యాద లేకపోవడం కాదు. నిన్ను ఎవరూ తిట్టరు.', hi: 'अगर कोई — जान-पहचान वाला भी — तुम्हें डराए या असहज करे, तो तुम ज़ोर से ना कह सकते हो। ना कहना बदतमीज़ी नहीं है। तुम्हें कोई डाँटेगा नहीं।' } },
  { id: 's3', icon: 'gift', title: { en: 'No secret surprises', te: 'రహస్య ఆశ్చర్యాలు వద్దు', hi: 'छिपाने वाले राज़ नहीं' },
    text: { en: 'Surprises like birthday gifts are fun because everyone finds out soon. But secrets about touching or photos are never okay. Always tell a safe adult.', te: 'పుట్టినరోజు బహుమతి లాంటి ఆశ్చర్యాలు సరదాగా ఉంటాయి, ఎందుకంటే అందరికీ త్వరలో తెలుస్తుంది. కానీ స్పర్శ లేదా ఫొటోల గురించి రహస్యాలు ఎప్పుడూ సరికావు. ఎప్పుడూ నమ్మకమైన పెద్దవాళ్లకు చెప్పు.', hi: 'जन्मदिन के तोहफ़े जैसे सरप्राइज़ मज़ेदार होते हैं क्योंकि सबको जल्दी पता चल जाता है। लेकिन छूने या फ़ोटो से जुड़े राज़ कभी ठीक नहीं। हमेशा किसी भरोसेमंद बड़े को बताओ।' } },
  { id: 's4', icon: 'users', title: { en: 'My five safe adults', te: 'నా ఐదుగురు నమ్మకమైన పెద్దలు', hi: 'मेरे पाँच भरोसेमंद बड़े' },
    text: { en: 'Safe adults are grown-ups you trust, like Amma, Nanna or a teacher. Count your five safe adults on your fingers. Tell them whenever something feels wrong.', te: 'నమ్మకమైన పెద్దలు అంటే అమ్మ, నాన్న, టీచర్ లాంటి నువ్వు నమ్మే వాళ్లు. నీ ఐదుగురు నమ్మకమైన పెద్దలను వేళ్లపై లెక్కపెట్టు. ఏదైనా తప్పుగా అనిపిస్తే వాళ్లకు చెప్పు.', hi: 'भरोसेमंद बड़े वे हैं जिन पर तुम भरोसा करते हो, जैसे माँ, पापा या टीचर। अपनी उँगलियों पर अपने पाँच भरोसेमंद बड़ों को गिनो। कुछ भी गलत लगे तो उन्हें बताओ।' } },
  { id: 's5', icon: 'map-pin', title: { en: 'If I get lost', te: 'నేను తప్పిపోతే', hi: 'अगर मैं खो जाऊँ' },
    text: { en: 'If you get lost, stay where you are. Ask a mother with children, a shopkeeper or a police officer for help. Show them the QR tag on your bag and say your parent’s phone number.', te: 'తప్పిపోతే, ఉన్న చోటే ఉండు. పిల్లలతో ఉన్న అమ్మను, షాపు వాళ్లను లేదా పోలీసును సహాయం అడుగు. నీ బ్యాగ్‌పై ఉన్న QR ట్యాగ్ చూపించు, అమ్మ-నాన్న ఫోన్ నంబర్ చెప్పు.', hi: 'अगर खो जाओ तो वहीं रुको। बच्चों वाली किसी माँ, दुकानदार या पुलिस से मदद माँगो। अपने बैग का QR टैग दिखाओ और माता-पिता का फ़ोन नंबर बताओ।' } },
];
