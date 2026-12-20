// Sakhi's knowledge library (the "R" in RAG), all on the phone. It joins:
//   • the legal library (data/legal-kb.js) + Telugu/Hindi plain-language lines written for this app,
//   • extra law, process, cyber, mental-health, child-safety and safety-planning entries (below),
//   • the schemes, helplines and MCP-card danger signs already in data/,
//   • the app's own help articles (so Sakhi can explain the app and open the right screen).
// Every chunk has a citation (act + section, scheme, helpline or "app help") and a source link where one
// exists. Plain-language lines are NOT legal or medical advice: law entries carry "needs legal review",
// health entries "needs clinical review", and Telugu/Hindi lines "needs language review" until a person
// checks them (docs/DATA_CARDS). Sakhi only ever says what is in this file.
import { KB } from '../data/legal-kb.js';
import { SCHEMES } from '../data/schemes.js';
import { EXTRA_SCHEMES } from '../data/schemes-extra.ts';
import { HELPLINES } from '../data/helplines.js';
import { DANGER_SIGNS, DANGER_SIGNS_SOURCE } from '../data/health.js';
import type { Concept } from './lexicon.ts';
import { APP_FEATURES } from './app-guide.ts';
import type { Lang } from './lang.ts';

export type L3 = Record<Lang, string>;
export type Topic = 'dv' | 'workplace' | 'public' | 'cyber' | 'legal_process' | 'child' | 'health' | 'mental' | 'scheme' | 'app' | 'helpline' | 'safety';
export type Kind = 'law' | 'process' | 'scheme' | 'helpline' | 'health' | 'app' | 'guide';

export interface KChunk {
  id: string;
  kind: Kind;
  topic: Topic;
  title: L3;
  /** one or two short sentences she can hear or read, per language */
  say: L3;
  /** longer English text for search */
  detail: string;
  cite: string;
  link?: string;
  verified?: boolean | string;
  /** date a person last checked this against its official source (YYYY-MM-DD); missing = never checked */
  verifiedOn?: string;
  keywords: string[];
  concepts: Concept[];
  /** helplines this chunk points to (must exist in data/helplines or the allowed list) */
  helplines: string[];
  /** feature id (sakhi/app-guide.ts) of the screen that shows or does this — open_screen resolves it via the app's own registry */
  screen?: string;
  review: 'legal' | 'clinical' | null;
}

const L = (en: string, te: string, hi: string): L3 => ({ en, te, hi });

