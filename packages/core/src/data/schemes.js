// Central, Andhra Pradesh and Telangana schemes for women and children. Summaries written in plain language
// from the official pages listed in `link` / `sources` (see SCHEME_SOURCES at the end and
// docs/DATA_VERIFICATION.md). Amounts and rules change: every card tells the user to confirm on the official
// page. State schemes are added only from official state government pages (§9.1).

export const LAST_REVIEWED = '24 Nov 2026';

export const QUESTIONS = [
  { id: 'pregnant', icon: 'baby', q: { en: 'Are you pregnant now?', te: 'మీరు ఇప్పుడు గర్భవతిగా ఉన్నారా?', hi: 'क्या आप अभी गर्भवती हैं?' }, type: 'yn' },
  { id: 'infant', icon: 'milk', q: { en: 'Do you have a baby under 1 year?', te: 'మీకు 1 సంవత్సరం లోపు బిడ్డ ఉన్నారా?', hi: 'क्या आपका 1 साल से छोटा बच्चा है?' }, type: 'yn' },
  { id: 'childNo', icon: 'users', q: { en: 'Is this (or will this be) your first or second child?', te: 'ఇది మీ మొదటి లేదా రెండవ బిడ్డా?', hi: 'यह आपका पहला या दूसरा बच्चा है?' }, type: 'choice', options: [['1', { en: 'First', te: 'మొదటి', hi: 'पहला' }], ['2g', { en: 'Second — a girl', te: 'రెండవ — ఆడపిల్ల', hi: 'दूसरा — बेटी' }], ['2b', { en: 'Second — a boy', te: 'రెండవ — మగపిల్లవాడు', hi: 'दूसरा — बेटा' }], ['na', { en: 'Not applicable', te: 'వర్తించదు', hi: 'लागू नहीं' }]] },
  { id: 'girl10', icon: 'sprout', q: { en: 'Do you have a daughter younger than 10?', te: 'మీకు 10 ఏళ్ల లోపు కూతురు ఉందా?', hi: 'क्या आपकी 10 साल से छोटी बेटी है?' }, type: 'yn' },
  { id: 'child6', icon: 'toy-brick', q: { en: 'Do you have a child under 6 years?', te: 'మీకు 6 ఏళ్ల లోపు పిల్లలు ఉన్నారా?', hi: 'क्या आपका 6 साल से छोटा बच्चा है?' }, type: 'yn' },
  { id: 'income', icon: 'indian-rupee', q: { en: 'Yearly family income?', te: 'కుటుంబ వార్షిక ఆదాయం?', hi: 'परिवार की सालाना आय?' }, type: 'choice', options: [['low', { en: 'Below ₹2.5 lakh', te: '₹2.5 లక్షల లోపు', hi: '₹2.5 लाख से कम' }], ['mid', { en: '₹2.5 – 8 lakh', te: '₹2.5 – 8 లక్షలు', hi: '₹2.5 – 8 लाख' }], ['high', { en: 'Above ₹8 lakh', te: '₹8 లక్షలకు పైగా', hi: '₹8 लाख से अधिक' }]] },
  { id: 'card', icon: 'badge-check', q: { en: 'Do you have a BPL / ration card, or are you SC / ST?', te: 'మీకు BPL / రేషన్ కార్డు ఉందా, లేదా మీరు SC / ST వారా?', hi: 'क्या आपके पास BPL / राशन कार्ड है, या आप SC / ST हैं?' }, type: 'yn' },
  { id: 'govtJob', icon: 'briefcase', q: { en: 'Do you have a regular government / PSU job?', te: 'మీకు రెగ్యులర్ ప్రభుత్వ / PSU ఉద్యోగం ఉందా?', hi: 'क्या आपकी नियमित सरकारी / PSU नौकरी है?' }, type: 'yn' },
  { id: 'violence', icon: 'heart-handshake', q: { en: 'Are you facing violence or harassment, or need legal help?', te: 'మీరు హింస, వేధింపులు ఎదుర్కొంటున్నారా లేదా న్యాయ సహాయం కావాలా?', hi: 'क्या आप हिंसा या उत्पीड़न झेल रही हैं, या कानूनी मदद चाहिए?' }, type: 'yn' },
  { id: 'noLpg', icon: 'flame', q: { en: 'Is your household without an LPG gas connection?', te: 'మీ ఇంటికి LPG గ్యాస్ కనెక్షన్ లేదా?', hi: 'क्या आपके घर में LPG गैस कनेक्शन नहीं है?' }, type: 'yn' },
  { id: 'business', icon: 'store', q: { en: 'Do you want a loan to start a new business?', te: 'కొత్త వ్యాపారం ప్రారంభించడానికి రుణం కావాలా?', hi: 'क्या नया व्यवसाय शुरू करने के लिए ऋण चाहिए?' }, type: 'yn' },
  { id: 'state', icon: 'map-pin', q: { en: 'Which state do you live in?', te: 'మీరు ఏ రాష్ట్రంలో ఉంటున్నారు?', hi: 'आप किस राज्य में रहती हैं?' }, type: 'choice', options: [['AP', { en: 'Andhra Pradesh', te: 'ఆంధ్రప్రదేశ్', hi: 'आंध्र प्रदेश' }], ['TS', { en: 'Telangana', te: 'తెలంగాణ', hi: 'तेलंगाना' }], ['other', { en: 'Other', te: 'ఇతర', hi: 'अन्य' }]] },
];

