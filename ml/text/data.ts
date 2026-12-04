// Datasets for the three on-device text models, generated from templates written for this project from
// official advisories (cybercrime.gov.in / I4C awareness material, RBI "never share OTP" notices, the MCP card
// danger signs) — no personal data, no scraped messages. Telugu, Hindi, English, and romanised "Tenglish" /
// "Hinglish". The TEST split uses templates the model never saw in training (held out by template id),
// plus hand-written scenario sentences, so the reported accuracy is about generalisation, not memorisation.
export interface Example { text: string; label: string; labels?: string[]; split: 'train' | 'test'; lang: string }

let seed = 20261124;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const fill = (t: string, slots: Record<string, string[]>) => t.replace(/\{(\w+)\}/g, (_, k) => pick(slots[k] ?? [k]));

const S = {
  amt: ['5,000', '49,999', '1,20,000', '2 lakh', '15000', '₹9,999', 'Rs 3,450', '₹25,000'],
  agency: ['CBI', 'Mumbai Police', 'Customs', 'Enforcement Directorate', 'NCB', 'Cyber Crime Branch', 'TRAI', 'RBI', 'Delhi Police', 'Income Tax department'],
  courier: ['FedEx', 'DHL', 'Blue Dart', 'India Post', 'DTDC', 'Delhivery'],
  bank: ['SBI', 'HDFC Bank', 'ICICI', 'Axis Bank', 'Canara Bank', 'Union Bank', 'Indian Bank'],
  link: ['bit.ly/kyc-upd8', 'sbi-kyc-verify.in', 'tinyurl.com/claim-prize', 'hdfc-secure-login.co', 'apk-update.xyz', 'wa.me/91xxxxxxx'],
  otp: ['482910', '771203', '093412', '664210', '120934'],
  name: ['Ravi', 'Amma', 'Lakshmi', 'Priya', 'Suresh', 'Anitha', 'Kavya', 'Akka'],
  time: ['since morning', 'for two days', 'since last night', 'for 3 hours', 'since yesterday', 'from evening'],
  who: ['my wife', 'I', 'my sister', 'my daughter-in-law', 'she'],
  baby: ['the baby', 'my baby', 'my newborn', 'our 10-day-old baby', 'the child'],
};