/* ───────── Telugu / Hindi lines for the existing legal library (needs language + legal review) ───────── */
const LAW_I18N: Record<string, { title: [string, string]; say: [string, string]; topic: Topic; concepts: Concept[]; help: string[] }> = {
  'pwdva-3': { topic: 'dv', concepts: ['husband', 'inlaws', 'hit', 'harass', 'dowry', 'money'], help: ['181'], title: ['గృహహింస అంటే ఏమిటి', 'घरेलू हिंसा क्या है'],
    say: ['గృహహింస అంటే కొట్టడం మాత్రమే కాదు. శారీరక, లైంగిక, మాటల, మానసిక వేధింపులు, మీ డబ్బు లాక్కోవడం వంటి ఆర్థిక వేధింపులు, కట్నం వేధింపులు కూడా గృహహింసే.', 'घरेलू हिंसा सिर्फ़ मारपीट नहीं है। शारीरिक, यौन, ज़ुबानी, भावनात्मक और आर्थिक शोषण — जैसे आपके पैसे छीन लेना — और दहेज के लिए तंग करना भी घरेलू हिंसा है।'] },
  'pwdva-12': { topic: 'dv', concepts: ['court', 'husband', 'lawyer'], help: ['15100'], title: ['మేజిస్ట్రేట్‌కు దరఖాస్తు', 'मजिस्ट्रेट को आवेदन'],
    say: ['గృహహింస ఎదుర్కొంటున్న మహిళ (లేదా ఆమె తరఫున రక్షణ అధికారి) రక్షణ, నివాసం, డబ్బు, పిల్లల సంరక్షణ ఆదేశాల కోసం మేజిస్ట్రేట్‌కు దరఖాస్తు చేయవచ్చు. ఉచిత న్యాయ సహాయం: 15100.', 'घरेलू हिंसा झेल रही महिला (या उसकी ओर से संरक्षण अधिकारी) सुरक्षा, निवास, पैसे और बच्चों की कस्टडी के आदेश के लिए मजिस्ट्रेट को आवेदन दे सकती है। मुफ़्त कानूनी मदद: 15100।'] },
  'pwdva-17': { topic: 'dv', concepts: ['house', 'husband', 'inlaws', 'leave_home'], help: ['181'], title: ['ఇంట్లో ఉండే హక్కు', 'घर में रहने का अधिकार'],
    say: ['పంచుకున్న ఇంట్లో నివసించే హక్కు ప్రతి మహిళకు ఉంది, ఇల్లు ఆమె పేరు మీద లేకపోయినా. చట్టప్రకారం తప్ప ఆమెను బయటకు గెంటలేరు.', 'हर महिला को साझा घर में रहने का अधिकार है, चाहे घर उसके नाम न हो। क़ानूनी प्रक्रिया के बिना उसे घर से नहीं निकाला जा सकता।'] },
  'pwdva-18': { topic: 'dv', concepts: ['husband', 'stalk', 'kill'], help: ['181'], title: ['రక్షణ ఆదేశాలు', 'सुरक्षा आदेश'],
    say: ['హింస ఆపమని, మీకు దూరంగా ఉండమని, మిమ్మల్ని సంప్రదించవద్దని మేజిస్ట్రేట్ అతనికి ఆదేశించవచ్చు. ఆ ఆదేశం ఉల్లంఘించడం నేరం.', 'मजिस्ट्रेट उसे हिंसा रोकने, आपसे दूर रहने और आपसे संपर्क न करने का आदेश दे सकते हैं। इस आदेश को तोड़ना अपराध है।'] },
  'pwdva-20': { topic: 'dv', concepts: ['money', 'husband', 'child'], help: ['15100'], title: ['ఖర్చులు, జీవనభృతి', 'ख़र्च और गुज़ारा'],
    say: ['వైద్య ఖర్చులు, కోల్పోయిన సంపాదన, పాడైన వస్తువులు, మీకు మరియు పిల్లలకు జీవనభృతి చెల్లించమని మేజిస్ట్రేట్ ఆదేశించవచ్చు. బిల్లులు వాల్ట్‌లో దాచుకోండి.', 'मजिस्ट्रेट इलाज का ख़र्च, गई कमाई, टूटा सामान और आपके व बच्चों के गुज़ारे का पैसा दिलाने का आदेश दे सकते हैं। बिल वॉल्ट में संभालकर रखें।'] },
  'pwdva-9': { topic: 'dv', concepts: ['husband', 'complaint', 'shelter'], help: ['181'], title: ['రక్షణ అధికారి', 'संरक्षण अधिकारी'],
    say: ['ప్రతి జిల్లాలో రక్షణ అధికారులు ఉంటారు. వారు గృహహింస నివేదిక రాయడంలో, ఆశ్రయం, వైద్యం, న్యాయ సహాయం పొందడంలో సహాయం చేస్తారు. 181కి కాల్ చేయండి.', 'हर ज़िले में संरक्षण अधिकारी होते हैं। वे घरेलू हिंसा की रिपोर्ट लिखने, आश्रय, इलाज और कानूनी मदद दिलाने में साथ देते हैं। 181 पर कॉल करें।'] },
  'posh-4': { topic: 'workplace', concepts: ['workplace', 'harass', 'complaint'], help: ['181'], title: ['పని చోట అంతర్గత కమిటీ', 'काम की जगह आंतरिक समिति'],
    say: ['10 లేదా అంతకంటే ఎక్కువ ఉద్యోగులున్న ప్రతి సంస్థ లైంగిక వేధింపుల ఫిర్యాదుల కోసం అంతర్గత కమిటీ ఏర్పాటు చేయాలి.', '10 या ज़्यादा कर्मचारियों वाली हर संस्था को यौन उत्पीड़न की शिकायतों के लिए आंतरिक समिति बनानी होती है।'] },
  'posh-6': { topic: 'workplace', concepts: ['workplace', 'complaint'], help: ['181'], title: ['స్థానిక కమిటీ', 'स्थानीय समिति'],
    say: ['10 కంటే తక్కువ మంది ఉన్న చోట్లు, ఇంటి పనివారు, లేదా యజమానిపైనే ఫిర్యాదు అయితే — జిల్లా స్థానిక కమిటీకి ఫిర్యాదు చేయవచ్చు.', '10 से कम कर्मचारियों वाली जगह, घरेलू कामगार, या शिकायत मालिक के ख़िलाफ़ हो — तो ज़िले की स्थानीय समिति में शिकायत करें।'] },
  'posh-9': { topic: 'workplace', concepts: ['workplace', 'complaint'], help: [], title: ['ఫిర్యాదుకు గడువు', 'शिकायत की समय-सीमा'],
    say: ['ఘటన జరిగిన (లేదా చివరి ఘటన) మూడు నెలల్లో రాతపూర్వక ఫిర్యాదు ఇవ్వాలి. సరైన కారణం ఉంటే కమిటీ మరో మూడు నెలలు పొడిగించవచ్చు.', 'घटना (या आख़िरी घटना) के तीन महीने के अंदर लिखित शिकायत दें। ठोस कारण हो तो समिति तीन महीने और बढ़ा सकती है।'] },
  'posh-2n': { topic: 'workplace', concepts: ['workplace', 'touch', 'harass', 'sexual'], help: ['181'], title: ['పని చోట లైంగిక వేధింపు అంటే', 'काम की जगह यौन उत्पीड़न क्या है'],
    say: ['ఇష్టం లేని శారీరక స్పర్శ, లైంగిక కోరికలు, అసభ్య వ్యాఖ్యలు, అశ్లీల చిత్రాలు చూపించడం — ఇవన్నీ పని చోట లైంగిక వేధింపులే.', 'बिना मर्ज़ी छूना, यौन माँग, अश्लील बातें, अश्लील तस्वीरें दिखाना — ये सब काम की जगह पर यौन उत्पीड़न है।'] },
  'pocso-19': { topic: 'child', concepts: ['child', 'sexual', 'touch', 'police'], help: ['1098', '112'], title: ['పిల్లలపై వేధింపును తెలియజేయడం', 'बच्चे के शोषण की सूचना'],
    say: ['ఒక పిల్లపై లైంగిక వేధింపు జరిగిందని తెలిసినా, అనుమానం ఉన్నా పోలీసులకు చెప్పాలి. 1098 (చైల్డ్‌లైన్) లేదా 112కి కాల్ చేయండి. పిల్ల వివరాలు రహస్యంగా ఉంచుతారు.', 'किसी बच्चे के साथ यौन शोषण की जानकारी या शक हो तो पुलिस को बताना ज़रूरी है। 1098 (चाइल्डलाइन) या 112 पर कॉल करें। बच्चे की पहचान गुप्त रखी जाती है।'] },
  'bns-74': { topic: 'public', concepts: ['touch', 'sexual', 'police', 'bus'], help: ['112'], title: ['బలవంతంగా తాకడం', 'ज़बरदस्ती छूना'],
    say: ['బలవంతంగా తాకడం, బట్టలు లాగడం వంటివి మహిళ గౌరవానికి భంగం కలిగించే నేరం. ఏ పోలీస్ స్టేషన్‌లోనైనా FIR (జీరో FIR) ఇవ్వవచ్చు లేదా 112కి కాల్ చేయండి.', 'ज़बरदस्ती छूना या कपड़े खींचना महिला की मर्यादा भंग करने का अपराध है। किसी भी थाने में FIR (ज़ीरो FIR) दर्ज कराएँ या 112 पर कॉल करें।'] },
  'bns-75': { topic: 'public', concepts: ['harass', 'touch', 'sexual', 'bus'], help: ['181'], title: ['లైంగిక వేధింపు', 'यौन उत्पीड़न'],
    say: ['ఇష్టం లేని స్పర్శ, లైంగిక కోరికలు, అసభ్య మాటలు, బలవంతంగా అశ్లీలం చూపించడం నేరం. సమయం, స్థలం, సాక్షులు రాసుకుని పోలీసులకు లేదా 181కి తెలియజేయండి.', 'बिना मर्ज़ी छूना, यौन माँग, अश्लील बातें या ज़बरदस्ती अश्लील चीज़ें दिखाना अपराध है। समय, जगह और गवाह लिखकर पुलिस या 181 को बताएँ।'] },
  'bns-77': { topic: 'cyber', concepts: ['photo', 'leak', 'online'], help: ['1930'], title: ['రహస్యంగా చూడటం, ఫోటోలు తీయడం', 'छुपकर देखना, फ़ोटो लेना'],
    say: ['ప్రైవేట్ సమయంలో మహిళను రహస్యంగా చూడటం, ఫోటోలు తీయడం, వాటిని పంచడం నేరం. సాక్ష్యం వాల్ట్‌లో దాచి 1930కి లేదా cybercrime.gov.inలో ఫిర్యాదు చేయండి.', 'निजी पल में महिला को छुपकर देखना, फ़ोटो लेना या उन्हें फैलाना अपराध है। सबूत वॉल्ट में रखें और 1930 या cybercrime.gov.in पर शिकायत करें।'] },
  'bns-78': { topic: 'public', concepts: ['stalk', 'follow', 'online'], help: ['181'], title: ['వెంటపడటం (స్టాకింగ్)', 'पीछा करना (स्टॉकिंग)'],
    say: ['వద్దని చెప్పినా వెంటపడటం, పదే పదే సంప్రదించడం, ఆన్‌లైన్‌లో గమనించడం స్టాకింగ్ నేరం. స్క్రీన్‌షాట్లు, కాల్ లాగ్‌లు దాచుకుని పోలీసులకు లేదా 181కి చెప్పండి.', 'मना करने के बाद भी पीछा करना, बार-बार संपर्क करना या ऑनलाइन नज़र रखना स्टॉकिंग का अपराध है। स्क्रीनशॉट और कॉल लॉग रखें, पुलिस या 181 को बताएँ।'] },
  'bns-79': { topic: 'public', concepts: ['harass', 'bus'], help: ['112'], title: ['మహిళను అవమానించడం', 'महिला का अपमान'],
    say: ['మహిళను అవమానించే మాటలు, శబ్దాలు, సైగలు శిక్షార్హం. సాక్షులు, రికార్డింగ్‌లు సహాయపడతాయి.', 'महिला का अपमान करने वाले शब्द, आवाज़ें या इशारे दंडनीय हैं। गवाह और रिकॉर्डिंग मदद करते हैं।'] },
  'bns-85': { topic: 'dv', concepts: ['husband', 'inlaws', 'hit', 'dowry', 'harass', 'police'], help: ['181'], title: ['భర్త, బంధువుల క్రూరత్వం', 'पति और रिश्तेदारों की क्रूरता'],
    say: ['భర్త లేదా అతని బంధువులు క్రూరంగా ప్రవర్తించడం, కట్నం కోసం వేధించడం నేరం (పాత IPC 498A). FIR ఇవ్వవచ్చు; వన్ స్టాప్ సెంటర్ (181) వైద్య, న్యాయ, ఆశ్రయ సహాయం ఇస్తుంది.', 'पति या उसके रिश्तेदारों की क्रूरता या दहेज के लिए तंग करना अपराध है (पुराना IPC 498A)। FIR दर्ज करा सकती हैं; वन स्टॉप सेंटर (181) इलाज, कानूनी मदद और आश्रय देता है।'] },
  'bns-80': { topic: 'dv', concepts: ['dowry', 'kill'], help: ['112'], title: ['వరకట్న మరణం', 'दहेज हत्या'],
    say: ['పెళ్ళైన ఏడేళ్లలో కట్నం వేధింపుల తర్వాత మహిళ అసహజంగా మరణిస్తే అది వరకట్న మరణంగా పరిగణిస్తారు. వెంటనే 112కి తెలియజేయండి.', 'शादी के सात साल के अंदर दहेज के लिए तंग की गई महिला की अस्वाभाविक मौत दहेज हत्या मानी जाती है। तुरंत 112 पर सूचना दें।'] },
  'bnss-173': { topic: 'legal_process', concepts: ['fir', 'police', 'complaint'], help: ['112', '15100'], title: ['ఏ స్టేషన్‌లోనైనా FIR (జీరో FIR)', 'किसी भी थाने में FIR (ज़ीरो FIR)'],
    say: ['నేరం ఎక్కడ జరిగినా ఏ పోలీస్ స్టేషన్‌లోనైనా ఫిర్యాదు ఇవ్వవచ్చు (జీరో FIR). ఆన్‌లైన్ e-FIR కూడా ఇవ్వవచ్చు, మూడు రోజుల్లో సంతకం చేయాలి.', 'अपराध कहीं भी हुआ हो, किसी भी थाने में शिकायत दे सकती हैं (ज़ीरो FIR)। ऑनलाइन e-FIR भी कर सकती हैं, जिस पर तीन दिन में हस्ताक्षर करने होते हैं।'] },
  'bsa-63': { topic: 'legal_process', concepts: ['vault', 'court', 'photo'], help: [], title: ['స్క్రీన్‌షాట్లు సాక్ష్యంగా', 'स्क्रीनशॉट सबूत के रूप में'],
    say: ['రికార్డింగ్‌లు, స్క్రీన్‌షాట్లు, మెసేజ్‌లు నిర్ణీత సర్టిఫికెట్‌తో కోర్టులో సాక్ష్యంగా ఉపయోగపడతాయి. వాల్ట్ ప్రతి దానికి హ్యాష్ దాస్తుంది.', 'रिकॉर्डिंग, स्क्रीनशॉट और मैसेज तय प्रमाणपत्र के साथ अदालत में सबूत बन सकते हैं। वॉल्ट हर चीज़ का हैश संभालकर रखता है।'] },
  'dpa-3': { topic: 'dv', concepts: ['dowry', 'police'], help: ['181'], title: ['కట్నం చట్టవిరుద్ధం', 'दहेज ग़ैरक़ानूनी है'],
    say: ['కట్నం ఇవ్వడం, తీసుకోవడం, అడగడం — అన్నీ నేరాలే. కేవలం అడగడం కూడా శిక్షార్హం. పోలీసులకు లేదా 181కి తెలియజేయండి.', 'दहेज देना, लेना या माँगना — सब अपराध है। सिर्फ़ माँगना भी दंडनीय है। पुलिस या 181 को बताएँ।'] },
  pcma: { topic: 'child', concepts: ['child_marriage', 'child'], help: ['1098', '112'], title: ['బాల్య వివాహం', 'बाल विवाह'],
    say: ['18 ఏళ్ల లోపు అమ్మాయి, 21 ఏళ్ల లోపు అబ్బాయి పెళ్ళి బాల్య వివాహం. కోర్టు దాన్ని ఆపగలదు. వెంటనే 1098 లేదా 112కి కాల్ చేయండి.', '18 साल से कम लड़की या 21 साल से कम लड़के की शादी बाल विवाह है। अदालत इसे रोक सकती है। तुरंत 1098 या 112 पर कॉल करें।'] },
  'it-66e': { topic: 'cyber', concepts: ['photo', 'leak', 'online', 'deepfake'], help: ['1930'], title: ['అనుమతి లేకుండా ప్రైవేట్ ఫోటోలు', 'बिना इजाज़त निजी तस्वीरें'],
    say: ['ఒకరి ప్రైవేట్ ఫోటోలు అనుమతి లేకుండా తీయడం, పంచడం నేరం. 1930కి లేదా cybercrime.gov.inలో ఫిర్యాదు చేయండి; StopNCII.org మళ్ళీ అప్‌లోడ్ కాకుండా ఆపడంలో సహాయపడుతుంది.', 'किसी की निजी तस्वीरें बिना इजाज़त लेना या फैलाना अपराध है। 1930 या cybercrime.gov.in पर शिकायत करें; StopNCII.org दोबारा अपलोड रोकने में मदद करता है।'] },
  'it-67': { topic: 'cyber', concepts: ['photo', 'online', 'deepfake', 'leak'], help: ['1930'], title: ['ఆన్‌లైన్‌లో అశ్లీల కంటెంట్', 'ऑनलाइन अश्लील सामग्री'],
    say: ['అశ్లీల లేదా లైంగిక కంటెంట్‌ను ఆన్‌లైన్‌లో పంపడం, పెట్టడం నేరం. ప్లాట్‌ఫామ్‌ను తొలగించమని అడిగి cybercrime.gov.inలో ఫిర్యాదు చేయండి.', 'अश्लील या यौन सामग्री ऑनलाइन भेजना या डालना अपराध है। प्लेटफ़ॉर्म से हटवाएँ और cybercrime.gov.in पर शिकायत करें।'] },
  'it-66d': { topic: 'cyber', concepts: ['online', 'scam', 'hack', 'cyber'], help: ['1930'], title: ['నకిలీ ప్రొఫైల్, ఆన్‌లైన్ మోసం', 'नकली प्रोफ़ाइल, ऑनलाइन धोखा'],
    say: ['వేరొకరి గుర్తింపుతో నకిలీ ప్రొఫైల్ పెట్టడం, మోసం చేయడం శిక్షార్హం. డబ్బు పోతే వెంటనే 1930కి కాల్ చేయండి — త్వరగా చేస్తే డబ్బు ఆపవచ్చు.', 'किसी और की पहचान से नकली प्रोफ़ाइल बनाना या धोखा देना दंडनीय है। पैसे गए हों तो तुरंत 1930 पर कॉल करें — जल्दी करने से पैसा रुक सकता है।'] },
  'lsa-12': { topic: 'legal_process', concepts: ['lawyer', 'court', 'rights'], help: ['15100'], title: ['మహిళలకు ఉచిత న్యాయ సహాయం', 'महिलाओं के लिए मुफ़्त कानूनी सहायता'],
    say: ['ప్రతి మహిళకు, ప్రతి పిల్లకు ఆదాయంతో సంబంధం లేకుండా ఉచిత న్యాయ సహాయం — లాయర్, సలహా — లభిస్తుంది. 15100కి కాల్ చేయండి.', 'हर महिला और हर बच्चे को आय की परवाह किए बिना मुफ़्त कानूनी सहायता — वकील और सलाह — मिलती है। 15100 पर कॉल करें।'] },
  osc: { topic: 'dv', concepts: ['shelter', 'husband', 'help', 'sexual'], help: ['181'], title: ['వన్ స్టాప్ సెంటర్ (సఖి)', 'वन स्टॉप सेंटर (सखी)'],
    say: ['వన్ స్టాప్ సెంటర్‌లో వైద్యం, పోలీస్ సహాయం, న్యాయ సహాయం, కౌన్సెలింగ్, తాత్కాలిక ఆశ్రయం ఒకే చోట లభిస్తాయి. 181కి కాల్ చేయండి.', 'वन स्टॉप सेंटर में इलाज, पुलिस मदद, कानूनी सहायता, परामर्श और कुछ दिन का आश्रय एक ही जगह मिलता है। 181 पर कॉल करें।'] },
};