const yes = (a, k) => a[k] === 'yes';
const unknown = (a, k) => a[k] == null;

export const SCHEMES = [
  {
    id: 'pmmvy', level: 'Central', icon: 'baby', tone: 'accent',
    name: { en: 'Pradhan Mantri Matru Vandana Yojana (PMMVY)', te: 'ప్రధానమంత్రి మాతృ వందన యోజన (PMMVY)', hi: 'प्रधानमंत्री मातृ वंदना योजना (PMMVY)' },
    short: { en: 'Cash support for pregnant and breastfeeding mothers', te: 'గర్భిణులు, పాలిచ్చే తల్లులకు నగదు సహాయం', hi: 'गर्भवती और स्तनपान कराने वाली माताओं को नकद सहायता' },
    benefits: ['₹5,000 for the first child in two instalments: ₹3,000 after you register the pregnancy and have at least two antenatal check-ups, and ₹2,000 after the birth is registered and the baby has had the 14-week vaccines', '₹6,000 in one instalment for a second child if the baby is a girl', 'Paid by DBT into your Aadhaar-seeded bank or post office account', 'You qualify if any one applies: SC / ST; 40% or more disability; BPL or NFSA ration card; PM-JAY card; e-Shram card; PM-Kisan farmer; MGNREGA job card; net family income under ₹8 lakh a year; or you are a pregnant / breastfeeding Anganwadi worker, helper or ASHA', 'Age 18 years 7 months to 55 years at childbirth; register within 270 days after the birth'],
    documents: ['Aadhaar card', 'Aadhaar-mapped bank / post office account details', 'Mobile number', 'MCP / RCH card', 'One eligibility proof (e.g. ration card, SC/ST certificate, e-Shram card, MGNREGA job card, income certificate)', "Child's birth certificate and vaccination details (for the later instalment)"],
    apply: ['Ask your Anganwadi worker or ASHA to fill the form online for you', 'Or apply yourself on the PMMVY portal (pmmvy.wcd.gov.in)', 'Track your application status on the same portal'],
    link: 'https://pmmvy.wcd.gov.in/Home/FrequentlyAskedQuestions',
    rule(a) {
      const r = [];
      const mother = yes(a, 'pregnant') || yes(a, 'infant');
      if (!mother && !unknown(a, 'pregnant')) return { status: 'no', reasons: ['For pregnant women and mothers of babies under 1'] };
      if (a.childNo === '2b') return { status: 'no', reasons: ['Second child benefit is only for a girl child'] };
      // NFSA 2013 exclusion, confirmed in the MWCD press release of 19 Mar 2025 (SCHEME_SOURCES.pmmvy).
      if (yes(a, 'govtJob')) return { status: 'no', reasons: ['Women in regular Central / State government or PSU jobs, or who get similar benefits under any law, are excluded'] };
      if (mother) r.push('Pregnant or mother of an infant');
      if (a.childNo === '2g') r.push('Second child is a girl → ₹6,000');
      const incomeOk = a.income === 'low' || a.income === 'mid' || yes(a, 'card');
      if (incomeOk) { r.push('Income / card criterion met'); return { status: mother ? 'eligible' : 'maybe', reasons: r }; }
      return { status: 'maybe', reasons: [...r, 'Check the income / category criteria on the portal'] };
    },
  },
  {
    id: 'jsy', level: 'Central (NHM)', icon: 'hospital', tone: 'ok',
    name: { en: 'Janani Suraksha Yojana (JSY)', te: 'జనని సురక్ష యోజన (JSY)', hi: 'जननी सुरक्षा योजना (JSY)' },
    short: { en: 'Cash help for giving birth in a hospital', te: 'ఆసుపత్రిలో ప్రసవానికి నగదు సహాయం', hi: 'अस्पताल में प्रसव के लिए नकद सहायता' },
    benefits: ['Cash help when you deliver in a government health centre or an accredited private hospital', 'In Andhra Pradesh and Telangana (High Performing States) it is for BPL, SC and ST mothers', "Mother's package in these states: ₹700 in rural areas, ₹600 in urban areas", 'The ASHA worker helps you register and reach the hospital'],
    documents: ['Proof of BPL / SC / ST status', 'Other papers your ASHA / ANM asks for (MCP card, bank details)'],
    apply: ['Register your pregnancy with the ASHA / ANM', 'Deliver in a government health centre or an accredited private hospital', 'Ask the ASHA / hospital how the cash is paid'],
    link: 'https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309',
    rule(a) {
      if (!yes(a, 'pregnant') && !unknown(a, 'pregnant')) return { status: 'no', reasons: ['For pregnant women'] };
      const hps = a.state === 'AP' || a.state === 'TS';
      if (hps && !yes(a, 'card') && !unknown(a, 'card')) return { status: 'no', reasons: ['In AP/Telangana JSY is for BPL, SC and ST mothers'] };
      if (yes(a, 'card')) return { status: yes(a, 'pregnant') ? 'eligible' : 'maybe', reasons: ['BPL / SC / ST', 'Deliver in a government or accredited hospital'] };
      return { status: 'maybe', reasons: ['Depends on your state and category'] };
    },
  },
  {
    id: 'jssk', level: 'Central (NHM)', icon: 'ambulance', tone: 'ok',
    name: { en: 'Janani Shishu Suraksha Karyakram (JSSK)', te: 'జనని శిశు సురక్ష కార్యక్రమం (JSSK)', hi: 'जननी शिशु सुरक्षा कार्यक्रम (JSSK)' },
    short: { en: 'Free delivery, medicines and transport in government hospitals', te: 'ప్రభుత్వ ఆసుపత్రుల్లో ఉచిత ప్రసవం, మందులు, రవాణా', hi: 'सरकारी अस्पतालों में मुफ़्त प्रसव, दवाएँ और परिवहन' },
    benefits: ['Free normal delivery and C-section in public health institutions', 'Free medicines, consumables, tests, and blood when needed', 'Free food: 3 days for a normal delivery, 7 days for a C-section', 'Free transport from home to hospital, between hospitals on referral, and back home', 'Also covers pregnancy complications before and after delivery, and sick infants up to 1 year'],
    documents: ['MCP card, if you have one'],
    apply: ['No application — ask for JSSK services at any public health institution', 'Dial 102 (toll-free) for transport for pregnant women and sick infants; 108 for any medical emergency'],
    link: 'https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=842&lid=308',
    rule(a) {
      if (yes(a, 'pregnant') || yes(a, 'infant')) return { status: 'eligible', reasons: ['All pregnant women and sick infants in public hospitals'] };
      if (unknown(a, 'pregnant')) return { status: 'maybe', reasons: ['For pregnant women and infants'] };
      return { status: 'no', reasons: ['For pregnant women and infants under 1'] };
    },
  },
  {
    id: 'pmsma', level: 'Central', icon: 'stethoscope', tone: 'sky',
    name: { en: 'PM Surakshit Matritva Abhiyan (PMSMA)', te: 'ప్రధానమంత్రి సురక్షిత మాతృత్వ అభియాన్ (PMSMA)', hi: 'प्रधानमंत्री सुरक्षित मातृत्व अभियान (PMSMA)' },
    short: { en: 'Free specialist check-up on the 9th of every month', te: 'ప్రతి నెల 9వ తేదీన ఉచిత నిపుణుల పరీక్ష', hi: 'हर महीने की 9 तारीख़ को मुफ़्त विशेषज्ञ जाँच' },
    benefits: ['A free package of antenatal care on the 9th of every month', 'Given by OBGY specialists, physicians or radiologists at designated government health facilities', 'For women in the 2nd or 3rd trimester'],
    documents: ['MCP card, if you have one'],
    apply: ['Go to a designated government health facility on the 9th of the month', 'PMSMA toll-free helpline: 1800-180-1104'],
    link: 'https://pmsma.mohfw.gov.in/',
    rule(a) {
      if (yes(a, 'pregnant')) return { status: 'eligible', reasons: ['Pregnant (2nd / 3rd trimester)'] };
      return unknown(a, 'pregnant') ? { status: 'maybe', reasons: ['For pregnant women'] } : { status: 'no', reasons: ['For pregnant women'] };
    },
  },
  {
    id: 'ssy', level: 'Central', icon: 'sprout', tone: 'warn',
    name: { en: 'Sukanya Samriddhi Yojana (SSY)', te: 'సుకన్య సమృద్ధి యోజన (SSY)', hi: 'सुकन्या समृद्धि योजना (SSY)' },
    short: { en: 'High-interest savings account for a girl child', te: 'ఆడపిల్ల కోసం అధిక వడ్డీ పొదుపు ఖాతా', hi: 'बेटी के लिए अधिक ब्याज वाला बचत खाता' },
    benefits: ['Savings account opened in the name of a girl before she turns 10', 'Deposit from ₹250 to ₹1.5 lakh in a financial year', 'Only one account per girl; it matures 21 years after it is opened', 'Deposits qualify under section 80C and the interest is tax-free (section 10)', 'Withdrawal allowed for higher education; can be closed early for her marriage after she turns 18'],
    documents: ["Proof of the girl's age (birth certificate)", "Parent / guardian's KYC — ask the post office or bank for its list"],
    apply: ['Open the account at a post office or an authorised bank'],
    link: 'https://www.nsiindia.gov.in/InternalPage.aspx?Id_Pk=89',
    rule(a) {
      if (yes(a, 'girl10')) return { status: 'eligible', reasons: ['Daughter younger than 10'] };
      return unknown(a, 'girl10') ? { status: 'maybe', reasons: ['For a daughter under 10'] } : { status: 'no', reasons: ['Needs a daughter under 10'] };
    },
  },
  {
    id: 'poshan', level: 'Central (Anganwadi)', icon: 'salad', tone: 'ok',
    name: { en: 'Supplementary Nutrition · Poshan 2.0 (Anganwadi)', te: 'అనుబంధ పోషణ · పోషణ్ 2.0 (అంగన్వాడీ)', hi: 'पूरक पोषण · पोषण 2.0 (आंगनवाड़ी)' },
    short: { en: 'Free take-home ration or hot meals', te: 'ఉచిత టేక్-హోమ్ రేషన్ లేదా వేడి భోజనం', hi: 'मुफ़्त टेक-होम राशन या गर्म भोजन' },
    benefits: ['Every pregnant woman, and every mother until her baby is 6 months old, gets a take-home ration twice a month (NFSA 2013)', 'In Andhra Pradesh the monthly ration for mothers includes rice, dal, oil, 25 eggs, milk and a nutrition kit', 'Children 6 months–3 years: take-home ration (Balamrutham, eggs, milk). Children 3–6 years: a hot meal, egg and milk at the Anganwadi', 'Pre-school, health check-ups, immunisation and referrals through the Anganwadi'],
    documents: ['Papers the Anganwadi worker asks for at registration'],
    apply: ['Register at your nearest Anganwadi centre'],
    link: 'https://wdcw.ap.gov.in/Schemes/Saksham',
    rule(a) {
      if (yes(a, 'pregnant') || yes(a, 'infant') || yes(a, 'child6')) return { status: 'eligible', reasons: ['Pregnant, breastfeeding, or child under 6'] };
      return { status: unknown(a, 'child6') ? 'maybe' : 'no', reasons: ['For mothers and children under 6'] };
    },
  },
  {
    id: 'osc', level: 'Central (Mission Shakti)', icon: 'heart-handshake', tone: 'accent',
    name: { en: 'One Stop Centre (Sakhi) & Women Helpline 181', te: 'వన్ స్టాప్ సెంటర్ (సఖి) & మహిళా హెల్ప్‌లైన్ 181', hi: 'वन स्टॉप सेंटर (सखी) और महिला हेल्पलाइन 181' },
    short: { en: 'Medical, police, legal and counselling help in one place', te: 'వైద్య, పోలీస్, న్యాయ, కౌన్సెలింగ్ సహాయం ఒకే చోట', hi: 'चिकित्सा, पुलिस, कानूनी और परामर्श मदद एक जगह' },
    benefits: ['For any woman affected by violence, in private or public spaces', 'Medical aid, police assistance, legal aid and case management, and counselling', 'Temporary shelter for up to 5 days; her children (girls and boys up to 12) can stay with her', '181 is a toll-free, 24-hour line that connects you to the centre and to 112'],
    documents: ['Any ID you have (the official page lists no required documents)'],
    apply: ['Walk in to the One Stop Centre or call 181', 'In Visakhapatnam: Sakhi One Stop Centre, King George Hospital, near the Pediatric Ward, Maharanipeta'],
    link: 'https://missionshakti.wcd.gov.in/',
    rule(a) {
      if (yes(a, 'violence')) return { status: 'eligible', reasons: ['Every woman facing violence'] };
      return { status: 'maybe', reasons: ['Available to every woman who needs it'] };
    },
  },
  {
    id: 'nalsa', level: 'Central (NALSA)', icon: 'scale', tone: 'info',
    name: { en: 'Free legal aid (NALSA / DLSA)', te: 'ఉచిత న్యాయ సహాయం (NALSA / DLSA)', hi: 'मुफ़्त कानूनी सहायता (NALSA / DLSA)' },
    short: { en: 'A free lawyer for women and children, regardless of income', te: 'ఆదాయంతో సంబంధం లేకుండా మహిళలు, పిల్లలకు ఉచిత న్యాయవాది', hi: 'आय की परवाह किए बिना महिलाओं और बच्चों के लिए मुफ़्त वकील' },
    benefits: ['Free legal services, including a lawyer and legal advice', 'Every woman qualifies whatever her income, and every child up to 18 (section 12(c), Legal Services Authorities Act 1987)', 'No fee; the legal services authority decides on your application within 7 days'],
    documents: ['Application (the legal services office helps you fill it)', 'Identity proof'],
    apply: ['Call 15100 (toll-free National Legal Aid Helpline)', 'Walk in to the Taluk or District Legal Services Authority', 'Or apply online at scourtapp.nic.in/lsams'],
    link: 'https://nalsa.gov.in/legal-aid/',
    rule() { return { status: 'eligible', reasons: ['All women and children are entitled'] }; },
  },
  {
    id: 'vatsalya', level: 'Central (Mission Vatsalya)', icon: 'hand-heart', tone: 'sky',
    name: { en: 'Mission Vatsalya — sponsorship', te: 'మిషన్ వాత్సల్య — స్పాన్సర్‌షిప్', hi: 'मिशन वात्सल्य — प्रायोजन' },
    short: { en: 'Monthly support for children in difficult circumstances', te: 'కష్ట పరిస్థితుల్లో ఉన్న పిల్లలకు నెలవారీ సహాయం', hi: 'कठिन परिस्थितियों वाले बच्चों को मासिक सहायता' },
    benefits: ['₹4,000 a month per child', 'For a child whose mother is a widow, divorced or abandoned; an orphan living with relatives; a child whose parents have a life-threatening illness or cannot care for the child; a child in need of care and protection under the JJ Act 2015; or a child covered by PM CARES for Children', 'Family income up to ₹72,000 a year in rural areas, ₹96,000 elsewhere'],
    documents: ['Income certificate', "Proof of the child's circumstances (e.g. death certificate)", 'Other papers the District Child Protection Unit asks for'],
    apply: ['Contact the District Child Protection Unit (DCPU) or call 1098'],
    link: 'https://wdcw.ap.gov.in/Schemes/Vatsalya',
    rule(a) {
      if ((a.income === 'low' || yes(a, 'card')) && (yes(a, 'child6') || yes(a, 'girl10') || yes(a, 'infant'))) return { status: 'maybe', reasons: ['Family income must be under ₹72,000 (rural) / ₹96,000 a year', 'Depends on the child’s circumstances — DCPU decides'] };
      return { status: 'maybe', reasons: ['For children in difficult circumstances'] };
    },
  },
  {
    id: 'pmuy', level: 'Central', icon: 'flame', tone: 'warn',
    name: { en: 'PM Ujjwala Yojana (PMUY)', te: 'ప్రధానమంత్రి ఉజ్వల యోజన', hi: 'प्रधानमंत्री उज्ज्वला योजना' },
    short: { en: 'Deposit-free LPG connection for women from poor households', te: 'పేద కుటుంబాల మహిళలకు డిపాజిట్ లేని LPG కనెక్షన్', hi: 'गरीब परिवारों की महिलाओं को बिना जमा LPG कनेक्शन' },
    benefits: ['Deposit-free LPG connection in the name of an adult woman (18+) from a poor household', 'First refill and stove given free with the connection', 'The household must not already have an LPG connection', 'Cleaner cooking — less smoke for mother and baby'],
    documents: ['KYC form', 'Aadhaar of the applicant', 'Ration card or state document showing family members (and their Aadhaar)', 'Bank passbook, or account number and IFSC', 'Address proof (only if different from Aadhaar)', 'Declaration that the household is poor (prescribed format)'],
    apply: ['Apply at any LPG distributor', 'Or apply online through the oil company portals linked on pmuy.gov.in'],
    link: 'https://www.pmuy.gov.in/ujjwala2.html',
    rule(a) {
      if (!yes(a, 'noLpg') && !unknown(a, 'noLpg')) return { status: 'no', reasons: ['Household already has LPG'] };
      if (yes(a, 'noLpg') && (yes(a, 'card') || a.income === 'low')) return { status: 'eligible', reasons: ['No LPG at home', 'Poor household (card / income)'] };
      return { status: 'maybe', reasons: ['For poor households without LPG'] };
    },
  },
  {
    id: 'standup', level: 'Central', icon: 'briefcase', tone: 'info',
    name: { en: 'Stand-Up India', te: 'స్టాండ్-అప్ ఇండియా', hi: 'स्टैंड-अप इंडिया' },
    short: { en: 'Bank loans from ₹10 lakh to ₹1 crore for women entrepreneurs', te: 'మహిళా వ్యాపారవేత్తలకు ₹10 లక్షల నుండి ₹1 కోటి వరకు రుణం', hi: 'महिला उद्यमियों के लिए ₹10 लाख से ₹1 करोड़ तक ऋण' },
    benefits: ['Loan of ₹10 lakh to ₹1 crore (term loan + working capital) for a new (greenfield) business in manufacturing, services, trading or agri-allied work', 'For women (and SC / ST) aged 18+ who are not in default; for a company, 51% must be held by a woman or SC / ST', 'Covers up to 85% of the project cost; repay over up to 7 years with up to 18 months moratorium', 'The official site shows no end date for the scheme — confirm it is still open with the bank'],
    documents: ['Business plan / project report', 'KYC and other papers the bank asks for'],
    apply: ['Apply through any scheduled commercial bank branch or the Stand-Up Mitra portal'],
    link: 'https://www.standupmitra.in/Home/SUISchemes',
    rule(a) {
      if (yes(a, 'business')) return { status: 'eligible', reasons: ['Woman aged 18+ starting a new business'] };
      return { status: unknown(a, 'business') ? 'maybe' : 'no', reasons: ['For women starting a new business'] };
    },
  },
  {
    id: 'pmjay', level: 'Central', icon: 'heart-pulse', tone: 'ok',
    name: { en: 'Ayushman Bharat PM-JAY', te: 'ఆయుష్మాన్ భారత్ PM-JAY', hi: 'आयुष्मान भारत PM-JAY' },
    short: { en: 'Hospital cover up to ₹5 lakh per family per year', te: 'కుటుంబానికి సంవత్సరానికి ₹5 లక్షల వరకు ఆసుపత్రి కవర్', hi: 'प्रति परिवार प्रति वर्ष ₹5 लाख तक अस्पताल कवर' },
    benefits: ['Health cover up to ₹5 lakh per family per year for secondary and tertiary care and hospitalisation', 'Cashless treatment at empanelled government and private hospitals', 'For enrolled socio-economically deprived families (official beneficiary list)', 'Since September 2024 everyone aged 70 or above is covered, whatever their income'],
    documents: ['ID the Ayushman card centre asks for'],
    apply: ['Check whether your family is on the list at beneficiary.nha.gov.in', 'Get your Ayushman card, then use it at any empanelled hospital'],
    link: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2185049&reg=3&lang=2',
    rule(a) {
      if (yes(a, 'card')) return { status: 'maybe', reasons: ['Ration / BPL card holders are often covered — check the beneficiary list'] };
      return { status: 'maybe', reasons: ['Based on official beneficiary lists'] };
    },
  },
  // ── Telangana (official state pages only) ──
  {
    id: 'ts-arogya', level: 'Telangana', icon: 'soup', tone: 'ok',
    name: { en: 'Arogya Lakshmi (Telangana)', te: 'ఆరోగ్య లక్ష్మి (తెలంగాణ)', hi: 'आरोग्य लक्ष्मी (तेलंगाना)' },
    short: { en: 'One full meal a day at the Anganwadi for pregnant and breastfeeding women', te: 'గర్భిణులు, పాలిచ్చే తల్లులకు అంగన్వాడీలో రోజుకు ఒక పూర్తి భోజనం', hi: 'गर्भवती और स्तनपान कराने वाली महिलाओं को आंगनवाड़ी में रोज़ एक पूरा भोजन' },
    benefits: ['One full meal at the Anganwadi centre: rice, dal with leafy vegetables or sambar, and vegetables (at least 25 days a month)', 'A boiled egg and 200 ml milk, 30 days a month', 'An iron and folic acid (IFA) tablet with the meal', 'Children 7 months–3 years get 16 eggs a month; children 3–6 years get 30 eggs a month'],
    documents: ['Papers the Anganwadi worker asks for at registration'],
    apply: ['Register your pregnancy at the nearest Anganwadi centre in Telangana', 'Eat the meal at the centre each day'],
    link: 'https://wdcw.tg.nic.in/Arogya_Lakshmi',
    rule(a) {
      if (a.state && a.state !== 'TS') return { status: 'no', reasons: ['Only in Telangana'] };
      const mother = yes(a, 'pregnant') || yes(a, 'infant');
      if (!mother && !unknown(a, 'pregnant')) return { status: 'no', reasons: ['For pregnant and breastfeeding women'] };
      if (a.state === 'TS' && mother) return { status: 'eligible', reasons: ['Pregnant or breastfeeding in Telangana'] };
      return { status: 'maybe', reasons: ['For pregnant and breastfeeding women in Telangana'] };
    },
  },
  {
    id: 'ts-kalyana', level: 'Telangana', icon: 'gift', tone: 'warn',
    name: { en: 'Kalyana Lakshmi / Shaadi Mubarak (Telangana)', te: 'కళ్యాణ లక్ష్మి / షాదీ ముబారక్ (తెలంగాణ)', hi: 'कल्याण लक्ष्मी / शादी मुबारक (तेलंगाना)' },
    short: { en: 'One-time ₹1,00,116 at the marriage of a girl from an SC, ST, BC, EBC or minority family', te: 'SC, ST, BC, EBC లేదా మైనారిటీ కుటుంబ ఆడపిల్ల పెళ్లికి ఒకేసారి ₹1,00,116', hi: 'SC, ST, BC, EBC या अल्पसंख्यक परिवार की बेटी की शादी पर एक बार ₹1,00,116' },
    benefits: ['One-time ₹1,00,116 at the time of marriage', 'Kalyana Lakshmi: SC, ST, BC and EBC girls. Shaadi Mubarak: girls from minority communities', 'Family income limit: ₹2,00,000 for SC, ST and minority families; BC / EBC ₹2,00,000 in urban and ₹1,50,000 in rural areas', 'The bride must be at least 18 — child marriage is a crime'],
    documents: ["Bride's mother's bank account details (required under the new G.O.)", 'Income and caste / community proof asked for on the portal'],
    apply: ['Register online on the Telangana ePASS portal (Kalyana Lakshmi / Shaadi Mubarak)', 'Print the application and track its status on the same portal'],
    link: 'https://telanganaepass.cgg.gov.in/KalyanaLakshmiLinks.do',
    rule(a) {
      if (a.state && a.state !== 'TS') return { status: 'no', reasons: ['Only in Telangana'] };
      if (a.income === 'mid' || a.income === 'high') return { status: 'no', reasons: ['Family income must be ₹2 lakh a year or less'] };
      return { status: 'maybe', reasons: ['When a daughter aged 18+ marries', 'SC / ST / BC / EBC / minority family with income within the limit'] };
    },
  },
  // ── Andhra Pradesh (official state pages only) ──
  {
    id: 'ap-dv-cell', level: 'Andhra Pradesh', icon: 'shield-alert', tone: 'accent',
    name: { en: 'Domestic Violence Cells & Protection Officers (Andhra Pradesh)', te: 'గృహ హింస సెల్స్ & ప్రొటెక్షన్ ఆఫీసర్లు (ఆంధ్రప్రదేశ్)', hi: 'घरेलू हिंसा सेल और संरक्षण अधिकारी (आंध्र प्रदेश)' },
    short: { en: 'Free counselling, legal aid and help filing a Domestic Incident Report', te: 'ఉచిత కౌన్సెలింగ్, న్యాయ సహాయం, గృహ హింస నివేదిక (DIR) దాఖలుకు సహాయం', hi: 'मुफ़्त परामर्श, कानूनी मदद और घरेलू घटना रिपोर्ट (DIR) दर्ज करने में मदद' },
    benefits: ['For women facing violence from a husband, partner or family members they live with — including sisters, widows, mothers and single women', 'Family counselling, legal aid and filing a Domestic Incident Report (DIR)', 'Help drafting legal papers; the cell gets court summons sent to both sides', 'Through the court: protection, residence, money, custody and compensation orders (PWDVA s.18–22)', 'A cell in every district, with a legal counsellor and a social counsellor'],
    documents: ['Any record of the violence you already have (photos, medical papers, messages)'],
    apply: ['Contact the Domestic Violence Cell or Protection Officer at your district Women Development & Child Welfare office', 'Or call 181 to be connected'],
    link: 'https://wdcw.ap.gov.in/Schemes/Shakthi',
    rule(a) {
      if (a.state && a.state !== 'AP') return { status: 'no', reasons: ['Only in Andhra Pradesh'] };
      if (yes(a, 'violence')) return { status: a.state === 'AP' ? 'eligible' : 'maybe', reasons: ['Facing violence at home'] };
      return { status: 'maybe', reasons: ['For women facing domestic violence in Andhra Pradesh'] };
    },
  },
  {
    id: 'ap-relief', level: 'Andhra Pradesh', icon: 'wallet', tone: 'info',
    name: { en: 'Relief & Rehabilitation Fund for victims (Andhra Pradesh)', te: 'బాధితులకు సహాయ & పునరావాస నిధి (ఆంధ్రప్రదేశ్)', hi: 'पीड़ितों के लिए राहत और पुनर्वास कोष (आंध्र प्रदेश)' },
    short: { en: 'Compensation for women and girls who survive serious crimes', te: 'తీవ్రమైన నేరాల బాధిత మహిళలు, బాలికలకు పరిహారం', hi: 'गंभीर अपराधों से बची महिलाओं और लड़कियों को मुआवज़ा' },
    benefits: ['For women and girl children who survive rape or gang rape, sexual assault of a minor, kidnapping or abduction, trafficking or an acid attack, and in cases of dowry death', 'Amounts listed by the department: acid attack ₹3,00,000; gang rape ₹1,00,000; rape ₹50,000; hacked or throat slit ₹50,000; trafficking ₹20,000; kidnap ₹20,000', 'Amounts come from G.O.s issued 2003–2015 — confirm the current amount with the district office'],
    documents: ['Copy of the FIR and any medical records you have'],
    apply: ['Contact the Women Development & Child Welfare office in your district', 'Or call 181 for help'],
    link: 'https://wdcw.ap.gov.in/Schemes/Shakthi',
    rule(a) {
      if (a.state && a.state !== 'AP') return { status: 'no', reasons: ['Only in Andhra Pradesh'] };
      if (yes(a, 'violence')) return { status: 'maybe', reasons: ['Depends on the crime — the department decides'] };
      return { status: unknown(a, 'violence') ? 'maybe' : 'no', reasons: ['For survivors of serious crimes in Andhra Pradesh'] };
    },
  },
];