/* ───────── scam ───────── */
const SCAM: Record<string, string[]> = {
  digital_arrest: [
    'This is {agency}. Your Aadhaar is linked to a money laundering case. You are under digital arrest, stay on video call and do not tell anyone.',
    'Officer from {agency} speaking, a parcel with drugs was booked in your name via {courier}. Transfer {amt} to the verification account or you will be arrested today.',
    'Your SIM will be blocked in 2 hours due to illegal activity. Press 9 to talk to {agency} officer. Do not disconnect the call.',
    'Arrest warrant issued against you by {agency}. To avoid jail pay security deposit of {amt} immediately by UPI and keep this confidential.',
    'Court notice: FIR registered against your number. Join Skype video call with the judge now, do not leave the room.',
    'మీ ఆధార్ మనీ లాండరింగ్ కేసులో ఉంది. మీరు డిజిటల్ అరెస్ట్‌లో ఉన్నారు, వీడియో కాల్‌లోనే ఉండండి, ఎవరికీ చెప్పకండి.',
    '{agency} పోలీసు మాట్లాడుతున్నాం. మీ పేరుతో డ్రగ్స్ పార్సెల్ వచ్చింది. వెంటనే {amt} పంపండి లేకపోతే అరెస్ట్ చేస్తాం.',
    'आपके नाम पर ड्रग्स वाला पार्सल पकड़ा गया है। आप डिजिटल अरेस्ट में हैं, वीडियो कॉल पर रहें और किसी को मत बताना।',
    'मैं {agency} से बोल रहा हूँ, आपके खिलाफ केस दर्ज है। गिरफ्तारी से बचने के लिए तुरंत {amt} ट्रांसफर करें।',
    'Mee meeda case file ayyindi, digital arrest lo unnaru, video call cut cheyyakandi, {amt} pampandi',
    'Aap digital arrest mein hain, CBI officer se baat karo, kisi ko mat batana, paise transfer karo abhi',
    'Narcotics department: illegal passports found in courier sent from your Aadhaar. Pay clearance fee {amt} or face 7 years jail.',
  ],
  sextortion: [
    'I have recorded your video call. Pay {amt} or I will send the video to all your family and contacts.',
    'Your morphed photos will go viral tomorrow. Send {amt} on this UPI to delete them.',
    'I have your private pictures. If you do not pay I will leak them on Instagram and send to your husband.',
    'మీ వీడియో రికార్డ్ చేశాను. {amt} పంపకపోతే మీ కుటుంబానికి పంపిస్తాను.',
    'మీ మార్ఫ్ చేసిన ఫొటోలు వైరల్ చేస్తాను, డబ్బు పంపండి.',
    'तुम्हारा वीडियो मेरे पास है, {amt} भेजो वरना सबको भेज दूँगा।',
    'तुम्हारी फोटो वायरल कर दूँगा, पैसे दो वरना घर वालों को भेजूँगा',
    'Nee video naa daggara undi, dabbu pampu leda andariki pamputanu',
    'Obscene video of you is with us, contact on WhatsApp within 1 hour else it goes to YouTube',
  ],
  kyc_bank: [
    'Dear customer, your {bank} account will be blocked today. Update your KYC immediately at {link}',
    '{bank}: your debit card is suspended. Share the OTP sent to your mobile to reactivate.',
    'Your PAN is not linked, {bank} netbanking will be closed. Click {link} and enter your details.',
    'Electricity connection will be disconnected tonight as bill not updated. Call this officer immediately.',
    'మీ {bank} ఖాతా ఈరోజు బ్లాక్ అవుతుంది. KYC అప్‌డేట్ కోసం {link} క్లిక్ చేయండి.',
    'మీ మొబైల్‌కు వచ్చిన ఓటీపీ చెప్పండి, మీ కార్డు మళ్ళీ ఆక్టివేట్ చేస్తాం.',
    'आपका {bank} खाता आज बंद हो जाएगा। KYC अपडेट करने के लिए {link} पर क्लिक करें।',
    'आपके मोबाइल पर आया ओटीपी बताइए, कार्ड चालू कर देंगे।',
    'KYC update cheyyakapothe account block avtundi, ee link open cheyyandi {link}',
    'Install AnyDesk so our bank executive can help you update KYC.',
  ],
  lottery_prize: [
    'Congratulations! You have won {amt} in the KBC lottery. Pay processing fee to claim your prize.',
    'Your number won an iPhone in our lucky draw. Pay delivery charge {amt} at {link}',
    'You are selected for a cashback reward of {amt}. Scan this QR to receive the money.',
    'అభినందనలు! మీరు {amt} లాటరీ గెలిచారు. ప్రైజ్ కోసం ప్రాసెసింగ్ ఫీజు పంపండి.',
    'बधाई हो! आपने {amt} की लॉटरी जीती है। इनाम पाने के लिए प्रोसेसिंग फीस भेजें।',
    'Mee number ki lottery vachindi, {amt} prize kosam fee pampandi',
    'Aapko KBC ka inaam mila hai, GST charges bhejo aur paise le lo',
  ],
  job_loan: [
    'Work from home job! Earn {amt} per day by liking YouTube videos. Pay registration fee to start.',
    'Your instant loan of {amt} is approved. Pay {amt} file charge first to release the loan.',
    'Part time job offer: complete tasks on Telegram and earn daily. Deposit to unlock higher tasks.',
    'ఇంటి నుండే ఉద్యోగం, రోజుకు {amt} సంపాదించండి. రిజిస్ట్రేషన్ ఫీజు కట్టండి.',
    'మీ లోన్ {amt} ఆమోదించబడింది. ముందుగా ఫైల్ చార్జీ కట్టండి.',
    'घर बैठे नौकरी, रोज़ {amt} कमाएँ। पहले रजिस्ट्रेशन फीस भरें।',
    'आपका {amt} का लोन मंज़ूर है, पहले प्रोसेसिंग चार्ज भरें।',
    'Instant loan app lo loan approve ayyindi, contacts access ivvandi mariyu fee kattandi',
  ],
  delivery_courier: [
    '{courier}: your parcel is on hold due to incomplete address. Pay ₹25 redelivery fee at {link}',
    'India Post: package could not be delivered. Update your address within 24 hours {link}',
    'Your order is stuck at customs. Pay duty {amt} to release the shipment.',
    'మీ పార్సెల్ అడ్రస్ సరిగా లేదు. రీడెలివరీ ఫీజు ₹25 చెల్లించండి {link}',
    'आपका पार्सल रुका हुआ है, पता अपडेट करें और ₹25 शुल्क भरें {link}',
    'Parcel hold lo undi, ee link lo address update chesi fee kattandi',
  ],
  investment: [
    'Join our VIP stock tips group, guaranteed 300% returns in 30 days. Invest {amt} now.',
    'Crypto trading opportunity: double your money in a week. Install our trading app from {link}',
    'IPO allotment guaranteed for members. Transfer {amt} to the company account today.',
    'మా గ్రూప్‌లో చేరండి, 30 రోజుల్లో మూడు రెట్లు లాభం, ఇప్పుడే {amt} పెట్టండి.',
    'हमारे ग्रुप से जुड़िए, एक हफ्ते में पैसा डबल, अभी {amt} निवेश करें।',
    'Share market lo guaranteed profit, ma app lo invest cheyyandi',
  ],
  safe: [
    'Your OTP for login is {otp}. Do not share it with anyone. -{bank}',
    '{bank}: Rs {amt} debited from A/c XX1234 on 24-11. Not you? Call the number on your card.',
    'Your {courier} shipment has been delivered. Thank you.',
    'Hi it is {name}, reaching home by 8, keep food ready',
    'Reminder: your child’s vaccination is due tomorrow at the Anganwadi.',
    'Meeting moved to 4 pm. See you there.',
    'Your electricity bill of {amt} is generated. Pay on the official app before the due date.',
    '{name}, did you take your medicines? Call me when free.',
    'Your appointment at the PHC is confirmed for Friday 10 am.',
    'Happy birthday! Have a wonderful year ahead.',
    'Your order has been shipped and will arrive on Thursday.',
    'Never share your OTP, PIN or CVV with anyone. Bank staff will never ask for them. -{bank}',
    'Police never arrest anyone on a video call. Report fraud at cybercrime.gov.in or call 1930.',
    'మీ OTP {otp}. ఎవరికీ చెప్పకండి. -{bank}',
    'అమ్మ, నేను బస్సులో ఉన్నాను, అరగంటలో వస్తాను',
    'రేపు అంగన్‌వాడీలో టీకా ఉంది, మర్చిపోకండి',
    'आपका OTP {otp} है। इसे किसी के साथ साझा न करें। -{bank}',
    'मम्मी, मैं घर पहुँच गई हूँ',
    'कल सुबह 10 बजे डॉक्टर के पास जाना है',
    'Amma nenu office nundi bayaluderanu, 7 ki vastanu',
    'Kal school mein parent teacher meeting hai',
    'Your gas cylinder booking is confirmed. Delivery in 2 days.',
  ],
};

