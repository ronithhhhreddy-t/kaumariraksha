// Everyday talk: the things people say to a friend that are not a safety, law, health or scheme question.
// Runs on the phone, no model and no internet. Each entry is a pattern in English, Telugu (both scripts) and
// Hindi (both scripts) plus a few replies; replies rotate so she does not hear the same sentence twice in a row.
// It is only asked after the danger rules and the safety filters have said "nothing wrong here" (see brain.ts).
import type { Lang } from './lang.ts';

export type EverydayKind =
  | 'stop' | 'change_topic' | 'how_are_you' | 'your_name' | 'what_can_you_do' | 'joke' | 'bored' | 'time' | 'date' | 'weather' | 'math'
  | 'good_night' | 'good_morning' | 'good_news' | 'nervous' | 'bad_day' | 'tired' | 'hungry' | 'kind_words' | 'just_talk' | 'my_day' | 'confidence' | 'live_info' | 'listening' | 'lost' | 'lost_phone' | 'lost_job' | 'lost_thing' | 'cook' | 'sleep' | 'salary' | 'song';
type L3 = Record<Lang, string[]>;
const HEALTH_WORDS = /\b(baby|infant|newborn|child|pregnan\w*|medicine|fever|pain|diabet\w*|sugar patient)\b|(బిడ్డ|పాప|బాబు|పిల్ల|గర్భ|మందు|జ్వరం|నొప్పి|షుగర్|बच्च|शिशु|गर्भ|दवा|बुखार|दर्द|शुगर)/i;
interface Entry { kind: EverydayKind; re: RegExp; say: L3 | ((t: string, lang: Lang, now: Date) => string | null) }

const TIME_LOCALE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

