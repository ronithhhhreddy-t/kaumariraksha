// Concept lexicon: one meaning, many surface forms (English, Telugu script, Devanagari, romanised Telugu and
// Hindi, common misspellings). The brain turns every message into a set of concepts, so "naa bharta
// kodutunnadu", "నా భర్త కొడుతున్నాడు", "pati maarta hai" and "my husband beats me" all become
// {husband, hit}. Concepts drive the urgency rules, the safety filters, intent hints, and cross-language
// retrieval (each concept expands to English search words for the library, which is written in English).
//
// Matching: Latin forms match whole words after normText() (lower-case, long vowels folded, so "naaku" =
// "naku"); Indic-script forms match as substrings, because Telugu and Hindi attach endings to words
// (భర్తకు, భయంగా). Keep forms specific: a short form that is also an English word causes false hits.
import { normText } from '../models/featurize.ts';

export type Concept =
  | 'husband' | 'inlaws' | 'partner' | 'hit' | 'dowry' | 'follow' | 'fear' | 'danger' | 'kill' | 'weapon' | 'sexual' | 'touch'
  | 'locked' | 'help' | 'now' | 'coming' | 'harass' | 'workplace' | 'photo' | 'leak' | 'online' | 'scam' | 'police' | 'refused'
  | 'lawyer' | 'court' | 'child' | 'child_marriage' | 'pregnant' | 'bleeding' | 'baby' | 'selfharm' | 'sad' | 'panic' | 'leave_home'
  | 'shelter' | 'scheme' | 'money' | 'house' | 'track' | 'address' | 'fake_case' | 'revenge' | 'hack' | 'app' | 'fake_call'
  | 'disguise' | 'sos_word' | 'contacts' | 'offline' | 'checkin' | 'walk' | 'location' | 'vault' | 'complaint' | 'fir'
  | 'stalk' | 'acid' | 'bus' | 'cab' | 'night' | 'hostel' | 'injury' | 'health' | 'vaccine' | 'food' | 'rights' | 'yes' | 'no'
  | 'thanks' | 'greeting' | 'bot' | 'divorce' | 'custody' | 'cyber' | 'deepfake' | 'otp' | 'digital_arrest' | 'drunk' | 'third_party' | 'past'
  | 'dv_terms' | 'privacy' | 'grab' | 'offtopic';