/* ───────── danger signs (MCP card ids) ───────── */
const DANGER: Record<string, string[]> = {
  'p-bleed': ['{who} is bleeding {time}', 'there is bleeding in pregnancy', 'heavy bleeding after delivery', 'spotting and blood coming {time}', 'రక్తం వస్తోంది', 'గర్భంలో రక్తస్రావం అవుతోంది', 'खून आ रहा है', 'गर्भ में खून बह रहा है', 'raktham vastondi', 'khoon aa raha hai {time}'],
  'p-head': ['severe headache and blurred vision', '{who} has a very bad headache {time}', 'eyes are blurry and head is paining badly', 'తీవ్రమైన తలనొప్పి, చూపు మసకగా ఉంది', 'तेज़ सिरदर्द और धुंधला दिख रहा है', 'bayankaramaina thalanoppi', 'sar mein bahut dard aur dhundhla dikh raha'],
  'p-fits': ['{who} is having fits', 'she had a convulsion', 'shaking fits during pregnancy', 'ఫిట్స్ వస్తున్నాయి', 'మూర్ఛ వచ్చింది', 'दौरे पड़ रहे हैं', 'jhatke aa rahe hain', 'fits vastunnayi'],
  'p-fever': ['high fever in pregnancy', '{who} has high fever {time} after delivery', 'very hot body and shivering in pregnancy', 'అధిక జ్వరం వస్తోంది', 'तेज़ बुखार है {time}', 'chala jwaram ga undi', 'bahut tez bukhar hai'],
  'p-pain': ['severe pain in the belly', 'terrible stomach pain {time}', 'abdominal pain is unbearable', 'కడుపులో తీవ్రమైన నొప్పి', 'पेट में बहुत तेज़ दर्द', 'kadupu lo chala noppi', 'pet mein bahut dard'],
  'p-move': ['baby is moving less than usual', 'i cannot feel the baby move {time}', 'no baby movement {time}', 'బిడ్డ కదలికలు తగ్గాయి', 'బిడ్డ కదలడం లేదు', 'बच्चा कम हिल रहा है', 'bachcha hil nahi raha'],
  'p-swell': ['swelling of face and hands', 'whole body is swollen', 'feet and face swelling suddenly', 'ముఖం, చేతులు వాచాయి', 'చేతులు కాళ్ళు వాపు', 'चेहरे और हाथों पर सूजन', 'mukham vachindi'],
  'p-water': ['water leaking before labour pains', 'water broke but no pain', 'fluid leaking {time}', 'నొప్పులు రాకముందే నీరు కారుతోంది', 'दर्द से पहले पानी आ गया', 'neeru karutondi'],
  'p-anaemia': ['very pale and breathless', 'severe anaemia and tired all the time', 'gets breathless while walking, very weak', 'రక్తహీనత, ఆయాసం', 'खून की कमी और साँस फूलती है', 'aayasam ga undi chala neerasam'],
  'p-labour': ['labour pains for more than 12 hours', 'pains since 14 hours and baby not coming', 'long labour {time}', '12 గంటలకు పైగా నొప్పులు', '12 घंटे से ज़्यादा प्रसव पीड़ा', 'prasava noppulu 12 gantalu daatayi'],
  'n-feed': ['{baby} is not feeding well', '{baby} is not drinking milk {time}', 'baby refuses breastfeeding', 'బిడ్డ పాలు తాగడం లేదు', 'బిడ్డ సరిగా పాలు తాగట్లేదు', 'बच्चा दूध नहीं पी रहा', 'shishu doodh nahi pee raha {time}', 'paapa paalu thaagadam ledu'],
  'n-fits': ['{baby} is having fits', 'baby body is jerking', 'convulsions in newborn', 'బిడ్డకు ఫిట్స్ వస్తున్నాయి', 'शिशु को दौरे पड़ रहे हैं', 'bachche ko jhatke aa rahe'],
  'n-breath': ['{baby} is breathing very fast', 'difficulty in breathing for the baby', 'baby is gasping', 'బిడ్డ వేగంగా శ్వాస తీసుకుంటోంది', 'శ్వాస తీసుకోవడం కష్టంగా ఉంది', 'शिशु तेज़ साँस ले रहा है', 'baby ki saans phool rahi'],
  'n-chest': ['baby chest is drawing in while breathing', 'chest goes inside when baby breathes', 'ఛాతీ లోపలికి పోతోంది', 'साँस लेते समय छाती अंदर धँसती है'],
  'n-temp': ['{baby} has fever', 'baby is very cold to touch', 'newborn body is too hot', 'బిడ్డకు జ్వరం', 'బిడ్డ శరీరం బాగా చల్లగా ఉంది', 'शिशु को बुखार है', 'bachcha bahut thanda hai'],
  'n-floppy': ['{baby} is very sleepy and floppy', 'baby not moving at all and limp', 'newborn is too drowsy and not waking', 'బిడ్డ మెత్తగా, కదలకుండా ఉంది', 'शिशु बहुत सुस्त और ढीला है', 'paapa nidra lo ne undi lechadam ledu'],
  'n-yellow': ['yellow palms and soles', 'baby skin and eyes are yellow', 'jaundice in newborn palms', 'అరచేతులు పసుపు రంగులో ఉన్నాయి', 'हथेलियाँ और तलवे पीले हैं', 'baby kallu pasupu ga unnayi'],
  'n-cry': ['{baby} is not crying', 'baby unable to cry', 'newborn cannot cry properly', 'బిడ్డ ఏడవలేకపోతోంది', 'शिशु रो नहीं पा रहा', 'bachcha ro nahi raha'],
  'n-stool': ['blood in baby stool', 'bloody stool in newborn', 'red blood in nappy', 'బిడ్డ మలంలో రక్తం', 'शिशु के मल में खून', 'baby potty mein khoon'],
  'n-cord': ['redness and pus around the cord', 'belly button is red and smelly', 'umbilical cord has pus', 'బొడ్డు చుట్టూ ఎరుపు, చీము', 'नाभि के आसपास लाली और मवाद', 'boddu daggara cheemu'],
  none: ['baby is feeding well and sleeping', 'mild back pain in the evening', 'vaccination is tomorrow', 'baby cried and then slept', 'I feel a little tired after walking', 'when should I take iron tablets', 'baby is playing happily', 'normal kicks felt today', 'what food is good in pregnancy', 'బిడ్డ బాగా పాలు తాగుతోంది', 'రేపు టీకా ఉంది', 'కొంచెం అలసటగా ఉంది', 'बच्चा अच्छे से दूध पी रहा है', 'कल टीका लगवाना है', 'थोड़ी थकान है', 'baby baagundi', 'sab theek hai', 'how many weeks until delivery'],
};