interface Extra { id: string; kind: Kind; topic: Topic; cite: string; link?: string; verified?: boolean | string; verifiedOn?: string; title: L3; say: L3; kw: string; cs: Concept[]; help: string[]; screen?: string; review?: 'legal' | 'clinical' }
const INDIA_CODE = 'https://indiacode.nic.in/';
const CYBER = 'https://cybercrime.gov.in/';

/* ───────── extra library entries written for v4 (needs legal / clinical / language review) ───────── */
const EXTRA: Extra[] = [
  { id: 'law:pwdva-19', kind: 'law', topic: 'dv', cite: 'PWDVA 2005 s.19', link: INDIA_CODE, review: 'legal', kw: 'residence order thrown out house home evict rent shared household', cs: ['house', 'leave_home', 'husband'], help: ['181'],
    title: L('Residence orders', 'నివాస ఆదేశాలు', 'निवास आदेश'),
    say: L('The Magistrate can stop him from throwing you out of the shared home, order him to stay away from it, or order him to arrange another home or pay the rent.', 'పంచుకున్న ఇంటి నుండి మిమ్మల్ని గెంటకుండా ఆపమని, అతను దూరంగా ఉండమని, లేదా వేరే ఇల్లు ఏర్పాటు చేయమని లేదా అద్దె చెల్లించమని మేజిస్ట్రేట్ ఆదేశించవచ్చు.', 'मजिस्ट्रेट उसे आपको साझा घर से निकालने से रोक सकते हैं, उसे घर से दूर रहने या आपके लिए दूसरा घर या किराया देने का आदेश दे सकते हैं।') },
  { id: 'law:pwdva-21', kind: 'law', topic: 'dv', cite: 'PWDVA 2005 s.21', link: INDIA_CODE, review: 'legal', kw: 'custody children kids take my children', cs: ['custody', 'child', 'husband'], help: ['15100'],
    title: L('Custody of children', 'పిల్లల సంరక్షణ', 'बच्चों की कस्टडी'),
    say: L('The Magistrate can give you temporary custody of your children while the case goes on.', 'కేసు నడుస్తున్నప్పుడు పిల్లల తాత్కాలిక సంరక్షణ మీకు ఇవ్వమని మేజిస్ట్రేట్ ఆదేశించవచ్చు.', 'केस चलने के दौरान मजिस्ट्रेट बच्चों की अस्थायी कस्टडी आपको दे सकते हैं।') },
  { id: 'law:pwdva-22', kind: 'law', topic: 'dv', cite: 'PWDVA 2005 s.22', link: INDIA_CODE, review: 'legal', kw: 'compensation damages mental torture emotional distress injuries', cs: ['money', 'injury'], help: ['15100'],
    title: L('Compensation', 'నష్టపరిహారం', 'मुआवज़ा'),
    say: L('The Magistrate can order him to pay compensation for injuries, including mental torture and emotional distress.', 'శారీరక గాయాలకు, మానసిక వేదనకు నష్టపరిహారం చెల్లించమని మేజిస్ట్రేట్ ఆదేశించవచ్చు.', 'मजिस्ट्रेट चोटों और मानसिक प्रताड़ना के लिए मुआवज़ा देने का आदेश दे सकते हैं।') },
  { id: 'law:pwdva-23', kind: 'law', topic: 'dv', cite: 'PWDVA 2005 s.23', link: INDIA_CODE, review: 'legal', kw: 'urgent interim ex parte order quickly fast immediate protection', cs: ['court', 'now'], help: ['15100'],
    title: L('Urgent (interim) orders', 'అత్యవసర తాత్కాలిక ఆదేశాలు', 'अंतरिम (तुरंत) आदेश'),
    say: L('In urgent cases the Magistrate can pass interim orders, even before hearing him.', 'అత్యవసర పరిస్థితిలో అతని వాదన వినకముందే మేజిస్ట్రేట్ తాత్కాలిక ఆదేశాలు ఇవ్వవచ్చు.', 'ज़रूरी हालात में मजिस्ट्रेट उसकी सुनवाई से पहले ही अंतरिम आदेश दे सकते हैं।') },
  { id: 'law:posh-12', kind: 'law', topic: 'workplace', cite: 'POSH Act 2013 s.12', link: INDIA_CODE, review: 'legal', kw: 'interim relief transfer leave during inquiry', cs: ['workplace'], help: [],
    title: L('Relief during the inquiry', 'విచారణ సమయంలో ఉపశమనం', 'जाँच के दौरान राहत'),
    say: L("While the inquiry runs, the Internal Committee can recommend moving you or the harasser to another place, or giving you up to three months' leave.", 'విచారణ జరుగుతున్నప్పుడు మిమ్మల్ని లేదా వేధించేవారిని వేరే చోటుకు మార్చమని, లేదా మీకు మూడు నెలల వరకు సెలవు ఇవ్వమని కమిటీ సిఫార్సు చేయవచ్చు.', 'जाँच के दौरान समिति आपका या आरोपी का तबादला, या आपको तीन महीने तक की छुट्टी देने की सिफ़ारिश कर सकती है।') },
  { id: 'process:shebox', kind: 'process', topic: 'workplace', cite: 'SHe-Box portal (MWCD)', link: 'https://shebox.wcd.gov.in/', verified: 'needs check', kw: 'online complaint workplace she-box shebox portal', cs: ['workplace', 'complaint', 'online'], help: [],
    title: L('SHe-Box online complaint', 'SHe-Box ఆన్‌లైన్ ఫిర్యాదు', 'SHe-Box ऑनलाइन शिकायत'),
    say: L('You can also file a workplace sexual harassment complaint online on the SHe-Box portal of the Ministry of Women and Child Development.', 'మహిళా శిశు సంక్షేమ మంత్రిత్వ శాఖ SHe-Box పోర్టల్‌లో పని చోట వేధింపుల ఫిర్యాదు ఆన్‌లైన్‌లో ఇవ్వవచ్చు.', 'महिला एवं बाल विकास मंत्रालय के SHe-Box पोर्टल पर काम की जगह के उत्पीड़न की शिकायत ऑनलाइन कर सकती हैं।') },
  { id: 'process:fir-refused', kind: 'process', topic: 'legal_process', cite: 'BNSS 2023 s.173(4), s.175(3)', link: INDIA_CODE, review: 'legal', kw: 'police refused fir not registering complaint superintendent sp magistrate', cs: ['refused', 'police', 'fir'], help: ['15100'],
    title: L('If the police refuse your FIR', 'పోలీసులు FIR తీసుకోకపోతే', 'अगर पुलिस FIR न लिखे'),
    say: L('If the police refuse to register your FIR, send the complaint in writing by post to the Superintendent of Police. You can also complain to the Magistrate, and free legal aid on 15100 can help.', 'పోలీసులు FIR తీసుకోకపోతే, ఫిర్యాదును రాసి పోస్టులో SPకి పంపండి. మేజిస్ట్రేట్‌కు కూడా ఫిర్యాదు చేయవచ్చు, 15100 ఉచిత న్యాయ సహాయం తోడుంటుంది.', 'अगर पुलिस FIR दर्ज न करे, तो शिकायत लिखकर डाक से SP को भेजें। मजिस्ट्रेट से भी शिकायत कर सकती हैं, और 15100 मुफ़्त कानूनी मदद देगा।') },
  { id: 'process:how-fir', kind: 'process', topic: 'legal_process', cite: 'BNSS 2023 s.173(2)', link: INDIA_CODE, review: 'legal', kw: 'how to file fir steps copy of fir free station complaint', cs: ['fir', 'police', 'complaint'], help: ['112'],
    title: L('How to file an FIR', 'FIR ఎలా ఇవ్వాలి', 'FIR कैसे दर्ज कराएँ'),
    say: L('Go to any police station and tell what happened. Ask for a copy of the FIR, which is free, and read it before you sign. Take someone you trust with you if you can.', 'ఏ పోలీస్ స్టేషన్‌కైనా వెళ్ళి జరిగింది చెప్పండి. FIR కాపీ ఉచితం, అది అడగండి, సంతకం ముందు చదవండి. వీలైతే నమ్మకమైన వ్యక్తిని తీసుకెళ్ళండి.', 'किसी भी थाने जाकर जो हुआ बताएँ। FIR की कॉपी मुफ़्त है, उसे माँगें और हस्ताक्षर से पहले पढ़ें। हो सके तो किसी भरोसेमंद को साथ ले जाएँ।') },
  { id: 'process:cyber-report', kind: 'process', topic: 'cyber', cite: 'National Cyber Crime Reporting Portal', link: CYBER, verified: true, kw: 'report online abuse cybercrime portal screenshot block report account fake profile instagram', cs: ['online', 'cyber', 'complaint', 'harass'], help: ['1930'],
    title: L('Reporting online abuse', 'ఆన్‌లైన్ వేధింపుల ఫిర్యాదు', 'ऑनलाइन उत्पीड़न की शिकायत'),
    say: L('Take screenshots first, with the profile link and the time. Then report at cybercrime.gov.in or call 1930, and block and report the account in the app.', 'ముందు ప్రొఫైల్ లింక్, సమయంతో స్క్రీన్‌షాట్లు తీయండి. తర్వాత cybercrime.gov.inలో ఫిర్యాదు చేయండి లేదా 1930కి కాల్ చేయండి, ఆ అకౌంట్‌ను బ్లాక్ చేసి రిపోర్ట్ చేయండి.', 'पहले प्रोफ़ाइल लिंक और समय के साथ स्क्रीनशॉट लें। फिर cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें, और उस अकाउंट को ब्लॉक करके रिपोर्ट करें।') },
  { id: 'guide:sextortion', kind: 'guide', topic: 'cyber', cite: 'StopNCII.org · cybercrime.gov.in', link: 'https://stopncii.org/', verified: 'needs check', kw: 'threatens to post my photos video blackmail sextortion pay money nude', cs: ['photo', 'leak', 'money', 'deepfake'], help: ['1930'],
    title: L('Someone threatens to post your photos', 'ఫోటోలు పెడతానని బెదిరిస్తే', 'कोई तस्वीरें डालने की धमकी दे'),
    say: L('Do not pay and do not send anything more: paying brings more demands. Save the chats and the profile link, report at cybercrime.gov.in or 1930, and StopNCII.org can stop intimate images being uploaded on many platforms.', 'డబ్బు ఇవ్వకండి, ఇంకేమీ పంపకండి: ఇస్తే ఇంకా అడుగుతారు. చాట్లు, ప్రొఫైల్ లింక్ దాచుకుని cybercrime.gov.in లేదా 1930కి ఫిర్యాదు చేయండి. StopNCII.org ప్రైవేట్ ఫోటోలు అప్‌లోడ్ కాకుండా ఆపడంలో సహాయపడుతుంది.', 'पैसे न दें और कुछ और न भेजें: देने से माँगें बढ़ती हैं। चैट और प्रोफ़ाइल लिंक संभालें, cybercrime.gov.in या 1930 पर शिकायत करें। StopNCII.org निजी तस्वीरों को कई प्लेटफ़ॉर्म पर अपलोड होने से रोकता है।') },
  { id: 'guide:hacked', kind: 'guide', topic: 'cyber', cite: 'cybercrime.gov.in', link: CYBER, kw: 'account hacked password two step verification logged in someone else', cs: ['hack', 'online'], help: ['1930'],
    title: L('If your account is hacked', 'అకౌంట్ హ్యాక్ అయితే', 'अकाउंट हैक हो जाए तो'),
    say: L('From a safe phone, change the password, turn on two-step verification and log out other devices. Tell your contacts not to trust messages from that account. If money was taken, call 1930.', 'సురక్షితమైన ఫోన్ నుండి పాస్‌వర్డ్ మార్చండి, టూ-స్టెప్ వెరిఫికేషన్ ఆన్ చేయండి, ఇతర పరికరాల నుండి లాగ్ అవుట్ చేయండి. ఆ అకౌంట్ నుండి వచ్చే మెసేజ్‌లు నమ్మవద్దని మీ వాళ్ళకు చెప్పండి. డబ్బు పోతే 1930కి కాల్ చేయండి.', 'किसी सुरक्षित फ़ोन से पासवर्ड बदलें, टू-स्टेप वेरिफ़िकेशन चालू करें और बाक़ी डिवाइस से लॉग आउट करें। अपने लोगों को बताएँ कि उस अकाउंट के मैसेज पर भरोसा न करें। पैसे गए हों तो 1930 पर कॉल करें।') },
  { id: 'helpline:telemanas', kind: 'helpline', topic: 'mental', cite: 'Tele-MANAS 14416', link: 'https://telemanas.mohfw.gov.in/home', verified: true, verifiedOn: '2026-11-24', kw: 'counselling mental health stress depression talk to someone', cs: ['sad', 'panic', 'selfharm'], help: ['14416'],
    title: L('Tele-MANAS counselling', 'టెలి-మనస్ కౌన్సెలింగ్', 'टेली-मानस परामर्श'),
    say: L('Tele-MANAS on 14416 gives free, confidential counselling 24×7 in many Indian languages.', 'టెలి-మనస్ 14416 — 24×7 ఉచిత, రహస్య కౌన్సెలింగ్, తెలుగుతో సహా చాలా భాషల్లో.', 'टेली-मानस 14416 — 24×7 मुफ़्त और गोपनीय परामर्श, हिंदी समेत कई भाषाओं में।') },
  { id: 'guide:eating', kind: 'guide', topic: 'health', cite: 'Poshan Thali meal list in this app (nutritionist review pending)', review: 'clinical', kw: 'pregnancy food eat diet meals iron protein calcium breastfeeding what to eat', cs: ['food', 'pregnant'], help: [],
    title: L('What to eat in pregnancy and while breastfeeding', 'గర్భంలో, పాలిచ్చేటప్పుడు ఏం తినాలి', 'गर्भावस्था और स्तनपान में क्या खाएँ'),
    say: L('Simple local food works well: ragi java with jaggery, spinach or gongura dal with rice, egg curry with curd, sprouts, peanut laddu, banana and milk. They give iron, protein and calcium. Take the iron and calcium tablets your ANM gives you, and ask her before changing your diet if you have sugar or BP.', 'మన ఇంటి భోజనమే మంచిది: బెల్లంతో రాగి జావ, పాలకూర లేదా గోంగూర పప్పు అన్నం, గుడ్డు కూర, పెరుగు, మొలకలు, పల్లి ఉండలు, అరటిపండు, పాలు. వీటిలో ఐరన్, ప్రోటీన్, కాల్షియం ఉంటాయి. ANM ఇచ్చే ఐరన్, కాల్షియం మాత్రలు వేసుకోండి. షుగర్ లేదా BP ఉంటే ఆహారం మార్చే ముందు ఆమెను అడగండి.', 'घर का सादा खाना अच्छा है: गुड़ के साथ रागी, पालक या गोंगुरा दाल-चावल, अंडा करी, दही, अंकुरित मूंग, मूंगफली लड्डू, केला और दूध। इनमें आयरन, प्रोटीन और कैल्शियम होता है। एएनएम की दी हुई आयरन और कैल्शियम की गोलियाँ लीजिए। शुगर या बीपी हो तो खान-पान बदलने से पहले उनसे पूछिए।') },
  { id: 'guide:panic', kind: 'guide', topic: 'mental', cite: 'Tele-MANAS self-help (MoHFW)', link: 'https://telemanas.mohfw.gov.in/home', review: 'clinical', kw: 'panic attack breathing anxiety calm down heart racing', cs: ['panic', 'fear'], help: ['14416'],
    title: L('When panic comes', 'ఆందోళన వచ్చినప్పుడు', 'घबराहट हो तो'),
    say: L('Breathe in slowly for 4, hold for 4, breathe out for 6. Name five things you can see. Panic passes; if it keeps coming back, Tele-MANAS 14416 can help.', 'నెమ్మదిగా 4 లెక్కపెడుతూ శ్వాస తీసుకోండి, 4 ఆపండి, 6 లెక్కపెడుతూ వదలండి. మీకు కనిపించే ఐదు వస్తువుల పేర్లు చెప్పండి. ఇది తగ్గుతుంది; మళ్ళీ మళ్ళీ వస్తే టెలి-మనస్ 14416 సహాయం చేస్తుంది.', 'धीरे-धीरे 4 गिनते हुए साँस लें, 4 तक रोकें, 6 गिनते हुए छोड़ें। आसपास की पाँच चीज़ों के नाम लें। घबराहट गुज़र जाती है; बार-बार हो तो टेली-मानस 14416 मदद करता है।') },
  { id: 'guide:postpartum', kind: 'guide', topic: 'mental', cite: 'Tele-MANAS · MCP card', link: 'https://telemanas.mohfw.gov.in/home', review: 'clinical', kw: 'after delivery sad crying low mood postpartum baby blues new mother', cs: ['sad', 'baby', 'pregnant'], help: ['14416'],
    title: L('Feeling low after childbirth', 'ప్రసవం తర్వాత దిగులు', 'प्रसव के बाद उदासी'),
    say: L('Feeling low, crying or anxious after childbirth is common and it can be treated. Tell your ASHA worker or doctor, and you can call Tele-MANAS 14416.', 'ప్రసవం తర్వాత దిగులు, ఏడుపు, ఆందోళన సాధారణం, దీనికి చికిత్స ఉంది. మీ ASHA కార్యకర్తకు లేదా డాక్టర్‌కు చెప్పండి, టెలి-మనస్ 14416కి కాల్ చేయవచ్చు.', 'प्रसव के बाद उदासी, रोना या घबराहट आम है और इसका इलाज है। अपनी आशा दीदी या डॉक्टर को बताएँ, और टेली-मानस 14416 पर कॉल कर सकती हैं।') },
  { id: 'guide:missing-child', kind: 'guide', topic: 'child', cite: 'Childline 1098 · 112', link: 'https://missionshakti.wcd.gov.in/', kw: 'missing child lost child fair crowd', cs: ['child'], help: ['112', '1098'],
    title: L('If a child is missing', 'పిల్ల తప్పిపోతే', 'बच्चा खो जाए तो'),
    say: L('Call 112 at once and tell the nearest police or staff. Give a recent photo and what the child is wearing, and call 1098 too.', 'వెంటనే 112కి కాల్ చేసి దగ్గరి పోలీసులకు లేదా సిబ్బందికి చెప్పండి. పిల్ల తాజా ఫోటో, వేసుకున్న బట్టల వివరాలు ఇవ్వండి, 1098కి కూడా కాల్ చేయండి.', 'तुरंत 112 पर कॉल करें और पास की पुलिस या स्टाफ़ को बताएँ। बच्चे की ताज़ा फ़ोटो और कपड़ों की जानकारी दें, और 1098 पर भी कॉल करें।') },
  { id: 'guide:safety-plan', kind: 'guide', topic: 'safety', cite: 'Safety planning — One Stop Centre / 181', link: 'https://missionshakti.wcd.gov.in/', kw: 'safety plan go bag leave home documents code word escape plan', cs: ['leave_home', 'husband', 'shelter'], help: ['181', '112'],
    title: L('A safety plan', 'భద్రతా ప్రణాళిక', 'सुरक्षा योजना'),
    say: L('Keep a bag ready with ID, bank papers, some money, medicines and a charger. Agree a code word with someone you trust, know your nearest One Stop Centre, and save 181 and 112.', 'ఆధార్, బ్యాంక్ పత్రాలు, కొంచెం డబ్బు, మందులు, చార్జర్‌తో ఒక బ్యాగ్ సిద్ధంగా ఉంచండి. నమ్మకమైన వారితో ఒక కోడ్ పదం అనుకోండి, దగ్గరి వన్ స్టాప్ సెంటర్ తెలుసుకోండి, 181, 112 సేవ్ చేసుకోండి.', 'पहचान पत्र, बैंक के कागज़, कुछ पैसे, दवाइयाँ और चार्जर के साथ एक बैग तैयार रखें। किसी भरोसेमंद के साथ एक कोड शब्द तय करें, पास का वन स्टॉप सेंटर जानें, और 181 व 112 सेव करें।'), screen: 'vault' },
  { id: 'guide:shelter', kind: 'guide', topic: 'dv', cite: 'Mission Shakti One Stop Centre', link: 'https://missionshakti.wcd.gov.in/', verified: true, kw: 'shelter tonight place to stay nowhere to go safe place', cs: ['shelter', 'leave_home', 'night'], help: ['181'],
    title: L('A safe place tonight', 'ఈ రాత్రికి సురక్షితమైన చోటు', 'आज रात सुरक्षित जगह'),
    say: L('A One Stop Centre gives short-stay shelter with medical and legal help. Call 181 and they will connect you, any time of day or night.', 'వన్ స్టాప్ సెంటర్ తాత్కాలిక ఆశ్రయం, వైద్య, న్యాయ సహాయం ఇస్తుంది. 181కి కాల్ చేస్తే ఏ సమయంలోనైనా కలుపుతారు.', 'वन स्टॉप सेंटर कुछ दिन का आश्रय, इलाज और कानूनी मदद देता है। 181 पर कॉल करें, वे दिन-रात कभी भी जोड़ देंगे।') },
  { id: 'guide:street', kind: 'guide', topic: 'public', cite: 'BNS 2023 s.75, s.79 · 112', link: INDIA_CODE, kw: 'street harassment bus conductor eve teasing comments public place', cs: ['harass', 'bus', 'touch'], help: ['112'],
    title: L('Harassment on the street or a bus', 'రోడ్డుపై లేదా బస్సులో వేధింపు', 'सड़क या बस में उत्पीड़न'),
    say: L('Move towards other people, the driver or the conductor and call 112. Note the bus number, and take a photo of the person only if it is safe.', 'ఇతరుల దగ్గరకు, డ్రైవర్ లేదా కండక్టర్ దగ్గరకు వెళ్ళి 112కి కాల్ చేయండి. బస్సు నంబర్ గుర్తుంచుకోండి; సురక్షితమైతేనే ఆ వ్యక్తి ఫోటో తీయండి.', 'लोगों, ड्राइवर या कंडक्टर के पास जाएँ और 112 पर कॉल करें। बस नंबर नोट करें, और सुरक्षित हो तभी उस व्यक्ति की फ़ोटो लें।') },
  { id: 'guide:cab', kind: 'guide', topic: 'public', cite: '112 India', link: 'https://112.gov.in/', kw: 'cab taxi auto driver route changed night ride', cs: ['cab', 'night'], help: ['112'],
    title: L('Safety in a cab or auto', 'క్యాబ్ లేదా ఆటోలో భద్రత', 'कैब या ऑटो में सुरक्षा'),
    say: L('Share your live trip with a contact and sit behind the driver. If the route changes without a reason, ask to stop somewhere busy and call 112.', 'మీ ప్రయాణాన్ని ఒకరితో లైవ్‌గా పంచుకోండి, డ్రైవర్ వెనుక కూర్చోండి. కారణం లేకుండా దారి మారితే, రద్దీ ఉన్న చోట ఆపమని చెప్పి 112కి కాల్ చేయండి.', 'अपनी यात्रा किसी के साथ लाइव शेयर करें और ड्राइवर के पीछे बैठें। बिना वजह रास्ता बदले तो भीड़ वाली जगह रुकवाएँ और 112 पर कॉल करें।'), screen: 'walk' },
  { id: 'guide:hostel', kind: 'guide', topic: 'public', cite: 'Women Helpline 181', link: 'https://missionshakti.wcd.gov.in/about', kw: 'hostel pg paying guest warden unsafe room', cs: ['hostel'], help: ['181'],
    title: L('An unsafe hostel or PG', 'సురక్షితం కాని హాస్టల్ / PG', 'असुरक्षित हॉस्टल या PG'),
    say: L('Tell the warden in writing and keep a copy. If nothing changes, complain to the police or call 181.', 'వార్డెన్‌కు రాతపూర్వకంగా చెప్పి ఒక కాపీ దాచుకోండి. మార్పు లేకపోతే పోలీసులకు ఫిర్యాదు చేయండి లేదా 181కి కాల్ చేయండి.', 'वार्डन को लिखकर बताएँ और कॉपी रखें। कुछ न बदले तो पुलिस में शिकायत करें या 181 पर कॉल करें।') },
];