// Where each scheme was checked (guide §11, §16). `verified: 'partial'` = some details still unconfirmed —
// listed in `unverified` and in docs/DATA_VERIFICATION.md.
const SCHEME_SOURCES = {
  pmmvy: { verified: true, sources: ['https://pmmvy.wcd.gov.in/Home/FrequentlyAskedQuestions', 'https://missionshakti.wcd.gov.in/', 'https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2112761&reg=48&lang=2'] },
  jsy: { verified: 'partial', sources: ['https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309'], unverified: ['Document list', 'How the cash is paid'] },
  jssk: { verified: true, sources: ['https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=842&lid=308', 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2269699&reg=3&lang=1', 'https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=1946710&reg=3&lang=2'] },
  pmsma: { verified: true, sources: ['https://pmsma.mohfw.gov.in/', 'https://pmsma.mohfw.gov.in/i-am/pregnant-woman/what-is-the-program-2/'] },
  ssy: { verified: 'partial', sources: ['https://www.nsiindia.gov.in/InternalPage.aspx?Id_Pk=89'], unverified: ['Document list'] },
  poshan: { verified: 'partial', sources: ['https://wdcw.ap.gov.in/Schemes/Saksham'], unverified: ['Registration documents'] },
  osc: { verified: true, sources: ['https://missionshakti.wcd.gov.in/', 'https://missionshakti.wcd.gov.in/about', 'https://wdcw.ap.gov.in/Schemes/Shakthi', 'https://missionshakti.wcd.gov.in/directory'] },
  nalsa: { verified: true, sources: ['https://nalsa.gov.in/legal-aid/', 'https://nalsa.gov.in/womens-assistance/'] },
  vatsalya: { verified: 'partial', sources: ['https://wdcw.ap.gov.in/Schemes/Vatsalya', 'https://missionvatsalya.wcd.gov.in/'], unverified: ['Document list'] },
  pmuy: { verified: true, sources: ['https://www.pmuy.gov.in/about.html', 'https://www.pmuy.gov.in/ujjwala2.html'] },
  standup: { verified: 'partial', sources: ['https://www.standupmitra.in/Home/SUISchemes'], unverified: ['Whether the scheme is still open (no end date shown)', 'Document list'] },
  pmjay: { verified: 'partial', sources: ['https://www.pib.gov.in/PressReleasePage.aspx?PRID=2185049&reg=3&lang=2', 'https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2053883&reg=48&lang=2'], unverified: ['Document list and card-enrolment steps (pmjay.gov.in could not be reached)'] },
  'ts-arogya': { verified: true, sources: ['https://wdcw.tg.nic.in/Arogya_Lakshmi'] },
  'ts-kalyana': { verified: 'partial', sources: ['https://telanganaepass.cgg.gov.in/KalyanaLakshmiLinks.do', 'https://telanganaepass.cgg.gov.in/SchemesPolicies.do'], unverified: ['Full document list'] },
  'ap-dv-cell': { verified: true, sources: ['https://wdcw.ap.gov.in/Schemes/Shakthi'] },
  'ap-relief': { verified: 'partial', sources: ['https://wdcw.ap.gov.in/Schemes/Shakthi'], unverified: ['Whether the G.O. amounts are still current'] },
};
for (const s of SCHEMES) Object.assign(s, { verified_on: '2026-11-24', unverified: [], ...SCHEME_SOURCES[s.id] });

export const schemeById = (id) => SCHEMES.find((s) => s.id === id);

export function evaluate(answers) {
  const order = { eligible: 0, maybe: 1, no: 2 };
  return SCHEMES.map((s) => ({ scheme: s, ...s.rule(answers) })).sort((a, b) => order[a.status] - order[b.status]);
}