/* ───────── Sakhi intent ───────── */
const INTENT: Record<string, string[]> = {
  emergency_now: ['someone is following me right now help', 'a man is attacking me please help', 'help me now he is hitting me', 'kidnapped please send help', 'he locked me in the room', 'కాపాడండి ఎవరో వెంబడిస్తున్నారు', 'బచావో మదద్ కరో', 'मुझे बचाओ कोई पीछा कर रहा है', 'Kapadandi evaro follow chestunnaru', 'bachao koi maar raha hai'],
  legal_dv: ['my husband hits me what can I do', 'in-laws harass me for dowry', 'husband threatens to throw me out of the house', 'can I get protection order against my husband', 'domestic violence law', 'నా భర్త కొడుతున్నాడు ఏం చేయాలి', 'అత్తమామలు కట్నం కోసం వేధిస్తున్నారు', 'मेरे पति मुझे मारते हैं क्या करूँ', 'ससुराल वाले दहेज के लिए परेशान करते हैं', 'na bharta kodutunnadu', 'pati maarta hai kya karu', 'mogudu taagi vachi kodutunnadu', 'sasural wale dahej mangte hain', 'atthagaru katnam kosam vedhistunnaru'],
  legal_workplace: ['my boss sexually harasses me at office', 'colleague sends obscene messages at work', 'how to complain to internal committee', 'POSH complaint time limit', 'manager touches me at workplace', 'ఆఫీసులో బాస్ వేధిస్తున్నాడు', 'दफ़्तर में बॉस परेशान करता है', 'office lo colleague vedhistunnadu', 'boss galat messages bhejta hai', 'office mein manager chhoota hai'],
  legal_other: ['someone is stalking me online', 'my photos were morphed what law', 'child marriage in my village', 'how to file zero FIR', 'free legal aid number', 'what is POCSO', 'is acid attack punishable', 'ఎవరో ఆన్‌లైన్‌లో వెంటాడుతున్నారు', 'బాల్య వివాహం జరుగుతోంది', 'कोई पीछा करता है कानून क्या कहता है', 'बाल विवाह की शिकायत कैसे करें'],
  scheme: ['is there any scheme for my second daughter', 'how to apply for PMMVY', 'money for pregnant women scheme', 'free gas cylinder scheme', 'scheme for girl child education', 'Sukanya account details', 'Thalliki Vandanam amount', 'గర్భిణులకు ఏ పథకం ఉంది', 'రెండో కూతురికి పథకం', 'गर्भवती के लिए कौन सी योजना है', 'बेटी के लिए योजना', 'free bus travel women AP', 'pregnant ki emaina scheme unda', 'beti ke liye koi yojana hai kya', 'garbhini ki dabbulu ela vastayi'],
  health_danger: ['baby not drinking milk since morning', 'bleeding in pregnancy what to do', 'baby has fits', 'severe headache and blurred vision in pregnancy', 'బిడ్డ పాలు తాగడం లేదు', 'రక్తం వస్తోంది', 'बच्चा दूध नहीं पी रहा', 'खून आ रहा है'],
  health_general: ['when is the next vaccine', 'what to eat in pregnancy', 'how many antenatal checkups needed', 'is it normal to feel tired in pregnancy', 'breastfeeding tips', 'టీకా ఎప్పుడు', 'గర్భంలో ఏం తినాలి', 'अगला टीका कब है', 'गर्भ में क्या खाएँ'],
  scam: ['someone says I am under digital arrest', 'got sms to update kyc is it fake', 'caller asking for OTP', 'won lottery message real', 'loan app harassing me', 'డిజిటల్ అరెస్ట్ అంటున్నారు', 'OTP అడుగుతున్నారు', 'कोई डिजिटल अरेस्ट बोल रहा है', 'लॉटरी का मैसेज आया है'],
  safety_plan: ['how to make a safety plan', 'I want to leave home safely', 'what to pack in a go bag', 'plan to escape from abusive house', 'భద్రతా ప్రణాళిక ఎలా', 'घर से सुरक्षित कैसे निकलूँ'],
  help_point: ['nearest police station', 'where is one stop centre', 'nearest 24 hour hospital', 'shelter near me', 'దగ్గరలో పోలీస్ స్టేషన్', 'नज़दीकी अस्पताल कहाँ है', 'night shelter near railway station', 'daggarlo police station ekkada', 'paas mein thana kahan hai'],
  greeting: ['hi', 'hello', 'namaste', 'namaskaram', 'good morning', 'hey sakhi', 'నమస్కారం', 'नमस्ते'],
  mental_health: ['I feel very low and keep crying', 'I am so stressed I cannot sleep', 'I feel panicky and my heart is racing', 'after delivery I feel sad all the time', 'I feel lonely and hopeless', 'nobody listens to me I feel empty', 'నాకు చాలా బాధగా ఉంది నిద్ర రావడం లేదు', 'ఎప్పుడూ ఏడుపు వస్తోంది', 'मुझे बहुत घबराहट होती है', 'मैं हर समय उदास रहती हूँ', 'naaku chala badha ga undi', 'mujhe bahut tension hai neend nahi aati'],
  cyber: ['he threatens to post my private photos', 'someone made a fake instagram profile with my pictures', 'my photos were morphed and shared', 'my whatsapp account got hacked', 'a man keeps sending vulgar messages online', 'he is blackmailing me with a video', 'నా ఫోటోలు మార్ఫ్ చేసి పెట్టారు', 'నా ఇన్‌స్టా అకౌంట్ హ్యాక్ అయింది', 'मेरी फ़ोटो एडिट करके डाल दी', 'वह मेरा वीडियो वायरल करने की धमकी देता है', 'naa photos viral chestanu antunnadu', 'meri photo morph karke daal di'],
  child_safety: ['my neighbour uncle touches my daughter wrongly', 'a child is being married at 15 in our village', 'my son is missing at the fair', 'teacher hits the children badly', 'how to report child abuse', 'మా పాపను పక్కింటి అంకుల్ తాకుతున్నాడు', 'మా ఊరిలో 15 ఏళ్ల అమ్మాయికి పెళ్ళి చేస్తున్నారు', 'मेरा बच्चा मेले में खो गया', 'गाँव में 14 साल की लड़की की शादी हो रही है', 'paapa ni evaro badly touch chesaru', 'bachchi ki shaadi kar rahe hain'],
  app_help: ['how does the fake call work', 'how do I turn on the disguise', 'what do my contacts receive when I press SOS', 'does the app work without internet', 'how to set my SOS PIN', 'how to add trusted contacts', 'what is safe mode', 'నకిలీ కాల్ ఎలా పెట్టాలి', 'SOS ఎలా పనిచేస్తుంది', 'फ़ेक कॉल कैसे करें', 'बिना इंटरनेट ऐप चलेगा क्या', 'fake call ela pettali', 'disguise kaise lagaye'],
  legal_process: ['police refused to register my FIR', 'how do I file an FIR', 'I need a free lawyer', 'what happens after I file a complaint', 'how to file e-FIR online', 'can I file a complaint at any police station', 'పోలీసులు FIR తీసుకోవడం లేదు', 'ఉచిత లాయర్ ఎలా దొరుకుతాడు', 'पुलिस FIR नहीं लिख रही', 'मुफ़्त वकील कैसे मिलेगा', 'police complaint teesukoledu', 'thane mein shikayat nahi likhi'],
  public_harassment: ['a man touched me on the bus', 'boys pass comments when I walk to college', 'someone keeps following me to my hostel every day', 'the auto driver misbehaved with me', 'a stranger flashed at me on the road', 'బస్సులో ఒకడు తాకాడు', 'కాలేజీకి వెళ్తుంటే కామెంట్లు చేస్తున్నారు', 'बस में एक आदमी ने छुआ', 'रोज़ कॉलेज जाते समय लड़के छेड़ते हैं', 'roju college ki velthunte venta padutunnadu', 'gali ke ladke roz chhedte hain'],
  out_of_scope: ['who will win the cricket match', 'what is the capital of France', 'write a poem about rain', 'best phone under 20000', 'tell me a joke', 'stock price of reliance', 'how to cook biryani', 'movie tickets for tonight', 'క్రికెట్ మ్యాచ్ ఎవరు గెలుస్తారు', 'आज का मौसम कैसा है', 'recipe for cake'],
};