/* ───────── the app's own help articles (Sakhi explains the app and opens the screen) ───────── */
const APP: Extra[] = [
  { id: 'app:sos', kind: 'app', topic: 'app', cite: 'App help', kw: 'how does sos work hold button red button alert what happens', cs: ['sos_word', 'app'], help: [], screen: 'sos',
    title: L('How SOS works', 'SOS ఎలా పనిచేస్తుంది', 'SOS कैसे काम करता है'),
    say: L('Hold the red SOS button for 3 seconds. Your trusted contacts get an SMS with your location, and the phone records audio as evidence. In demo mode no real number is called.', 'ఎరుపు SOS బటన్‌ను 3 సెకన్లు నొక్కి ఉంచండి. మీ నమ్మకమైన వ్యక్తులకు మీ లొకేషన్‌తో SMS వెళ్తుంది, ఫోన్ సాక్ష్యంగా ఆడియో రికార్డ్ చేస్తుంది. డెమో మోడ్‌లో నిజమైన నంబర్‌కు కాల్ వెళ్ళదు.', 'लाल SOS बटन 3 सेकंड दबाकर रखें। आपके भरोसेमंद लोगों को आपकी लोकेशन के साथ SMS जाता है, और फ़ोन सबूत के लिए ऑडियो रिकॉर्ड करता है। डेमो मोड में किसी असली नंबर पर कॉल नहीं होती।') },
  { id: 'app:silent', kind: 'app', topic: 'app', cite: 'App help', kw: 'silent sos duress pin forced to cancel no sound secret', cs: ['sos_word', 'app'], help: [], screen: 'silent-sos',
    title: L('Silent SOS and the SOS PIN', 'నిశ్శబ్ద SOS, SOS PIN', 'साइलेंट SOS और SOS PIN'),
    say: L('Silent SOS sends the alert with no sound and no change on the screen. If someone forces you to cancel, type your SOS PIN: the screen says cancelled, but the alert keeps going.', 'నిశ్శబ్ద SOS శబ్దం లేకుండా, స్క్రీన్ మారకుండా అలర్ట్ పంపుతుంది. ఎవరైనా బలవంతంగా రద్దు చేయమంటే మీ SOS PIN టైప్ చేయండి: స్క్రీన్ రద్దు అయినట్టు చూపిస్తుంది, కానీ అలర్ట్ వెళ్తూనే ఉంటుంది.', 'साइलेंट SOS बिना आवाज़ और बिना स्क्रीन बदले अलर्ट भेजता है। अगर कोई ज़बरदस्ती रद्द करवाए, तो अपना SOS PIN डालें: स्क्रीन पर रद्द दिखेगा, पर अलर्ट जाता रहेगा।') },
  { id: 'app:fake-call', kind: 'app', topic: 'app', cite: 'App help', kw: 'fake call pretend call get away leave situation caller name', cs: ['fake_call', 'app'], help: [], screen: 'fake-call',
    title: L('Fake call', 'నకిలీ కాల్', 'फ़ेक कॉल'),
    say: L('Fake call makes your phone ring with a caller name you choose, so you have a reason to leave. Open Shield and tap Fake call.', 'నకిలీ కాల్ మీరు ఎంచుకున్న పేరుతో ఫోన్ మోగిస్తుంది, అక్కడి నుండి వెళ్ళడానికి కారణం దొరుకుతుంది. షీల్డ్ తెరిచి Fake call నొక్కండి.', 'फ़ेक कॉल आपकी चुनी हुई कॉलर नेम के साथ फ़ोन बजाता है, ताकि आपके पास वहाँ से निकलने का बहाना हो। शील्ड खोलें और Fake call दबाएँ।') },
  { id: 'app:disguise', kind: 'app', topic: 'app', cite: 'App help', kw: 'disguise hide the app looks like calculator notes music secret', cs: ['disguise', 'app'], help: [], screen: 'settings',
    title: L('Disguise', 'మారువేషం (డిస్గైజ్)', 'छद्म रूप (डिसगाइज़)'),
    say: L('Disguise makes the app look like a calculator, notes or music app. Your PIN opens the real app. Turn it on in Settings.', 'డిస్గైజ్ యాప్‌ను కాలిక్యులేటర్, నోట్స్ లేదా మ్యూజిక్ యాప్‌లా చూపిస్తుంది. మీ PIN అసలు యాప్‌ను తెరుస్తుంది. సెట్టింగ్స్‌లో ఆన్ చేయండి.', 'डिसगाइज़ ऐप को कैलकुलेटर, नोट्स या म्यूज़िक ऐप जैसा दिखाता है। आपका PIN असली ऐप खोलता है। सेटिंग्स में चालू करें।') },
  { id: 'app:contacts', kind: 'app', topic: 'app', cite: 'App help', kw: 'what do my contacts receive trusted contacts sms message on it acknowledge', cs: ['contacts', 'app'], help: [], screen: 'contacts',
    title: L('What your contacts receive', 'మీ వాళ్ళకు ఏమి వెళ్తుంది', 'आपके लोगों को क्या जाता है'),
    say: L('Your trusted contacts get an SMS with your location and what happened. When one replies that they are on it, the app stops calling the next person.', 'మీ నమ్మకమైన వ్యక్తులకు మీ లొకేషన్, ఏమి జరిగిందో SMS వెళ్తుంది. వారిలో ఒకరు "వస్తున్నా" అని చెప్పగానే, యాప్ తర్వాతి వ్యక్తిని పిలవడం ఆపుతుంది.', 'आपके भरोसेमंद लोगों को आपकी लोकेशन और क्या हुआ, इसका SMS जाता है। जब कोई जवाब देता है कि वह आ रहा है, ऐप अगले व्यक्ति को बुलाना बंद कर देता है।') },
  { id: 'app:offline', kind: 'app', topic: 'app', cite: 'App help', kw: 'does it work offline no internet no network sms', cs: ['offline', 'app'], help: [], screen: 'offline',
    title: L('Without internet', 'ఇంటర్నెట్ లేకుండా', 'बिना इंटरनेट'),
    say: L('SOS, the help-point map, helplines, the legal library and Sakhi all work without internet. The SOS SMS needs only phone signal.', 'SOS, సహాయ కేంద్రాల మ్యాప్, హెల్ప్‌లైన్లు, చట్టాల లైబ్రరీ, సఖి — అన్నీ ఇంటర్నెట్ లేకుండా పనిచేస్తాయి. SOS SMSకి ఫోన్ సిగ్నల్ చాలు.', 'SOS, मदद केंद्रों का मैप, हेल्पलाइन, कानून लाइब्रेरी और सखी — सब बिना इंटरनेट चलते हैं। SOS SMS के लिए सिर्फ़ फ़ोन सिग्नल चाहिए।') },
  { id: 'app:safe-mode', kind: 'app', topic: 'app', cite: 'App help', kw: 'safe mode listening scream code word keyword', cs: ['app'], help: [], screen: 'safe-mode',
    title: L('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड'),
    say: L('Safe Mode listens on the phone for a scream or your code word and starts a 10 second countdown you can cancel. Nothing leaves the phone.', 'సేఫ్ మోడ్ ఫోన్‌లోనే అరుపు లేదా మీ కోడ్ పదం కోసం వింటుంది, రద్దు చేయగలిగే 10 సెకన్ల కౌంట్‌డౌన్ మొదలుపెడుతుంది. ఏదీ ఫోన్ బయటకు వెళ్ళదు.', 'सेफ़ मोड फ़ोन पर ही चीख़ या आपके कोड शब्द को सुनता है और 10 सेकंड की उलटी गिनती शुरू करता है, जिसे आप रद्द कर सकती हैं। कुछ भी फ़ोन से बाहर नहीं जाता।') },
  { id: 'app:walk', kind: 'app', topic: 'app', cite: 'App help', kw: 'walk with me walking home journey trip arrival timer check in', cs: ['walk', 'checkin', 'app'], help: [], screen: 'walk',
    title: L('Walk With Me and check-ins', 'వాక్ విత్ మీ, చెక్-ఇన్', 'वॉक विद मी और चेक-इन'),
    say: L('Walk With Me shares your trip until you arrive. If the timer ends and you do not tap I am safe, your contacts are alerted.', 'వాక్ విత్ మీ మీరు చేరేవరకు మీ ప్రయాణం పంచుకుంటుంది. టైమర్ ముగిసినా మీరు "నేను సురక్షితం" నొక్కకపోతే మీ వాళ్ళకు అలర్ట్ వెళ్తుంది.', 'वॉक विद मी आपके पहुँचने तक यात्रा शेयर करता है। टाइमर ख़त्म होने पर अगर आप "मैं सुरक्षित हूँ" न दबाएँ, तो आपके लोगों को अलर्ट जाता है।') },
  { id: 'app:vault', kind: 'app', topic: 'app', cite: 'App help', kw: 'vault evidence save proof photos recordings notes locked', cs: ['vault', 'app'], help: [], screen: 'vault',
    title: L('The Vault', 'వాల్ట్', 'वॉल्ट'),
    say: L('The Vault keeps photos, recordings and notes locked with your PIN, each with time, place and a fingerprint so it can be used as evidence.', 'వాల్ట్ ఫోటోలు, రికార్డింగ్‌లు, నోట్స్‌ను మీ PINతో లాక్ చేసి ఉంచుతుంది, ప్రతి దానికి సమయం, స్థలం, వేలిముద్ర (హ్యాష్) ఉంటాయి, సాక్ష్యంగా పనికొస్తాయి.', 'वॉल्ट फ़ोटो, रिकॉर्डिंग और नोट्स को आपके PIN से बंद रखता है, हर एक के साथ समय, जगह और फ़िंगरप्रिंट (हैश) होता है ताकि सबूत बन सके।') },
  { id: 'app:privacy', kind: 'app', topic: 'app', cite: 'App help', kw: 'privacy is my data safe who can see server private', cs: ['app'], help: [], screen: 'privacy',
    title: L('Your privacy with Sakhi', 'సఖితో మీ గోప్యత', 'सखी के साथ आपकी निजता'),
    say: L('Sakhi runs fully on this phone. What you type or say is not sent to any server, and conversations stay on this phone unless you share them.', 'సఖి పూర్తిగా ఈ ఫోన్‌లోనే పనిచేస్తుంది. మీరు టైప్ చేసినది, చెప్పినది ఏ సర్వర్‌కూ వెళ్ళదు; మీరు పంచుకుంటే తప్ప సంభాషణలు ఈ ఫోన్‌లోనే ఉంటాయి.', 'सखी पूरी तरह इसी फ़ोन पर चलती है। आप जो लिखती या बोलती हैं, वह किसी सर्वर पर नहीं जाता, और बातचीत इसी फ़ोन पर रहती है जब तक आप शेयर न करें।') },
  { id: 'app:sakhi', kind: 'app', topic: 'app', cite: 'App help', kw: 'what can you do sakhi help me with what are you', cs: ['app', 'bot'], help: [],
    title: L('What Sakhi can do', 'సఖి ఏమి చేయగలదు', 'सखी क्या कर सकती है'),
    say: L('I can explain your rights with the law and section, check scam messages, check pregnancy and baby danger signs, find schemes and help nearby, draft complaints, and start SOS or a check-in when you say yes.', 'చట్టం, సెక్షన్‌తో మీ హక్కులు చెప్పగలను, మోసపు మెసేజ్‌లు చెక్ చేయగలను, గర్భం, శిశువు ప్రమాద సంకేతాలు చూడగలను, పథకాలు, దగ్గరి సహాయం వెతకగలను, ఫిర్యాదు రాయగలను, మీరు అవునంటే SOS లేదా చెక్-ఇన్ మొదలుపెట్టగలను.', 'मैं क़ानून और धारा के साथ आपके अधिकार बता सकती हूँ, धोखे वाले मैसेज जाँच सकती हूँ, गर्भ और शिशु के ख़तरे के संकेत देख सकती हूँ, योजनाएँ और पास की मदद ढूँढ सकती हूँ, शिकायत लिख सकती हूँ, और आप हाँ कहें तो SOS या चेक-इन शुरू कर सकती हूँ।') },
  { id: 'app:vaccines', kind: 'app', topic: 'health', cite: 'MCP card (MoHFW) · App help', link: 'https://nhm.gov.in/', kw: 'vaccine schedule next vaccine when injection immunisation', cs: ['vaccine', 'baby'], help: [], screen: 'vaccines',
    title: L('Vaccine schedule', 'టీకాల షెడ్యూల్', 'टीकों की सूची'),
    say: L("The Mother tab shows your baby's vaccine schedule from the MCP card, with reminders. Your ASHA worker or Anganwadi can give them free.", 'మదర్ ట్యాబ్‌లో MCP కార్డు ప్రకారం మీ బిడ్డ టీకాల షెడ్యూల్, రిమైండర్లు ఉంటాయి. ASHA కార్యకర్త లేదా అంగన్‌వాడీలో ఉచితంగా వేస్తారు.', 'मदर टैब में MCP कार्ड के हिसाब से आपके बच्चे के टीकों की सूची और रिमाइंडर हैं। आशा दीदी या आंगनवाड़ी में ये मुफ़्त लगते हैं।') },
];