/** "25 times 4", "12 + 30", "100 ని 4 తో భాగిస్తే" is not attempted: only a plain two-number sum. */
function sum(t: string, lang: Lang): string | null {
  const m = t.toLowerCase().match(/(-?\d+(?:\.\d+)?)\s*(\+|plus|and|-|minus|×|x|\*|times|into|multiplied by|÷|\/|divided by)\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const a = Number(m[1]); const b = Number(m[3]); const op = m[2];
  const v = /\+|plus|and/.test(op) ? a + b : /^-$|minus/.test(op) ? a - b : /÷|\/|divided/.test(op) ? (b === 0 ? NaN : a / b) : a * b;
  if (!Number.isFinite(v)) return { en: "You can't divide by zero.", te: 'సున్నాతో భాగించలేం.', hi: 'शून्य से भाग नहीं दे सकते।' }[lang];
  const n = String(Math.round(v * 100) / 100);
  return { en: `That's ${n}.`, te: `అది ${n}.`, hi: `यह ${n} होता है।` }[lang];
}

// Order matters: the first match wins.
const ENTRIES: Entry[] = [
  // "what should I do?" with nothing said before it (brain.ts skips this one when there is a topic to answer about)
  { kind: 'lost', re: /^\s*((so|ok(ay)?|now|then|sakhi)[, ]+)*what (should|can|do|shall) i do( now)?\s*[?.!]*\s*$|^\s*(nenu )?(ippudu )?(em|emi|yem) (cheyali|cheyyali)\s*[?.!]*\s*$|^\s*(ab |main )*kya kar(u|un|oon)\s*[?.!]*\s*$|^\s*(నేను )?(ఇప్పుడు )?(ఏం|ఏమి) చే(యాలి|య్యాలి)\s*[?.!]*\s*$|^\s*((अब|मैं) )*क्या कर(ूँ|ूं)\s*[?.!]*\s*$/i, say: {
    en: ['Tell me what happened, and we will work it out together. If you feel unsafe right now, just say help.', "I'm listening. What is going on? If you are in danger, say help."],
    te: ['ఏం జరిగిందో చెప్పండి, కలిసి ఆలోచిద్దాం. ఇప్పుడు ప్రమాదంగా అనిపిస్తే సహాయం అని చెప్పండి.', 'నేను వింటున్నాను. ఏమైంది?'],
    hi: ['क्या हुआ, बताइए। हम मिलकर सोचेंगे। अगर अभी ख़तरा लग रहा है तो बस मदद कहिए।', 'मैं सुन रही हूँ। क्या हुआ?'] } },
  { kind: 'change_topic', re: /\b(something else|another topic|different topic|change (the )?(topic|subject)|talk about other|other things?|vere (vishayam|topic)|kuch aur|koi aur baat|topic badlo)\b|(వేరే (విషయం|మాట|టాపిక్)|ఇంకో విషయం|కొత్త విషయం|कुछ और बात|कोई और बात|दूसरी बात|विषय बदल|टॉपिक बदल)/i, say: {
    en: ["Sure, let's leave that. What would you like to talk about?", 'Of course. New topic, you choose.'],
    te: ['సరే, అది వదిలేద్దాం. దేని గురించి మాట్లాడదాం?', 'తప్పకుండా. ఇప్పుడు మీరే చెప్పండి, ఏం మాట్లాడదాం?'],
    hi: ['ठीक है, वह छोड़ते हैं। आप किस बारे में बात करना चाहेंगी?', 'बिल्कुल। नई बात, आप बताइए।'] } },
  { kind: 'stop', re: /^\s*(ok(ay)?[, ]+)?(stop( it)?|leave it|never ?mind|forget it|cancel( it)?|that'?s enough|enough|not now|chalu|vaddu|vadileyi|rehne do|chhodo|bas)\s*(please|sakhi|now)?[.!]*\s*$|^\s*(ఆపు|ఆపండి|వదిలేయి|వదిలేయండి|చాలు|వద్దు|ఇప్పుడు వద్దు|रुको|रुकिए|छोड़ो|छोड़िए|रहने दो|रहने दीजिए|बस)[.!।]*\s*$/i, say: {
    en: ["Okay, I've stopped. I'm here if you want anything.", 'Alright, we can leave it there.'],
    te: ['సరే, ఆపేశాను. ఏమైనా కావాలంటే నేను ఇక్కడే ఉన్నాను.', 'సరే, దాన్ని అక్కడితో వదిలేద్దాం.'],
    hi: ['ठीक है, रोक दिया। कुछ चाहिए हो तो मैं यहीं हूँ।', 'अच्छा, इसे यहीं छोड़ते हैं।'] } },
  { kind: 'how_are_you', re: /\b(how are (you|u)|how r u|how('?s| is) it going|how do you do|what'?s up|how was your day|ela unn?a+vu?|ela unn?a+ru|baagunn?a+va|bagunnava|kais[ie] (ho|hai|hain)|kya haal)\b|(ఎలా ఉన్నా|ఎట్లా ఉన్నా|బాగున్నా(వా|రా)|कैसी हो|कैसे हो|कैसी हैं|कैसे हैं|क्या हाल)/i, say: {
    en: ["I'm doing well, thanks for asking. How are you today?", "All good here. And you, how's your day going?"],
    te: ['నేను బాగున్నాను, అడిగినందుకు థాంక్స్. మీరు ఎలా ఉన్నారు?', 'నేను బాగానే ఉన్నాను. మీ రోజు ఎలా గడుస్తోంది?'],
    hi: ['मैं ठीक हूँ, पूछने के लिए शुक्रिया। आप कैसी हैं?', 'यहाँ सब बढ़िया है। आपका दिन कैसा जा रहा है?'] } },
  { kind: 'your_name', re: /\b(what('?s| is) your name|your name please|nee? peru|mee? peru|tumhara naam|aapka naam)\b|((నీ|మీ) పేరు|(तुम्हारा|आपका|तेरा) नाम)/i, say: {
    en: ["I'm Sakhi. It means a friend.", 'Sakhi. Call me any time.'], te: ['నా పేరు సఖి. అంటే స్నేహితురాలు.', 'సఖి. ఎప్పుడైనా పిలవండి.'], hi: ['मेरा नाम सखी है, यानी सहेली।', 'सखी। जब चाहें बुला लीजिए।'] } },
  { kind: 'what_can_you_do', re: /\b(what (can|do) you do|how can you help|what all can you|what do you know|em cheyagala?vu|kya kar sakti)\b|(ఏం చేయగల|ఏమి చేయగల|నువ్వు ఏం చేస్తా|क्या कर सकती|क्या क्या कर|कैसे मदद कर)/i, say: {
    en: ['I can start an SOS, talk with you, explain your rights, help with health and pregnancy questions, find schemes, write a complaint, and show the nearest help. Most of it works without internet.'],
    te: ['నేను SOS మొదలుపెట్టగలను, మీతో మాట్లాడగలను, మీ హక్కులు వివరించగలను, ఆరోగ్యం, గర్భం, పథకాల గురించి చెప్పగలను, ఫిర్యాదు రాయగలను, దగ్గర్లోని సహాయం చూపించగలను. చాలావరకు ఇంటర్నెట్ లేకుండానే పనిచేస్తుంది.'],
    hi: ['मैं SOS शुरू कर सकती हूँ, आपसे बात कर सकती हूँ, आपके अधिकार समझा सकती हूँ, सेहत, गर्भावस्था और योजनाओं के बारे में बता सकती हूँ, शिकायत लिख सकती हूँ और पास की मदद दिखा सकती हूँ। ज़्यादातर काम बिना इंटरनेट के होता है।'] } },
  { kind: 'lost_phone', re: /\b(lost|stole|stolen|snatched|missing|can'?t find)\b.{0,15}\b(phone|mobile|sim)\b|\b(phone|mobile|sim)\b.{0,15}\b(is |got |was )?(lost|stolen|missing|snatched|poyindi|kho gaya)\b|(ఫోన్ (పోయింది|పోగొట్టుకున్నా)|फ़?ोन (खो|चोरी))/i, say: {
    en: ["I'm sorry, that's stressful. Ring it from another phone first. Then ask your mobile company to block the SIM, ask your bank to stop UPI, and block the handset on the government's Sanchar Saathi website after a police report."],
    te: ['అయ్యో, ఇబ్బందే. ముందు వేరే ఫోన్ నుంచి రింగ్ చేయండి. తర్వాత SIM బ్లాక్ చేయమని మొబైల్ కంపెనీకి, UPI ఆపమని బ్యాంకుకి చెప్పండి. పోలీసు ఫిర్యాదు తర్వాత ప్రభుత్వ సంచార్ సాథీ సైట్‌లో ఫోన్‌ను బ్లాక్ చేయవచ్చు.'],
    hi: ['ओह, यह परेशानी की बात है। पहले किसी और फ़ोन से घंटी दीजिए। फिर मोबाइल कंपनी से SIM बंद करवाइए, बैंक से UPI रुकवाइए, और पुलिस रिपोर्ट के बाद सरकार की संचार साथी साइट पर फ़ोन ब्लॉक कीजिए।'] } },
  { kind: 'lost_job', re: /\b(lost (my|the|his|her) job|got fired|laid off|no job now|job poyindi|naukri (chali gayi|chhoot gayi))\b|(ఉద్యోగం పోయింది|नौकरी (चली गई|छूट गई))/i, say: {
    en: ["I'm sorry. That's a hard day. Do you want to talk about it, or shall we look at schemes that could help for now?"],
    te: ['అయ్యో, బాధగా ఉంటుంది. దాని గురించి మాట్లాడాలా, లేక ఇప్పుడు ఉపయోగపడే పథకాలు చూద్దామా?'],
    hi: ['मुझे अफ़सोस है। यह मुश्किल दिन है। इस बारे में बात करें, या अभी काम आने वाली योजनाएँ देखें?'] } },
  { kind: 'lost_thing', re: /\b(i )?(lost|misplaced|can'?t find) my (purse|wallet|bag|keys?|card|glasses|book|umbrella|ring|chain)\b/i, say: {
    en: ['Oh no. When did you last have it? Start from there, and if a bank card was inside, ask your bank to block it now.'],
    te: ['అయ్యో. చివరిసారి ఎక్కడ చూశారు? అక్కడి నుంచి వెతకండి. బ్యాంకు కార్డు ఉంటే వెంటనే బ్లాక్ చేయించండి.'],
    hi: ['अरे। आख़िरी बार कहाँ देखा था? वहीं से ढूँढिए। अगर बैंक कार्ड था तो उसे तुरंत ब्लॉक करवाइए।'] } },
  { kind: 'joke', re: /\b(joke|make me laugh|something funny|navvinchu|chutkula|hasao)\b|(జోక్|నవ్వించు|चुटकुला|हँसाओ|हंसाओ|जोक)/i, say: {
    en: ['Why did the phone go to the doctor? It lost its contacts.', "My battery and my patience have one thing in common: both drop fast when someone says 'just five minutes'."],
    te: ['ఫోన్ డాక్టర్ దగ్గరికి ఎందుకు వెళ్ళింది? దాని కాంటాక్ట్స్ పోయాయట!', 'టీచర్: హోంవర్క్ ఏది? స్టూడెంట్: మేడమ్, పేరులోనే హోమ్ ఉంది కదా, అక్కడే ఉండిపోయింది!'],
    hi: ['फ़ोन डॉक्टर के पास क्यों गया? उसके कॉन्टैक्ट्स खो गए थे!', 'टीचर: होमवर्क कहाँ है? छात्रा: मैडम, नाम में ही होम है, तो घर पर ही रह गया!'] } },
  { kind: 'time', re: /\b(what time is it|what('?s| is) the time|time now|current time|time entha|kitne baje|time kya)\b|(టైమ్ ఎంత|సమయం ఎంత|ఎన్ని గంటలు|कितने बजे|समय क्या|टाइम क्या)/i, say: (_t, lang, now) => {
    const c = now.toLocaleTimeString(TIME_LOCALE[lang], { hour: 'numeric', minute: '2-digit' });
    return { en: `It's ${c}.`, te: `ఇప్పుడు ${c}.`, hi: `अभी ${c} हुए हैं।` }[lang]; } },
  { kind: 'date', re: /\b(what('?s| is) (the |today'?s )?(date|day)( today)?|which day is|what day is|today'?s date|aaj kya tarikh|ee roju date)\b|(ఈ ?రోజు (ఏ|ఏమి) ?(వారం|రోజు|తేదీ)|ఈ ?రోజు తేదీ|తేదీ ఎంత|आज (कौन सा दिन|क्या तारीख|कौन सी तारीख))/i, say: (_t, lang, now) => {
    const c = now.toLocaleDateString(TIME_LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long' });
    return { en: `It's ${c}.`, te: `ఈ రోజు ${c}.`, hi: `आज ${c} है।` }[lang]; } },
  { kind: 'math', re: /\d\s*(\+|plus|-|minus|×|x|\*|times|into|multiplied by|÷|\/|divided by)\s*\d/i, say: sum },
  { kind: 'weather', re: /\b(weather|will it rain|is it raining|temperature (today|outside)|mausam|vaathavaranam)\b|(వాతావరణం|వర్షం (వస్తుందా|పడుతుందా)|मौसम|बारिश होगी)/i, say: {
    en: ["I can't see the live weather, because I run on your phone without looking things up. If you're going out, carry water and tell someone your route."],
    te: ['నేను మీ ఫోన్‌లోనే పనిచేస్తాను, అందుకే లైవ్ వాతావరణం చూడలేను. బయటికి వెళ్తుంటే నీళ్ళు తీసుకెళ్ళండి, ఏ దారిలో వెళ్తున్నారో ఎవరికైనా చెప్పండి.'],
    hi: ['मैं आपके फ़ोन पर ही चलती हूँ, इसलिए अभी का मौसम नहीं देख सकती। बाहर जा रही हैं तो पानी साथ रखें और किसी को अपना रास्ता बता दें।'] } },
  { kind: 'live_info', re: /\b(today'?s news|latest news|news today|cricket score|match score|who won|share price|gold (rate|price)|petrol price)\b|(వార్తలు|స్కోర్ ఎంత|బంగారం ధర|समाचार|ख़बर|खबर|स्कोर क्या|सोने का भाव)/i, say: {
    en: ["I don't have live news or scores, because I don't look things up on the internet. I'd rather tell you that than guess."],
    te: ['నా దగ్గర లైవ్ వార్తలు, స్కోర్లు ఉండవు. ఊహించి చెప్పడం కన్నా నిజం చెప్పడం మంచిది కదా.'],
    hi: ['मेरे पास ताज़ा ख़बरें या स्कोर नहीं होते। अंदाज़ा लगाने से अच्छा है कि सच बता दूँ।'] } },
  { kind: 'good_night', re: /\b(good ?night|going to (sleep|bed)|gn|shubh ratri|subharatri)\b|(గుడ్ ?నైట్|శుభ ?రాత్రి|పడుకుంటా|शुभ रात्रि|गुड ?नाइट|सोने जा)/i, say: {
    en: ['Good night. Sleep well, and keep your phone within reach.'], te: ['గుడ్ నైట్. హాయిగా నిద్రపోండి, ఫోన్ చేతికి అందేలా పెట్టుకోండి.'], hi: ['शुभ रात्रि। आराम से सोइए, और फ़ोन पास में रखिए।'] } },
  { kind: 'good_morning', re: /\b(good (morning|afternoon)|shubhodayam|suprabhat)\b|(గుడ్ మార్నింగ్|శుభోదయం|सुप्रभात|गुड मॉर्निंग)/i, say: {
    en: ["Good morning! What's the plan for today?"], te: ['శుభోదయం! ఈ రోజు ప్లాన్ ఏమిటి?'], hi: ['सुप्रभात! आज का क्या प्लान है?'] } },
  { kind: 'good_news', re: /\b(good news|new job|got (the|a) job|got selected|got promoted|promotion|i passed|i won|got married|getting married|my birthday|so happy|very happy|i'?m happy|i am happy|santosham(ga)?|khush hoon|khush hu)\b|(సంతోషంగా ఉంది|ఉద్యోగం వచ్చింది|పాస్ అయ్యా|ఖుషీ|ఆనందంగా|खुश हूँ|ख़ुश हूँ|नौकरी (मिल|लग)|पास हो गई|जन्मदिन)/i, say: {
    en: ["That's wonderful, congratulations! Tell me more.", "I'm so happy for you! How are you celebrating?"],
    te: ['అబ్బ, చాలా బాగుంది! అభినందనలు! ఇంకా చెప్పండి.', 'మీ గురించి చాలా సంతోషంగా ఉంది! ఎలా సెలబ్రేట్ చేసుకుంటున్నారు?'],
    hi: ['अरे वाह, बहुत बढ़िया! बधाई हो! और बताइए।', 'आपके लिए बहुत खुशी हुई! कैसे मना रही हैं?'] } },
  { kind: 'nervous', re: /\b(nervous|exam|interview|tension (ga|undi|ho)|pareeksha|stage fear|presentation tomorrow)\b|(పరీక్ష|ఇంటర్వ్యూ|టెన్షన్|परीक्षा|इंटरव्यू|टेंशन|घबरा रही)/i, say: {
    en: ["Being nervous means you care about it. Pick the one part that worries you most and do just that for twenty minutes. What is it?", "You've got this. Breathe out slowly, sleep on time tonight, and keep your things ready. Want to talk it through?"],
    te: ['టెన్షన్ అంటే మీరు దాన్ని సీరియస్‌గా తీసుకుంటున్నారని అర్థం. ఎక్కువ భయపెడుతున్న ఒక్క భాగం తీసుకుని ఇరవై నిమిషాలు అదే చేయండి. ఏది అది?', 'మీరు చేయగలరు. నెమ్మదిగా ఊపిరి వదలండి, ఈ రాత్రి త్వరగా పడుకోండి. దాని గురించి మాట్లాడదామా?'],
    hi: ['घबराहट का मतलब है कि आपको उसकी परवाह है। जो हिस्सा सबसे ज़्यादा डराता है, बस वही बीस मिनट कीजिए। वह क्या है?', 'आप कर लेंगी। धीरे से साँस छोड़िए, आज समय पर सोइए। इस बारे में बात करें?'] } },
  { kind: 'confidence', re: /\b(be (more )?confident|confidence|self ?esteem|believe in myself|motivat\w*|dhairyam)\b|(ధైర్యం|ఆత్మవిశ్వాసం|आत्मविश्वास|हिम्मत|कॉन्फिडेंस)/i, say: {
    en: ['Start small: one thing today that you were putting off. Stand straight, speak a little slower, and say no once without explaining. Confidence comes after doing it, not before. Where do you want to feel more confident?'],
    te: ['చిన్నగా మొదలుపెట్టండి: వాయిదా వేస్తున్న ఒక్క పని ఈ రోజు చేయండి. నిటారుగా నిలబడండి, కొంచెం నెమ్మదిగా మాట్లాడండి, ఒక్కసారైనా వివరణ ఇవ్వకుండా "వద్దు" అని చెప్పండి. చేసిన తర్వాతే నమ్మకం వస్తుంది. ఎక్కడ ధైర్యంగా ఉండాలనుకుంటున్నారు?'],
    hi: ['छोटे से शुरू कीजिए: आज वह एक काम जो टाल रही थीं। सीधे खड़ी हों, थोड़ा धीरे बोलें, और एक बार बिना सफ़ाई दिए "नहीं" कहें। भरोसा करने के बाद आता है, पहले नहीं। आप कहाँ ज़्यादा आत्मविश्वास चाहती हैं?'] } },
  { kind: 'bad_day', re: /\b(fight with my (friend|sister|brother|mom|mother|dad|father|roommate)|bad day|worst day|upset|feeling low|not feeling good|mood (is )?off|mood baaledu)\b|(మూడ్ (బాలేదు|బాగాలేదు)|గొడవ (అయింది|పడ్డా)|బాలేదు నాకు|मूड (ख़राब|खराब|ऑफ)|झगड़ा हो गया|दिन ख़राब|दिन खराब)/i, say: {
    en: ["I'm sorry, that's a heavy feeling to carry around. What happened?", 'That sounds hard. Do you want to tell me about it, or shall I take your mind off it?'],
    te: ['అయ్యో, బాధగా ఉంటుంది కదా. ఏం జరిగింది?', 'కష్టంగా ఉందని అర్థమైంది. దాని గురించి చెప్తారా, లేక వేరే ఏదైనా మాట్లాడదామా?'],
    hi: ['ओह, यह सुनकर बुरा लगा। क्या हुआ?', 'यह मुश्किल लगता है। उसके बारे में बताएँगी, या ध्यान कहीं और ले चलूँ?'] } },
  // a baby, a pregnancy or a medicine in the sentence makes these a health question, which the checked entries answer
  { kind: 'cook', re: /\b(what (can|should|shall|do|to) (i |we )?(cook|make|prepare|eat)\b|what to (cook|eat)|(recipe|dinner|lunch|breakfast) ideas?|(suggest|give me) (a |some )?(recipe|dish)|(em|emi|yem) (vandali|vandanu|vandaali)|kya (banau|banaun|pakau|pakaun))|((ఏం|ఏమి|ఏ కూర) ?(వండాలి|వండను|వండనా|చేసుకోవాలి తిన)|వంట ఐడియా|क्या (बनाऊँ|बनाऊं|बनाएँ|पकाऊँ|पकाऊं)|खाने में क्या)/i, say: (t, lang, now) => HEALTH_WORDS.test(t) ? null : ({
    en: ['How about tomato rice or lemon rice? Both take about twenty minutes. What do you have at home?', 'Dal with rice and a simple potato fry is easy and filling. Do you want something lighter?', 'Upma or egg curry with roti is quick. What vegetables do you have?'],
    te: ['టమాటా రైస్ లేదా పులిహోర చేసుకోవచ్చు, ఇరవై నిమిషాల్లో అయిపోతుంది. ఇంట్లో ఏమేం ఉన్నాయి?', 'పప్పు, అన్నం, బంగాళదుంప వేపుడు ఎలా ఉంటుంది? తేలికగా కావాలా?', 'ఉప్మా గానీ, గుడ్డు కూర, చపాతీ గానీ త్వరగా అవుతాయి. ఏ కూరగాయలు ఉన్నాయి?'],
    hi: ['टमाटर राइस या नींबू चावल बना लीजिए, बीस मिनट में हो जाता है। घर में क्या-क्या है?', 'दाल-चावल के साथ आलू की सब्ज़ी कैसी रहेगी? कुछ हल्का चाहिए?', 'उपमा या अंडा करी और रोटी जल्दी बन जाती है। कौन सी सब्ज़ियाँ हैं?'] } as L3)[lang][now.getMinutes() % 3] },
  { kind: 'sleep', re: /\b((can'?t|cannot|can not|unable to|not able to|couldn'?t) (fall a)?sleep|no sleep|sleepless|insomnia|nidra (pattadam|ravadam|raavadam) ledu|neend nahi)\b|(నిద్ర (పట్టడం|రావడం|పట్ట) ?(లేదు|ట్లేదు)?|నిద్ర రావట్లేదు|नींद (नहीं|नही))/i, say: (t, lang) => HEALTH_WORDS.test(t) ? null : ({
    en: "That's a tiring feeling. Put the phone face down, breathe in for four and out for six, ten times. Is something on your mind? You can tell me. If it goes on for two weeks, a doctor or Tele-MANAS (14416, free) can help.",
    te: 'అది చాలా విసుగ్గా ఉంటుంది. ఫోన్ పక్కన పెట్టి, నాలుగు లెక్కిస్తూ గాలి తీసుకుని ఆరు లెక్కిస్తూ వదలండి, పది సార్లు. మనసులో ఏదైనా ఉందా? నాకు చెప్పండి. రెండు వారాలు ఇలాగే ఉంటే డాక్టర్‌ని గానీ టెలి-మానస్ 14416 (ఉచితం) గానీ అడగండి.',
    hi: 'यह बहुत थका देता है। फ़ोन एक तरफ़ रखिए, चार गिनते हुए साँस लीजिए और छह गिनते हुए छोड़िए, दस बार। मन में कुछ चल रहा है? मुझे बताइए। दो हफ़्ते ऐसा ही रहे तो डॉक्टर या टेली-मानस 14416 (मुफ़्त) से बात कीजिए।' })[lang] },
  { kind: 'salary', re: /\b((not|isn'?t|hasn'?t|haven'?t|didn'?t|never|won'?t) (been )?(pay|paid|paying|give|giving|given|get|got|received?)\b.{0,25}\b(salary|wages?)|(salary|wages?)\b.{0,30}\b(not (paid|given|come|credited|received)|unpaid|pending|stopped|held|isn'?t|hasn'?t|didn'?t)|unpaid (salary|wages?)|(jeetham|jitam|salary) (ivvadam|raledu|ivvaledu|ivvatledu)|(salary|tankhwah|pagaar) nahi)\b|(జీతం|శాలరీ|సాలరీ) ?(ఇవ్వడం|ఇవ్వ|రాలేదు|రావడం|పడలేదు|ఆపే|ఇంకా)|((वेतन|तनख़्वाह|तनख्वाह|सैलरी|पगार) (नहीं|नही|रोक|बंद))/i, say: {
    en: ["That's not fair, you worked for it. Ask once in writing (message or email) and keep your offer letter, payslips and bank entries. If it still isn't paid, complain at your district labour office. For a free lawyer call NALSA on 15100. How many months is it?"],
    te: ['ఇది అన్యాయం, మీరు కష్టపడి పని చేశారు. ముందు మెసేజ్ లేదా ఈమెయిల్‌లో రాతపూర్వకంగా అడగండి; ఆఫర్ లెటర్, పేస్లిప్‌లు, బ్యాంకు వివరాలు దాచుకోండి. అయినా ఇవ్వకపోతే జిల్లా కార్మిక శాఖ ఆఫీసులో ఫిర్యాదు చేయండి. ఉచిత లాయర్ కోసం 15100 కి కాల్ చేయండి. ఎన్ని నెలలుగా ఇవ్వలేదు?'],
    hi: ['यह ग़लत है, आपने मेहनत की है। पहले मैसेज या ईमेल से लिखकर माँगिए, और ऑफ़र लेटर, पे-स्लिप व बैंक एंट्री संभाल कर रखिए। फिर भी न मिले तो ज़िला श्रम कार्यालय में शिकायत कीजिए। मुफ़्त वकील के लिए 15100 पर कॉल कीजिए। कितने महीने से नहीं मिला?'] } },
  { kind: 'song', re: /\b((suggest|recommend|tell me) (me )?(a |some |any )?(good )?(songs?|music)|gaana suna\w*|paata (cheppu|padu))\b|((పాట|పాటలు) (చెప్పు|చెప్పండి|పాడు|పాడండి|సజెస్ట్)|(गाना|गाने) (सुझा|बता|सुना|गा))/i, say: {
    en: ["I can't play songs, but an old Ilaiyaraaja melody or a soft A. R. Rahman song suits most evenings. Are you in a calm mood or a dancing mood?"], te: ['పాట పాడలేను గానీ, పాత ఇళయరాజా మెలోడీ గానీ, రెహమాన్ మెల్లని పాట గానీ బాగుంటుంది. ఇప్పుడు ప్రశాంతంగా వినాలనుందా, హుషారుగానా?'], hi: ['मैं गाना चला नहीं सकती, पर लता जी का कोई पुराना गाना या रहमान की कोई धीमी धुन अच्छी रहेगी। शांत गाना चाहिए या मस्ती वाला?'] } },
  { kind: 'bored', re: /\b(bored|boring|nothing to do|bore (kod|ho|avuth)\w*|time ?pass)\b|(బోర్|బోరు|बोर हो)/i, say: {
    en: ["Let's fix that. Tell me the best thing that happened this week, or ask me for a joke.", 'Boredom is fine for a minute. What did you love doing as a kid? Tell me about it.'],
    te: ['అయితే ఇద్దరం మాట్లాడదాం. ఈ వారంలో జరిగిన మంచి విషయం ఒకటి చెప్పండి, లేదా జోక్ అడగండి.', 'చిన్నప్పుడు మీకు ఏం చేయడం ఇష్టం? దాని గురించి చెప్పండి.'],
    hi: ['तो बातें करते हैं। इस हफ़्ते की सबसे अच्छी बात बताइए, या चुटकुला सुन लीजिए।', 'बचपन में आपको क्या करना सबसे अच्छा लगता था? बताइए।'] } },
  { kind: 'tired', re: /\b(i'?m (so |very )?tired|i am (so |very )?tired|exhausted|alasi\w*|thak gayi)\b|(అలసి|అలసట|నీరసం|थक गई|थकान)/i, say: {
    en: ['You deserve a break. Drink some water and sit down for ten minutes. Has it been a long day?'], te: ['కొంచెం విశ్రాంతి తీసుకోండి. నీళ్ళు తాగి పది నిమిషాలు కూర్చోండి. ఈ రోజు పని ఎక్కువైందా?'], hi: ['थोड़ा आराम कीजिए। पानी पीजिए और दस मिनट बैठ जाइए। आज दिन लंबा रहा क्या?'] } },
  { kind: 'hungry', re: /\b(i'?m hungry|i am hungry|aakali|bhook lagi|bhookh)\b|(ఆకలి|भूख लगी)/i, say: {
    en: ['Then eat first, we can talk after. Is there something at home, or shall I show food places near you?'], te: ['ముందు తినండి, తర్వాత మాట్లాడదాం. ఇంట్లో ఏమైనా ఉందా, లేక దగ్గర్లోని చోట్లు చూపించనా?'], hi: ['पहले कुछ खा लीजिए, फिर बात करते हैं। घर में कुछ है, या पास की जगहें दिखाऊँ?'] } },
  { kind: 'kind_words', re: /\b((i )?(love|like) you|you('?re| are) (nice|good|great|sweet|the best|so kind|amazing)|good (job|girl)|well done|nuvvu manchi|tum (bahut )?achh?i ho)\b|(నువ్వు మంచి|నువ్వంటే ఇష్టం|तुम (बहुत )?अच्छी हो|आप (बहुत )?अच्छी हैं)/i, say: {
    en: ["That's kind of you. I'm glad I can be here.", 'You made my day. Now tell me, what about you?'], te: ['చాలా థాంక్స్. మీతో ఉండటం నాకు సంతోషం.', 'భలే చెప్పారు. మరి మీ సంగతి చెప్పండి?'], hi: ['शुक्रिया, यह सुनकर अच्छा लगा।', 'आपने तो दिन बना दिया। अब अपनी बताइए?'] } },
  { kind: 'just_talk', re: /\b(talk to me|just talk|chat with me|want to talk|can we talk|let'?s (talk|chat)|keep me company|mataladu|matladu|baat karo)\b|(మాట్లాడు|మాట్లాడదాం|మాట్లాడాలి|कबुर्लु|బాతాఖానీ|बात करो|बात करें|बात करनी|बातें कर)/i, say: {
    en: ["I'd like that. How was your day?", "Sure, I'm listening. What's on your mind?"], te: ['తప్పకుండా. మీ రోజు ఎలా గడిచింది?', 'సరే, నేను వింటున్నాను. ఏం ఆలోచిస్తున్నారు?'], hi: ['ज़रूर। आपका दिन कैसा रहा?', 'हाँ, मैं सुन रही हूँ। मन में क्या चल रहा है?'] } },
];

const LISTEN: L3 = {
  en: ["I'm listening. Tell me more.", 'Hmm, go on. How did that make you feel?', 'I see. And what happened then?', 'Okay. What would you like to do about it?'],
  te: ['నేను వింటున్నాను. ఇంకా చెప్పండి.', 'ఊఁ, చెప్పండి. అప్పుడు మీకెలా అనిపించింది?', 'అలాగా. తర్వాత ఏమైంది?', 'సరే. దాని గురించి ఏం చేయాలనుకుంటున్నారు?'],
  hi: ['मैं सुन रही हूँ। और बताइए।', 'हम्म, बताइए। तब आपको कैसा लगा?', 'अच्छा। फिर क्या हुआ?', 'ठीक है। आप इसके बारे में क्या करना चाहेंगी?'],
};

/** The first line she has not just heard. @param said Sakhi's last few replies */
const pick = (l: string[], said: string[]) => l.find((x) => !said.includes(x)) ?? l.find((x) => x !== said[said.length - 1]) ?? l[0];
export function everyday(text: string, lang: Lang, said: string[] = [], now = new Date()): { kind: EverydayKind; text: string } | null {
  const t = String(text ?? '').normalize('NFKC');
  for (const e of ENTRIES) {
    if (!e.re.test(t)) continue;
    const out = typeof e.say === 'function' ? e.say(t, lang, now) : pick(e.say[lang], said);
    if (out) return { kind: e.kind, text: out };
  }
  return null;
}
/** A plain statement the library has nothing on: she is telling something, so keep listening. */
export const listening = (lang: Lang, said: string[] = []) => pick(LISTEN[lang], said);

export const isStop = (text: string) => ENTRIES.some((e) => (e.kind === 'stop' || e.kind === 'change_topic') && e.re.test(text));
/** She asked something, rather than answering the question Sakhi just asked. "When I was going home" and "where
 *  the bus stops" are answers, so when / where only count with a question mark. */
export function isNewQuestion(text: string): boolean {
  const t = text.trim();
  const words = t.split(/\s+/).length;
  if (words < 2) return false;
  if (/\?\s*$/.test(t)) return true;
  if (/^(ok(ay)?[, ]+|but[, ]+|and[, ]+|actually[, ]+|wait[, ]+|now[, ]+|sakhi[, ]+|no[, ]+)*(what|how|why|who are|which|can (i|you)|could you|do (i|you)|does|is (it|there|that|this)|are (there|you)|should i|tell me|explain|i want to know|show me|find|open|call|translate|remind)\b/i.test(t)) return true;
  return words <= 9 && /(ఏమిటి|ఏంటి|ఎలా|ఎందుకు|ఎవరు|చెప్పు|చెప్పండి|చూపించు|क्या है|क्या होता|कैसे|क्यों|कौन|बताओ|बताइए|दिखाओ)/.test(t);
}