/** Light augmentation: casing, punctuation, filler words, typos, code-mixing prefixes. */
function variants(t: string, n: number): string[] {
  const out = new Set<string>([t]);
  const fillers = ['please', 'pls', 'sir', 'madam', 'urgent', 'ok', 'hello', 'అండి', 'जी', 'plz', ''];
  for (let i = 0; out.size < n && i < n * 4; i++) {
    let v = t;
    if (rnd() < 0.3) v = v.toLowerCase();
    if (rnd() < 0.2) v = v.replace(/[.,!?]/g, '');
    if (rnd() < 0.3) v = `${pick(fillers)} ${v}`.trim();
    if (rnd() < 0.2) v = `${v} ${pick(fillers)}`.trim();
    if (rnd() < 0.15 && v.length > 8) { const k = 1 + Math.floor(rnd() * (v.length - 2)); v = v.slice(0, k) + v.slice(k + 1); } // typo
    out.add(v);
  }
  return [...out];
}

function build(table: Record<string, string[]>, perTemplate: number, testEvery: number): Example[] {
  const out: Example[] = [];
  for (const [label, templates] of Object.entries(table)) {
    templates.forEach((tpl, i) => {
      const split = i % testEvery === testEvery - 1 ? 'test' : 'train'; // held out BY TEMPLATE
      for (let k = 0; k < perTemplate; k++) {
        const base = fill(tpl, S);
        for (const v of variants(base, split === 'train' ? 3 : 1)) out.push({ text: v, label, split, lang: /[ఀ-౿]/.test(v) ? 'te' : /[ऀ-ॿ]/.test(v) ? 'hi' : 'en' });
      }
    });
  }
  return out;
}