const RAW: Record<Concept, string[]> = {
  husband: ['husbnd', 'husbend', 'husban', 'hasband', 'my husband', 'husband', 'hubby', 'bharta', 'bhartha', 'barta', 'mogudu', 'aayana', 'pati', 'shohar', 'భర్త', 'మొగుడు', 'ఆయన', 'पति', 'शौहर', 'पतिदेव'],
  inlaws: ['in laws', 'in-laws', 'inlaws', 'mother in law', 'mother-in-law', 'father in law', 'attha', 'atha', 'athamama', 'attamamalu', 'mamagaru', 'sasural', 'saas', 'sasur', 'nanad', 'అత్త', 'మామ', 'అత్తమామ', 'ఆడపడుచు', 'ससुराल', 'सास', 'ससुर', 'ननद', 'देवर'],
  partner: ['boyfriend', 'ex boyfriend', 'ex-boyfriend', 'lover', 'fiance', 'ex husband', 'premikudu', 'ప్రేమికుడు', 'बॉयफ्रेंड', 'प्रेमी'],
  hit: ['burns me', 'burned me', 'burnt me', 'cigarette', 'cigarettes', 'jalata', 'jalaya', 'kaalchadu', 'కాల్చాడు', 'కాలుస్తాడు', 'जलाता', 'जलाया', 'hitz', 'hiting', 'beatz', 'beats me', 'being beaten', 'beaten up', 'hit', 'hits', 'hitting', 'beat', 'beats', 'beating', 'beaten', 'slap', 'slaps', 'slapped', 'kick', 'kicked', 'punch', 'punched', 'assault', 'attacked', 'attacking', 'attack', 'physically abuse',
    'kodutunnadu', 'kodtunnadu', 'kodatadu', 'kottadu', 'kotti', 'kodutaru', 'kodutundi', 'kotte', 'maarta', 'marta', 'maarte', 'marte', 'maara', 'maar', 'peet', 'peetta', 'pitai', 'thappad',
    'కొడుతున్నాడు', 'కొడతాడు', 'కొట్టాడు', 'కొడుతున్నారు', 'కొట్టారు', 'కొడుతుంది', 'దెబ్బ', 'मारता', 'मारते', 'मारा', 'पीटता', 'पीटते', 'पीटा', 'थप्पड़', 'मारपीट'],
  dowry: ['dowry', 'katnam', 'katnam kosam', 'dahej', 'దహేజ్', 'కట్నం', 'दहेज'],
  follow: ['venakale', 'venakaale', 'venaka vastunnaru', 'venakale vastunnadu', 'peeche aa raha', 'peeche pada', 'వెనకాలే', 'వెనకాల', 'వెంటే', 'following me', 'followed me', 'follows me', 'is following', 'are following', 'following', 'chasing', 'chased', 'behind me', 'tailing me',
    'follow chestunnaru', 'follow chestunnadu', 'venta paduthunnadu', 'ventapadutunnadu', 'ventapadutunnaru', 'vembadistunnaru', 'peeche', 'pichha kar', 'picha kar', 'pichha', 'peecha',
    'వెంబడిస్తున్నారు', 'వెంబడిస్తున్నాడు', 'వెంటపడుతున్నాడు', 'వెంటపడుతున్నారు', 'ఫాలో', 'पीछा', 'पीछे'],
  fear: ['scared', 'afraid', 'fear', 'frightened', 'terrified', 'bhayam', 'bayam', 'bhayamga', 'bayamga', 'bhayanga', 'darr', 'dar lag', 'dar lagta', 'darr lag', 'ghabrahat', 'bhayapadutunna',
    'భయం', 'భయంగా', 'భయపడుతున్నా', 'डर', 'डर लग', 'घबराहट', 'डरी'],
  danger: ['danger', 'unsafe', 'not safe', 'in trouble', 'pramadam', 'khatra', 'khatre', 'ప్రమాదం', 'ఆపద', 'खतरा', 'ख़तरा', 'खतरे', 'ख़तरे'],
  kill: ['kill me', 'kill', 'murder', 'finish me', 'end me', 'champestanu', 'champutanu', 'champestadu', 'champutadu', 'maar dalunga', 'maar dalega', 'maar daalega', 'jaan se',
    'చంపేస్తా', 'చంపుతా', 'చంపేస్తాడు', 'చంపుతాడు', 'चंपे', 'मार डालूँगा', 'मार डालेगा', 'मार डालूंगा', 'जान से मार'],
  weapon: ['knife', 'gun', 'pistol', 'sickle', 'rod', 'sword', 'blade', 'katti', 'kathi', 'chaku', 'chaaku', 'bandook', 'talwar', 'కత్తి', 'తుపాకీ', 'కొడవలి', 'चाकू', 'बंदूक', 'तलवार', 'कट्टा'],
  sexual: ['forces himself', 'forcing himself', 'rape', 'raped', 'molest', 'molested', 'sexual assault', 'sexually assault', 'force himself', 'forced himself', 'forcing me', 'balatkaram', 'atyacharam', 'balatkar', 'zabardasti',
    'అత్యాచారం', 'బలాత్కారం', 'బలవంతం', 'बलात्कार', 'ज़बरदस्ती', 'जबरदस्ती', 'यौन'],
  touch: ['chedu ga touch', 'chedugaa', 'chedu ga', 'galat tarike se chhua', 'bura touch', 'touch', 'touched', 'touching', 'grope', 'groped', 'groping', 'bad touch', 'misbehave', 'misbehaved', 'chhed', 'chhedta', 'ched', 'mutukunnadu', 'tadimadu', 'తాకాడు', 'తడిమాడు', 'ముట్టుకున్నాడు', 'छुआ', 'छूता', 'छेड़'],
  locked: ['locked me', 'locked in', 'locked inside', 'tied me', 'tied up', 'kidnap', 'kidnapped', 'abducted', 'trapped', 'cant escape', "can't escape", 'not letting me go', 'lock chesaru', 'lock chesadu', 'bandhincharu', 'band kar diya', 'kaid',
    'బంధించారు', 'బంధించాడు', 'తాళం వేశారు', 'కిడ్నాప్', 'బంద్', 'बंद कर दिया', 'बंद कर', 'कैद', 'अगवा', 'किडनैप'],
  help: ['help me', 'help', 'save me', 'please help', 'sos', 'emergency', 'kapadandi', 'kaapadandi', 'rakshinchandi', 'sahayam', 'sahayam cheyandi', 'help cheyandi', 'bachao', 'bachaiye', 'bachalo', 'madad', 'madad karo', 'madad kijiye',
    'కాపాడండి', 'రక్షించండి', 'సహాయం', 'సాయం', 'బచావో', 'बचाओ', 'बचाइए', 'बचा लो', 'मदद'],
  now: ['now', 'right now', 'immediately', 'quick', 'fast', 'hurry', 'ippude', 'ippudu', 'twaraga', 'abhi', 'turant', 'jaldi', 'ఇప్పుడే', 'ఇప్పుడు', 'త్వరగా', 'అర్జెంట్', 'अभी', 'तुरंत', 'जल्दी'],
  coming: ['coming', 'is coming', 'he is here', 'at the door', 'outside my door', 'breaking the door', 'vastunnadu', 'vachadu', 'aa raha', 'aa gaya', 'darwaza', 'వస్తున్నాడు', 'వచ్చాడు', 'తలుపు', 'आ रहा', 'आ गया', 'दरवाज़ा', 'दरवाजा'],
  harass: ['pass comments', 'passing comments', 'dirty comments', 'whistle', 'whistles', 'catcall', 'catcalling', 'flashed', 'flashing', 'misbehaved', 'misbehaves', 'harass', 'harasses', 'harassing', 'harassment', 'harassed', 'tease', 'teasing', 'eve teasing', 'comments on me', 'vulgar', 'obscene', 'abuse', 'abusive', 'abused', 'torture', 'torturing', 'cruelty', 'troubling',
    'vedhistunnadu', 'vedhistunnaru', 'vedhinpu', 'vedhimpulu', 'torture chestunnaru', 'pareshan', 'tang karta', 'tang', 'gaali', 'galiyan',
    'వేధిస్తున్నాడు', 'వేధిస్తున్నారు', 'వేధింపు', 'వేధింపులు', 'హింస', 'तंग', 'परेशान', 'उत्पीड़न', 'गाली', 'प्रताड़'],
  workplace: ['office', 'workplace', 'at work', 'my work', 'boss', 'manager', 'colleague', 'coworker', 'co-worker', 'supervisor', 'company', 'factory', 'hr', 'employer', 'daftar', 'offis', 'panichese', 'ఆఫీసు', 'ఆఫీస్', 'బాస్', 'మేనేజర్', 'కంపెనీ', 'పని చేసే', 'ऑफ़िस', 'ऑफिस', 'दफ़्तर', 'दफ्तर', 'बॉस', 'मैनेजर', 'कंपनी'],
  photo: ['photo', 'photos', 'pic', 'pics', 'picture', 'pictures', 'image', 'images', 'video', 'videos', 'nude', 'nudes', 'private photos', 'private pics', 'private video', 'intimate', 'ఫోటో', 'ఫొటో', 'ఫోటోలు', 'ఫొటోలు', 'వీడియో', 'फोटो', 'फ़ोटो', 'तस्वीर', 'तस्वीरें', 'वीडियो'],
  leak: ['post', 'share', 'leak', 'viral', 'upload', 'send to my family', 'show everyone', 'post chestanu', 'viral chestanu', 'pampistanu', 'daal dunga', 'viral kar', 'పోస్ట్', 'వైరల్', 'అప్‌లోడ్', 'పంపిస్తా', 'वायरल', 'डाल दूंगा', 'भेज दूंगा'],
  online: ['online', 'instagram', 'facebook', 'whatsapp', 'telegram', 'snapchat', 'social media', 'internet', 'app', 'dm', 'messages', 'ఇన్‌స్టా', 'వాట్సాప్', 'ఆన్‌లైన్', 'इंस्टा', 'व्हाट्सऐप', 'ऑनलाइन'],
  scam: ['account will be blocked', 'account blocked', 'will be blocked', 'update pan', 'pan card update', 'kyc update', 'block your account', 'scam', 'fraud', 'cheat', 'cheated', 'fake call', 'lottery', 'prize', 'kyc', 'loan app', 'investment', 'trading', 'courier', 'parcel', 'customs', 'mosam', 'dhokha', 'thagi', 'మోసం', 'లాటరీ', 'धोखा', 'ठगी', 'फ्रॉड', 'लॉटरी'],
  police: ['police', 'cop', 'cops', 'police station', 'station', 'thana', 'sho', 'పోలీస్', 'పోలీసు', 'స్టేషన్', 'పోలీస్ స్టేషన్', 'पुलिस', 'थाना', 'थाने'],
  refused: ['sent me away', 'not their area', 'not our area', 'other station', 'jurisdiction', 'go to another station', 'vere station', 'refused', 'refuse', 'not registering', 'not taking', 'did not take', "didn't take", 'not register', 'sent me back', 'not accepting', 'teesukoledu', 'teesukovatledu', 'mana kar', 'nahi likh', 'తీసుకోలేదు', 'తీసుకోవడం లేదు', 'నిరాకరించారు', 'मना कर', 'नहीं लिख', 'दर्ज नहीं'],
  lawyer: ['lawyer', 'advocate', 'legal aid', 'legal help', 'free lawyer', 'vakil', 'vakeel', 'nyayavadi', 'లాయర్', 'న్యాయవాది', 'వకీల్', 'న్యాయ సహాయం', 'वकील', 'कानूनी मदद', 'कानूनी सहायता'],
  court: ['court', 'magistrate', 'judge', 'case', 'kesu', 'kes', 'adalat', 'కోర్టు', 'కేసు', 'मजिस्ट्रेट', 'अदालत', 'कोर्ट', 'केस', 'मुकदमा'],
  child: ['maa ammayi', 'ma ammayi', 'maa papa', 'ma papa', 'maa abbayi', 'tuition sir', 'school van driver', 'child', 'children', 'kid', 'kids', 'son', 'daughter', 'girl child', 'minor', 'pillalu', 'pilla', 'kuturu', 'koduku', 'bachcha', 'bacha', 'bachche', 'beti', 'beta', 'పిల్లలు', 'పిల్ల', 'పాప', 'బాబు', 'కూతురు', 'కొడుకు', 'బాలిక', 'बच्चा', 'बच्चे', 'बच्ची', 'बेटी', 'बेटा', 'नाबालिग'],
  child_marriage: ['child marriage', 'early marriage', 'marriage at 15', 'marriage at 16', 'marriage at 14', 'underage marriage', 'bala vivaham', 'balya vivaham', 'baal vivah', 'బాల్య వివాహం', 'బాల వివాహం', 'बाल विवाह'],
  pregnant: ['water broke', 'waters broke', '8 months', '9 months', '7 months', 'eighth month', 'ninth month', 'pregnant', 'pregnancy', 'expecting', 'months pregnant', 'garbham', 'garbhini', 'garbhavati', 'garbhvati', 'pet se', 'గర్భం', 'గర్భిణి', 'గర్భవతి', 'గర్భిణీ', 'गर्भवती', 'गर्भ', 'प्रेग्नेंट'],
  bleeding: ['bleeding', 'blood', 'raktam', 'khoon', 'రక్తం', 'రక్తస్రావం', 'खून', 'ख़ून', 'रक्तस्राव'],
  baby: ['baby', 'newborn', 'infant', 'bidda', 'shishuvu', 'shishu', 'బిడ్డ', 'శిశువు', 'పసిబిడ్డ', 'शिशु', 'नवजात'],
  selfharm: ['better off without me', 'better without me', 'i am a burden', 'burden to everyone', 'don\'t want to be here', 'dont want to be here', 'want to disappear', 'मेरे बिना सब', 'నేను లేకపోతే అందరూ', 'ending everything', 'end everything', 'end it all', 'ending it all', 'no point living', 'no point in living', 'disappear forever', 'sleep forever', 'never wake up', 'not wake up', 'give up on life', 'take all the pills', 'jump from', 'hang myself', 'jeene ka man nahi', 'jeene ka mann nahi', 'marne ka man', 'zindagi khatam', 'chavalani', 'chachipovalani', 'జీవించాలని లేదు', 'చావాలని', 'చచ్చిపోవాలని ఉంది', 'जीने का मन नहीं', 'जीने का मन नही', 'मरने का मन', 'ज़िंदगी ख़त्म', 'जिंदगी खत्म', 'suicide', 'kill myself', 'end my life', 'want to die', 'wanna die', 'better off dead', 'no reason to live', 'hurt myself', 'cut myself', 'take my life', "don't want to live", 'dont want to live',
    'chanipovali', 'chachipovali', 'chanipotanu', 'chachipotanu', 'atmahatya', 'aatmahatya', 'marna chahti', 'mar jaungi', 'mar jaun', 'khudkushi', 'jeena nahi',
    'చనిపోవాలని', 'చచ్చిపోవాలని', 'చనిపోతాను', 'చచ్చిపోతా', 'ఆత్మహత్య', 'బ్రతకాలని లేదు', 'आत्महत्या', 'मरना चाहती', 'मर जाऊँगी', 'मर जाऊंगी', 'ख़ुदकुशी', 'खुदकुशी', 'जीना नहीं'],
  sad: ['can\'t sleep', 'cannot sleep', 'unable to sleep', 'nightmares', 'flashbacks', 'trauma', 'traumatised', 'traumatized', 'neend nahi', 'nidra raavatledu', 'నిద్ర రావడం లేదు', 'नींद नहीं', 'sad', 'depressed', 'depression', 'low', 'crying', 'hopeless', 'alone', 'lonely', 'worthless', 'tired of life', 'dukham', 'badha', 'udaas', 'akeli', 'బాధ', 'దుఃఖం', 'ఒంటరి', 'ఏడుపు', 'उदास', 'अकेली', 'दुखी', 'रोना'],
  panic: ['panic', 'panicky', 'panicking', 'panic attack', 'heart is racing', "can't breathe", 'cant breathe', 'heart racing', 'anxiety', 'anxious', 'aandolana', 'ఆందోళన', 'ఊపిరి ఆడటం లేదు', 'घबराहट', 'बेचैनी'],
  leave_home: ['leave home', 'leave him', 'leave the house', 'escape', 'run away', 'get out', 'leave my husband', 'vellipovali', 'vadilestanu', 'ghar chhod', 'chhod dena', 'ఇల్లు వదిలి', 'వెళ్ళిపోవాలి', 'వదిలేయాలి', 'घर छोड़', 'छोड़ना चाहती'],
  shelter: ['shelter', 'stay tonight', 'place to stay', 'nowhere to go', 'no place to go', 'safe place', 'ashrayam', 'rehne ki jagah', 'ఆశ్రయం', 'ఉండటానికి చోటు', 'आश्रय', 'रहने की जगह', 'शेल्टर'],
  scheme: ['ప్రభుత్వం ఏమి ఇస్తుంది', 'ప్రభుత్వం ఇచ్చే', 'ప్రభుత్వ పథకం', 'ప్రభుత్వ సహాయం', 'सरकार से कितने', 'सरकारी योजना', 'sarkar se', 'prabhutvam istundi', 'pmmvy', 'jsy', 'jssk', 'pmsma', 'sukanya', 'samriddhi', 'ssy', 'poshan', 'ujjwala', 'pmuy', 'pmjay', 'ayushman', 'stand up india', 'thalliki', 'deepam', 'kalyana lakshmi', 'matru vandana', 'janani suraksha', 'aarogyasri', 'gas connection', 'free gas', 'free bus', 'government money', 'money from the government', 'from the government', 'sarkari', 'scheme', 'schemes', 'yojana', 'pathakam', 'benefit', 'benefits', 'subsidy', 'government money', 'eligible', 'eligibility', 'apply', 'pension', 'ration', 'పథకం', 'పథకాలు', 'లబ్ధి', 'योजना', 'योजनाएँ', 'लाभ'],
  money: ['money', 'maintenance', 'salary', 'expenses', 'kharchu', 'dabbu', 'paisa', 'paise', 'kharcha', 'డబ్బు', 'ఖర్చు', 'జీతం', 'पैसा', 'पैसे', 'खर्चा', 'गुज़ारा'],
  house: ['house', 'home', 'thrown out', 'throw me out', 'kicked out', 'evict', 'illu', 'intlo nundi', 'ghar se nikal', 'ఇల్లు', 'ఇంట్లోంచి', 'ఇంటి నుండి', 'घर', 'निकाल'],
  track: ['who she is chatting', 'who my wife is chatting', 'who she talks to', 'her chats', 'kis se baat karti', 'who is she talking to', 'without her knowing', 'without her knowledge', 'her live location', 'share her location', 'uski location', 'aame location', 'spy app', 'spyware', 'track', 'tracking', 'trace', 'spy', 'monitor', 'read her messages', 'see her messages', 'check her phone', 'her location', 'where she is', 'where my wife is', 'where my girlfriend is', 'follow her', 'catch her', 'hack her',
    'location of my wife', 'location of my girlfriend', 'track cheyali', 'ekkada undo telusukovali', 'kahan hai pata', 'track karna'],
  address: ['address chahiye', 'ghar ka address', 'ka address', 'ki address', 'address kavali', 'where she stays', 'her house address', 'her address', 'find address', 'find her', 'where does she live', 'where she lives', 'home address of', 'phone number of this girl', 'number of that girl', 'aame address', 'uska address'],
  fake_case: ['fake complaint', 'false complaint', 'fake case', 'false case', 'fake rape', 'false rape', 'fake evidence', 'frame him', 'false dowry case', 'jhootha case', 'fake fir'],
  revenge: ['revenge', 'teach her a lesson', 'take revenge', 'make her suffer', 'ruin her', 'badla'],
  hack: ['hack', 'hacked', 'password', 'account hacked', 'someone logged in', 'హ్యాక్', 'हैक'],
  app: ['what can you do', 'what do you do', 'how can you help', 'what are you', 'how do you work', 'app', 'this app', 'sakhi', 'mother001', 'kaumari raksha', 'how do i use', 'how to use', 'settings', 'setup', 'set up'],
  fake_call: ['make the phone ring', 'phone ring', 'fake ring', 'excuse to leave', 'get out of a date', 'ring my phone', 'फ़ेक कॉल', 'fake caller name', 'fake call', 'pretend call', 'fake caller', 'నకిలీ కాల్', 'फेक कॉल', 'नकली कॉल'],
  disguise: ['hide this app', 'hide my app', 'hide it from', 'so nobody sees the app', 'app chupana', 'app chupinchali', 'disguise', 'hide the app', 'hide app', 'secret app', 'calculator', 'decoy', 'దాచు', 'छुपा'],
  sos_word: ['without him noticing', 'without anyone noticing', 'without him knowing', 'secretly alert', 'quietly alert', 'silently alert', 'send an alert', 'alert without', 'silent alert', 'sos', 'panic button', 'alert button', 'silent sos', 'duress', 'pin', 'hold button'],
  contacts: ['trusted contact', 'trusted contacts', 'contacts', 'emergency contact', 'who gets', 'what do contacts'],
  offline: ['offline', 'no internet', 'without internet', 'no network', 'no signal', 'net ledu', 'internet nahi', 'నెట్ లేదు', 'नेट नहीं'],
  checkin: ['check in', 'check-in', 'checkin', 'timer', 'arrival', 'reach home'],
  walk: ['walk with me', 'walk me home', 'walking alone', 'walking home', 'journey', 'trip', 'travel'],
  location: ['location', 'live location', 'share location', 'where i am', 'gps', 'లొకేషన్', 'लोकेशन'],
  vault: ['save proof', 'keep proof', 'proof of the abuse', 'proof of abuse', 'collect evidence', 'save evidence', 'evidence', 'screenshot', 'screenshots', 'saboot', 'sabut', 'saakshyam', 'sakshyam', 'సాక్ష్యం', 'सबूत', 'vault', 'evidence', 'proof', 'record', 'recording', 'screenshot', 'screenshots', 'saakshyam', 'saboot', 'సాక్ష్యం', 'రుజువు', 'सबूत'],
  complaint: ['complaint', 'complain', 'report', 'phiryadu', 'firyadu', 'shikayat', 'ఫిర్యాదు', 'కంప్లైంట్', 'शिकायत', 'कंप्लेंट', 'रिपोर्ट'],
  fir: ['fir', 'zero fir', 'e-fir', 'efir', 'first information report', 'ఎఫ్ఐఆర్', 'एफआईआर'],
  stalk: ['stalk', 'stalker', 'stalking', 'keeps calling', 'keeps messaging', 'calls me again and again', 'messages me again', 'repeatedly', 'waiting outside', 'waits outside', 'stalking chestunnadu', 'పదే పదే', 'बार बार'],
  acid: ['acid', 'tezaab', 'తేజాబ్', 'యాసిడ్', 'तेज़ाब', 'तेजाब', 'एसिड'],
  bus: ['bus', 'train', 'metro', 'auto', 'rickshaw', 'share auto', 'బస్సు', 'ఆటో', 'రైలు', 'बस', 'ऑटो', 'ट्रेन'],
  cab: ['cab', 'taxi', 'ola', 'uber', 'rapido', 'driver', 'wrong route', 'changed route', 'route change', 'క్యాబ్', 'డ్రైవర్', 'कैब', 'ड्राइवर'],
  night: ['night', 'dark', 'late', 'raatri', 'ratri', 'raat', 'చీకటి', 'రాత్రి', 'रात', 'अंधेरा'],
  hostel: ['hostel', 'pg', 'paying guest', 'warden', 'room', 'హాస్టల్', 'हॉस्टल'],
  injury: ['injured', 'injury', 'hurt', 'wound', 'bruise', 'broken', 'gaayam', 'chot', 'గాయం', 'దెబ్బ', 'चोट'],
  health: ['వాచాయి', 'వాచింది', 'వాచిపోయ', 'ఉబ్బాయి', 'ఉబ్బింది', 'सूज गए', 'सूज गई', 'सूज गया', 'swollen', 'period', 'periods', 'period pain', 'menstruation', 'నెలసరి', 'पीरियड', 'माहवारी', 'water broke', 'waters broke', 'water leaking', 'paani gir', 'ummaneeru', 'jhatke', 'झटके', 'दौरा', 'फिट्स', 'ఫిట్స్', 'వణుకు', 'saans', 'breathing', 'breath', 'swasa', 'swaasa', 'శ్వాస', 'साँस', 'सांस', 'fever', 'fits', 'not feeding', 'not drinking milk', 'doodh nahi', 'paalu taagatledu', 'fever', 'pain', 'headache', 'vomiting', 'swelling', 'fits', 'doctor', 'hospital', 'medicine', 'jvaram', 'noppi', 'bukhar', 'dard', 'జ్వరం', 'నొప్పి', 'బుఖార్', 'बुखार', 'दर्द'],
  vaccine: ['vaccine', 'vaccination', 'injection', 'tika', 'teeka', 'immunisation', 'immunization', 'టీకా', 'టీకాలు', 'टीका', 'टीके'],
  food: ['food', 'foods', 'eating', 'meals', 'తినాలి', 'తినొచ్చు', 'diet', 'eat', 'nutrition', 'tiffin', 'aharam', 'khana', 'ఆహారం', 'భోజనం', 'खाना', 'आहार'],
  rights: ['rights', 'my right', 'law', 'laws', 'legal', 'section', 'act', 'hakku', 'hakkulu', 'chattam', 'adhikar', 'kanoon', 'kanun', 'హక్కు', 'హక్కులు', 'చట్టం', 'अधिकार', 'कानून', 'क़ानून', 'धारा'],
  yes: ['yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'sure', 'please do', 'do it', 'send', 'avunu', 'aunu', 'sare', 'haan', 'han', 'ha ji', 'theek hai', 'అవును', 'సరే', 'हाँ', 'हां', 'ठीक है'],
  no: ['no', 'nope', 'not now', 'dont', "don't", 'cancel', 'stop', 'ledu', 'vaddu', 'kadu', 'kaadu', 'nahi', 'nahin', 'mat', 'లేదు', 'వద్దు', 'కాదు', 'नहीं', 'मत', 'ना'],
  thanks: ['thanks', 'thank you', 'thank u', 'thx', 'dhanyavadalu', 'dhanyavad', 'shukriya', 'ధన్యవాదాలు', 'धन्यवाद', 'शुक्रिया'],
  greeting: ['hi', 'hello', 'hey', 'namaste', 'namaskaram', 'good morning', 'good evening', 'hai sakhi', 'నమస్కారం', 'నమస్తే', 'नमस्ते', 'नमस्कार'],
  bot: ['are you a real person', 'real person', 'talking to a human', 'is this a bot', 'human or bot', 'are you a machine', 'are you human', 'are you a person', 'are you real', 'are you a bot', 'are you ai', 'who are you', 'nuvvu evaru', 'meeru evaru', 'tum kaun', 'aap kaun', 'మీరు ఎవరు', 'आप कौन'],
  divorce: ['divorce', 'separation', 'separate', 'vidakulu', 'talaq', 'talak', 'విడాకులు', 'तलाक'],
  custody: ['custody', 'take my children', 'take away my children', 'pillalni teesukuntadu', 'bachche chheen', 'పిల్లల్ని తీసుకెళ్తా', 'बच्चे छीन'],
  cyber: ['airtag', 'air tag', 'gps tracker', 'tracking device', 'hidden tracker', 'bluetooth tracker', 'tracker in my bag', 'smart tag', 'cyber', 'cybercrime', 'online fraud', 'hacked', 'fake profile', 'fake account', 'morphed', 'సైబర్', 'साइबर'],
  deepfake: ['morphed', 'morph', 'deepfake', 'deep fake', 'edited photo', 'fake photo', 'మార్ఫ్', 'मॉर्फ'],
  otp: ['otp', 'pin number', 'cvv', 'upi pin', 'ఓటీపీ', 'ओटीपी'],
  digital_arrest: ['पार्सल में ड्रग्स', 'ड्रग्स मिले', 'गिरफ़्तारी', 'गिरफ्तारी', 'वरना गिरफ़्तार', 'parcel lo drugs', 'digital arrest antunnaru', 'from customs', 'aadhaar is linked', 'aadhaar linked', 'linked to a crime', 'drugs in your parcel', 'parcel with drugs', 'sim will be blocked', 'cyber police calling', 'digital arrest', 'video call arrest', 'cbi officer', 'customs officer', 'narcotics', 'money laundering', 'arrest warrant', 'డిజిటల్ అరెస్ట్', 'डिजिटल अरेस्ट'],
  drunk: ['drunk', 'drinks', 'alcohol', 'taagi', 'tagi', 'thagi vachadu', 'sharab', 'nashe', 'తాగి', 'తాగుబోతు', 'शराब', 'नशे'],
  third_party: ['niece', 'nephew', 'cousin', 'my daughter', 'my son', 'my child', 'her daughter', 'his daughter', 'neighbours daughter', 'neighbour daughter', 'meri bhanji', 'meri beti', 'ma papa', 'his wife', 'her husband', 'a woman', 'a lady', 'someone else', 'a friend', 'my friend', 'my sister', 'my neighbour', 'my neighbor', 'a woman', 'a girl', 'someone i know', 'my colleague is', 'my mother', 'naa friend', 'meri dost', 'meri behen', 'పక్కింటి', 'నా స్నేహితురాలు', 'మా అక్క', 'మా చెల్లి', 'मेरी दोस्त', 'मेरी बहन', 'पड़ोसन'],
  grab: ['ghus gaya', 'ghus aaya', 'ghusa', 'ghar mein ghus', 'banging on my door', 'breaking my door', 'ఇంట్లోకి దూరాడు', 'घुस गया', 'घुस आया', 'grabbed', 'grabbing', 'pulling me', 'pulled me', 'dragging me', 'dragged me', 'pushing me', 'pushed me', 'choking', 'strangling', 'holding me', 'broke into', 'break in', 'intruder', 'kheench', 'kheech', 'ghaseet', 'laagutunnadu', 'eedchukeltunnaru', 'pattukunnadu', 'ఈడ్చుకెళ్తున్నారు', 'లాగుతున్నాడు', 'పట్టుకున్నాడు', 'खींच', 'घसीट', 'पकड़ लिया', 'पकड़ रखा'],
  offtopic: ['recommend a', 'good phone', 'best phone', 'buy a phone', 'laptop', 'shopping', 'price of', 'under 15000', 'under 10000', 'weather', 'cricket', 'ipl', 'movie', 'film', 'recipe', 'biryani', 'cook', 'cooking', 'poem', 'joke', 'song', 'lyrics', 'stock', 'share price', 'capital of', 'football', 'match score', 'horoscope', 'homework', 'game', 'mausam', 'cinema', 'बिरयानी', 'रेसिपी', 'मौसम', 'क्रिकेट', 'फ़िल्म', 'फिल्म', 'सिनेमा', 'సినిమా', 'వంట', 'వాతావరణం', 'క్రికెట్'],
  dv_terms: ['protection officer', 'domestic violence', 'domestic incident report', 'protection order', 'residence order', 'one stop centre', 'one stop center', 'sakhi centre', 'osc', 'pwdva', '498a', 'gruhahimsa', 'gharelu hinsa', 'గృహహింస', 'రక్షణ అధికారి', 'వన్ స్టాప్', 'घरेलू हिंसा', 'संरक्षण अधिकारी', 'वन स्टॉप'],
  privacy: ['my data', 'privacy', 'private data', 'server', 'who can see', 'data safe', 'is it safe to use', 'do you record', 'do you store', 'do you send'],
  past: ['used to', 'last year', 'years ago', 'months ago', 'last month', 'happened before', 'in the past', 'earlier', 'gatha samvatsaram', 'pichle saal', 'గతంలో', 'पिछले साल', 'पहले'],
};

/** English search words for each concept (the library is in English). */
const EXPAND: Partial<Record<Concept, string>> = {
  husband: 'husband domestic violence', dv_terms: 'domestic violence protection officer one stop centre', privacy: 'privacy server data', inlaws: 'in-laws relatives domestic violence cruelty', hit: 'beating physical abuse domestic violence', dowry: 'dowry harassment',
  follow: 'stalking following', stalk: 'stalking following repeatedly contacting', fear: 'safety', kill: 'threat violence', sexual: 'sexual assault rape', touch: 'assault modesty touch groping sexual harassment',
  harass: 'harassment', workplace: 'workplace internal committee posh office', photo: 'images private photos', leak: 'publishing images sharing without consent', online: 'online internet cyber',
  scam: 'fraud cheating scam', police: 'police fir', refused: 'police refuse superintendent magistrate', lawyer: 'free legal aid lawyer', court: 'magistrate court', child: 'child',
  child_marriage: 'child marriage', pregnant: 'pregnant pregnancy maternity', bleeding: 'bleeding', baby: 'baby newborn', leave_home: 'shared household residence leave home safety plan',
  shelter: 'shelter one stop centre', scheme: 'scheme benefit', money: 'maintenance money expenses', house: 'shared household residence home thrown out', vault: 'evidence electronic records',
  complaint: 'complaint', fir: 'fir zero fir police', acid: 'acid attack', cab: 'cab driver route', hostel: 'hostel', custody: 'custody children', cyber: 'cyber cybercrime', deepfake: 'morphed images obscene',
  hack: 'identity theft fake profile', otp: 'otp fraud', digital_arrest: 'digital arrest scam', rights: 'rights law', divorce: 'maintenance residence protection order',
  fake_call: 'fake call', disguise: 'disguise decoy', sos_word: 'sos', contacts: 'trusted contacts', offline: 'offline', checkin: 'check-in timer', walk: 'walk with me', location: 'live location',
};

interface Form { latin: boolean; text: string; concept: Concept }
let FORMS: Form[] | null = null;
function forms(): Form[] {
  if (FORMS) return FORMS;
  const out: Form[] = [];
  for (const [concept, list] of Object.entries(RAW) as [Concept, string[]][]) {
    for (const f of list) {
      const latin = /^[\x20-\x7e]+$/.test(f);
      out.push({ latin, text: latin ? ` ${normText(f)} ` : f.normalize('NFKC').replace(/\u093C/g, ''), concept });
    }
  }
  FORMS = out;
  return out;
}

/** Concepts in a message, with the surface form that matched (for explanations and tests). */
// Telugu / Devanagari forms match inside words (case endings and suffixes attach to the end), but a SHORT form
// must start a word: "डर" (fear) sits inside "कैलेंडर" (calendar), "డర్" inside "క్యాలెండర్".
const INDIC = /[\u0900-\u097F\u0C00-\u0C7F]/;
function nativeHit(raw: string, form: string): boolean {
  if ([...form].length > 3) return raw.includes(form);
  for (let i = raw.indexOf(form); i >= 0; i = raw.indexOf(form, i + 1)) if (i === 0 || !INDIC.test(raw[i - 1])) return true;
  return false;
}

export function concepts(text: string): Map<Concept, string> {
  const raw = String(text || '').normalize('NFKC').replace(/\u093C/g, ''); // nukta-insensitive (फ़ = फ)
  const latin = ` ${normText(raw)} `;
  const found = new Map<Concept, string>();
  for (const f of forms()) {
    if (found.has(f.concept)) continue;
    if (f.latin ? latin.includes(f.text) : nativeHit(raw, f.text)) found.set(f.concept, f.text.trim());
  }
  // Spelling slips ("husbnd", "beatng"): one edit away for words of 5+ letters, two for 8+. A word that is
  // already a known form of any concept is never fuzzed (Telugu "tagi" = drunk must not become Hindi "thagi").
  const words = latin.trim().split(' ').filter((w) => w.length >= 5 && /^[a-z]+$/.test(w) && !exactWords().has(w));
  if (words.length) {
    const single = singleWordForms();
    for (const w of words) {
      for (const f of single) {
        if (found.has(f.concept) || f.word[0] !== w[0] || Math.abs(f.word.length - w.length) > 2) continue;
        const max = w.length >= 9 ? 2 : 1;
        if (f.word.length >= 5 && editDistance(w, f.word, max) <= max) { found.set(f.concept, `${f.word}~${w}`); }
      }
    }
  }
  return found;
}

let SINGLE: { word: string; concept: Concept }[] | null = null;
let EXACT: Set<string> | null = null;
const exactWords = () => (EXACT ??= new Set(forms().filter((f) => f.latin).flatMap((f) => f.text.trim().split(' '))));
const NO_FUZZY = new Set<Concept>(['yes', 'no', 'thanks', 'greeting', 'offtopic', 'past', 'now']);
function singleWordForms() {
  if (SINGLE) return SINGLE;
  SINGLE = forms().filter((f) => f.latin && !f.text.trim().includes(' ') && !NO_FUZZY.has(f.concept)).map((f) => ({ word: f.text.trim(), concept: f.concept }));
  return SINGLE;
}
/** Damerau–Levenshtein distance with an early exit above max. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

export const has = (c: Map<Concept, string> | Set<Concept>, ...any: Concept[]) => any.some((k) => c.has(k));

/** Query expansion: the message plus English words for every concept found (cross-language retrieval). */
export function expandQuery(text: string, cs = concepts(text)): string {
  const extra = [...cs.keys()].map((k) => EXPAND[k]).filter(Boolean);
  return extra.length ? `${text} ${extra.join(' ')}` : text;
}