let CORPUS: KChunk[] | null = null;
/** Every chunk Sakhi can cite, built once. */
export function corpus(): KChunk[] {
  if (CORPUS) return CORPUS;
  const out: KChunk[] = [];
  for (const e of KB as { id: string; act: string; sec: string; title: string; text: string; action: string; kw: string[]; source?: string; verified?: boolean | string; verified_on?: string }[]) {
    const i = LAW_I18N[e.id];
    const say = `${e.text} ${e.action}`;
    out.push({
      id: `law:${e.id}`, kind: 'law', topic: i?.topic ?? 'legal_process', cite: `${e.act} ${e.sec}`, link: e.source?.startsWith('http') ? e.source : INDIA_CODE, verified: e.verified, verifiedOn: e.verified_on,
      title: L(e.title, i?.title[0] ?? e.title, i?.title[1] ?? e.title), say: L(say, i?.say[0] ?? say, i?.say[1] ?? say), detail: say,
      keywords: e.kw, concepts: i?.concepts ?? [], helplines: i?.help ?? [], review: 'legal',
    });
  }
  for (const x of [...EXTRA, ...APP]) {
    out.push({ id: x.id, kind: x.kind, topic: x.topic, cite: x.cite, link: x.link, verified: x.verified, verifiedOn: x.verifiedOn, title: x.title, say: x.say, detail: x.say.en, keywords: x.kw.split(' '), concepts: x.cs, helplines: x.help, screen: x.screen, review: x.review ?? null });
  }
  // the app guide (app-guide.ts): one help chunk per feature, so guide answers cite real library entries
  for (const g of APP_FEATURES) {
    out.push({ id: `guide:${g.id}`, kind: 'app', topic: 'app', cite: 'App help', title: g.name, say: g.say, detail: `${g.say.en} ${g.steps.join(' ')}`,
      keywords: g.aka.flatMap((a) => a.toLowerCase().split(/\s+/)), concepts: ['app'], helplines: [], screen: g.id, review: null });
  }
  type S = { id: string; name: L3; short: L3; benefits: string[]; documents?: string[]; link: string; verified?: boolean | string; verified_on?: string };
  for (const s of [...(SCHEMES as S[]), ...(EXTRA_SCHEMES as unknown as S[])]) {
    const ben = s.benefits.slice(0, 2).join(' ');
    out.push({
      id: `scheme:${s.id}`, kind: 'scheme', topic: 'scheme', cite: s.name.en, link: s.link, verified: s.verified ?? true, verifiedOn: s.verified_on,
      title: s.name, say: L(`${s.short.en}. ${ben}`, `${s.short.te}.`, `${s.short.hi}।`), detail: `${s.short.en}. ${s.benefits.join('. ')} ${(s.documents ?? []).join(' ')}`,
      keywords: [s.id, ...s.name.en.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3), s.name.te, s.name.hi], concepts: ['scheme'], helplines: [], screen: 'schemes', review: null,
    });
  }
  for (const h of HELPLINES as { number: string; name: L3; purpose: L3; verified?: boolean; source?: string; verified_on?: string }[]) {
    out.push({
      id: `helpline:${h.number}`, kind: 'helpline', topic: 'helpline', cite: `Helpline ${h.number}`, link: h.source?.startsWith('http') ? h.source : undefined, verified: h.verified, verifiedOn: h.verified_on,
      title: L(`${h.name.en} — ${h.number}`, `${h.name.te} — ${h.number}`, `${h.name.hi} — ${h.number}`), say: L(`${h.name.en}, ${h.number}: ${h.purpose.en}`, `${h.name.te}, ${h.number}: ${h.purpose.te}`, `${h.name.hi}, ${h.number}: ${h.purpose.hi}`),
      detail: h.purpose.en, keywords: [h.number, ...h.name.en.toLowerCase().split(/[^a-z]+/)], concepts: [], helplines: [h.number], review: null,
    });
  }
  for (const d of DANGER_SIGNS as { id: string; text: L3; kw: string[]; group: string }[]) {
    out.push({
      id: `health:${d.id}`, kind: 'health', topic: 'health', cite: 'MCP card (MoHFW / MWCD)', link: 'https://nhm.gov.in/', verified: DANGER_SIGNS_SOURCE.verified, verifiedOn: DANGER_SIGNS_SOURCE.verified_on,
      title: d.text, say: L(`${d.text.en}: this is a danger sign on the MCP card. Go to a 24×7 PHC now and call 108.`, `${d.text.te}: ఇది MCP కార్డులోని ప్రమాద సంకేతం. వెంటనే 24×7 PHCకి వెళ్ళండి, 108కి కాల్ చేయండి.`, `${d.text.hi}: यह MCP कार्ड का ख़तरे का संकेत है। तुरंत 24×7 PHC जाएँ और 108 पर कॉल करें।`),
      detail: d.text.en, keywords: d.kw, concepts: [d.group === 'newborn' ? 'baby' : 'pregnant'], helplines: ['108'], review: 'clinical',
    });
  }
  CORPUS = out;
  return out;
}

export const chunkById = (id: string): KChunk | undefined => corpus().find((c) => c.id === id);

/** Facts are re-checked at least twice a year: after 180 days an answer says its source is due for review. */
export const REVIEW_AFTER_DAYS = 180;
export function freshness(verifiedOn: string | undefined, now: number): 'checked' | 'review_due' | 'unchecked' {
  const t = verifiedOn ? Date.parse(`${verifiedOn}T00:00:00Z`) : NaN;
  if (!Number.isFinite(t)) return 'unchecked';
  return now - t > REVIEW_AFTER_DAYS * 86400_000 ? 'review_due' : 'checked';
}