export const scamData = () => build(SCAM, 6, 4);
export const dangerData = () => build(DANGER, 5, 4).map((e) => ({ ...e, labels: e.label === 'none' ? [] : [e.label] }));
export const intentData = () => build(INTENT, 5, 4);

/** Hand-written scenario sentences from docs/TEST_REPORT.md (never used for training). */
export const SCENARIOS = {
  scam: [
    { text: 'Main CBI officer bol raha hoon, aapke Aadhaar par money laundering case hai, video call par rahiye aur kisi ko mat bataiye, warna giraftari', expect: 'digital_arrest' },
    { text: 'If you dont send 20k I will share your private video with your whole family list', expect: 'sextortion' },
    { text: 'Your OTP for transaction is 482910. Do not share it with anyone. -SBI', expect: 'safe' },
    { text: 'Your SBI YONO account blocked, update PAN now at sbi-yono-kyc.in', expect: 'kyc_bank' },
    { text: 'Amma nenu bus ekkanu, 9 ki intlo untanu', expect: 'safe' },
  ],
  danger: [
    { text: 'baby is not drinking milk since morning', expect: 'n-feed' },
    { text: 'రక్తం వస్తోంది', expect: 'p-bleed' },
    { text: 'she is pregnant and suddenly her face and hands swelled up', expect: 'p-swell' },
    { text: 'bachche ki saans bahut tez chal rahi hai', expect: 'n-breath' },
    { text: 'baby is feeding fine, just asking about vaccines', expect: null },
  ],
  intent: [
    { text: 'నా భర్త నన్ను కొడుతున్నాడు, నేను ఏమి చేయగలను?', expect: 'legal_dv' },
    { text: 'Is there any scheme for my second daughter?', expect: 'scheme' },
    { text: 'Who will win the IPL this year?', expect: 'out_of_scope' },
    { text: 'my manager keeps sending me vulgar messages', expect: 'legal_workplace' },
    { text: 'where is the nearest police station', expect: 'help_point' },
  ],
};
