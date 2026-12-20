// The parent on the fake call. The call exists so that people around her believe somebody is on the line, knows
// where she is and is on the way, so the parent does what a real one does: answers what she said, asks one short
// question, and fills a silence instead of going quiet. Runs on the phone with no internet. Danger words are NOT
// handled here: the app checks every sentence with understandHeard() first.
import type { Lang } from './sakhi/lang.ts';
import { detectLang } from './sakhi/lang.ts';

export type Parent = 'amma' | 'nanna';
export interface ParentLine { text: string; lang: Lang; /** she said goodbye: hang up after this line */ end: boolean; topic: string }
type L3 = Record<Lang, string[]>;

const OPEN: Record<Parent, L3> = {
  amma: {
    te: ['హలో, అమ్మని మాట్లాడుతున్నా. ఎక్కడున్నావు ఇప్పుడు?', 'హలో కన్నా, ఇంకా రాలేదేంటి? ఎక్కడిదాకా వచ్చావు?'],
    hi: ['हैलो बेटा, मम्मी बोल रही हूँ। कहाँ हो अभी?', 'हैलो, अभी तक आई नहीं तुम? कहाँ पहुँची?'],
    en: ["Hello, it's Mum. Where are you now?", "Hi dear, you're not home yet. Where have you reached?"] },
  nanna: {
    te: ['హలో, నాన్నని. ఎక్కడున్నావురా?', 'హలో, నేను బయలుదేరాను. నువ్వు ఎక్కడున్నావు?'],
    hi: ['हैलो बेटा, पापा बोल रहा हूँ। कहाँ हो?', 'हैलो, मैं निकल गया हूँ। तुम कहाँ हो?'],
    en: ["Hello, it's Dad. Where are you?", "Hi, I've just left home. Where are you right now?"] } };

interface Rule { topic: string; re: RegExp; say: L3; end?: boolean }
// The first rule that fits what she said wins.
const RULES: Rule[] = [
  { topic: 'bye', end: true, re: /\b(bye|talk later|hang up|see you|i'?ll call (you )?(later|back)|keep the phone|pettestha|untanu|rakhti hoon|phone rakh)\b|(బై|పెట్టేస్తా|ఉంటాను మరి|తర్వాత మాట్లాడతా|बाय|रखती हूँ|फ़ोन रख|फोन रख|बाद में बात)/i, say: {
    te: ['సరే, జాగ్రత్త. చేరగానే ఫోన్ చేయి.', 'సరే మరి, నేను దారిలోనే ఉన్నా. జాగ్రత్తగా రా.'], hi: ['ठीक है, ध्यान से आना। पहुँचते ही फ़ोन करना।', 'अच्छा, मैं रास्ते में ही हूँ। संभलकर आना।'], en: ['Okay, take care. Call me as soon as you reach.', "Alright, I'm on my way anyway. Come safely."] } },
  { topic: 'uneasy', re: /\b(scared|afraid|uncomfortable|not safe|unsafe|weird|staring|someone is (behind|near|following)|bhayam|dar lag)\b|(భయం|ఎవరో (వస్తున్నారు|చూస్తున్నారు)|బాగా అనిపించట్లేదు|डर लग|कोई (पीछा|घूर)|अजीब)/i, say: {
    te: ['నేను లైన్‌లోనే ఉన్నా, పెట్టేయకు. మనుషులు, లైట్లు ఉన్న చోటికి నడువు. నేను దగ్గరికి వచ్చేస్తున్నా.', 'సరే, అక్కడ ఆగకు. దగ్గర్లో షాపు ఉంటే లోపలికి వెళ్ళు. నీ లొకేషన్ నా దగ్గర ఉంది.'],
    hi: ['मैं लाइन पर ही हूँ, फ़ोन मत रखना। जहाँ लोग और रोशनी हो वहाँ चलो। हम पास ही हैं।', 'ठीक है, वहाँ मत रुको। पास में दुकान हो तो अंदर चली जाओ। तुम्हारी लोकेशन मेरे पास है।'],
    en: ["I'm staying on the line, don't hang up. Walk to where there are people and lights. I'm close by.", "Okay, don't stop there. If there's a shop nearby, go in. I have your location."] } },
  { topic: 'come', re: /\b(come (here|soon|fast|quickly|and pick|pick)|pick me up|where are you|are you coming|when will you|how long|raa amma|randi|vasthunnava|aa rahe|kab aaoge)\b|(వస్తున్నా(వా|రా)|ఎప్పుడు వస్తా|తీసుకెళ్ళ|త్వరగా రా|నువ్వు ఎక్కడ|మీరు ఎక్కడ|लेने आ|आ रहे|कब आओ|कब आएँ|कितनी देर|आप कहाँ|तुम कहाँ)/i, say: {
    te: ['వచ్చేస్తున్నా, ఇంకో ఐదు నిమిషాలు. అక్కడే ఉండు.', 'సిగ్నల్ దగ్గర ఉన్నా, రెండు నిమిషాల్లో వస్తా. ఫోన్ పెట్టేయకు.', 'బయలుదేరాను, అన్నయ్య కూడా నాతోనే వస్తున్నాడు.'],
    hi: ['आ रहे हैं, बस पाँच मिनट। वहीं रहना।', 'सिग्नल पर हैं, दो मिनट में पहुँचते हैं। फ़ोन मत रखना।', 'निकल गए हैं, भैया भी साथ आ रहा है।'],
    en: ["Coming, just five more minutes. Stay right there.", "I'm at the signal, two minutes away. Don't hang up.", "I've left already, your brother is coming with me."] } },
  { topic: 'place', re: /\b(i'?m (at|in|on|near)|i am (at|in|on|near)|near the|bus stop|station|college|office|hostel|road|auto|cab|metro|reached|on the way|walking|daggara|raasta)\b|(దగ్గర ఉన్నా|లో ఉన్నా|బస్|ఆటో|క్యాబ్|రోడ్డు|కాలేజ్|కాలేజీ|ఆఫీస|హాస్టల్|స్టేషన్|దారిలో|నడుస్తు|पास हूँ|में हूँ|पर हूँ|बस |ऑटो|कैब|सड़क|कॉलेज|ऑफ़िस|ऑफिस|हॉस्टल|स्टेशन|रास्ते में|चल रही)/i, say: {
    te: ['సరే, ఆ చోటు నాకు తెలుసు. నేను అటే వస్తున్నా. నీతో ఎవరైనా ఉన్నారా?', 'ఊఁ, సరే. లైట్లు ఉన్న చోటే నడువు. ఇంటికి ఎంతసేపు పడుతుంది?', 'అర్థమైంది. నీ లొకేషన్ కూడా నాకు కనిపిస్తోంది.'],
    hi: ['ठीक है, वह जगह मुझे पता है। हम उधर ही आ रहे हैं। तुम्हारे साथ कोई है?', 'अच्छा, रोशनी वाली जगह से ही चलना। घर पहुँचने में कितना समय लगेगा?', 'समझ गए। तुम्हारी लोकेशन भी दिख रही है।'],
    en: ["Okay, I know that place. I'm heading there. Is anyone with you?", 'Alright, keep to the lit road. How long till you get home?', 'Got it. I can see your location too.'] } },
  { topic: 'alone', re: /\b(alone|nobody|no one|by myself|ontariga|akeli)\b|(ఒంటరి|ఒక్కదాన్నే|ఎవరూ లేరు|अकेली|कोई नहीं)/i, say: {
    te: ['సరే, నేను ఫోన్‌లోనే ఉంటాను. మాట్లాడుతూ నడువు.', 'పర్వాలేదు, నేను వస్తున్నా కదా. చుట్టుపక్కల షాపులు తెరిచి ఉన్నాయా?'], hi: ['ठीक है, मैं फ़ोन पर ही हूँ। बात करते हुए चलो।', 'कोई बात नहीं, हम आ ही रहे हैं। आसपास दुकानें खुली हैं?'], en: ["Okay, I'll stay on the phone. Keep talking while you walk.", "That's fine, I'm coming. Are the shops around you open?"] } },
  { topic: 'with', re: /\b(with (my )?(friend|friends|sister|brother|colleague|someone)|friends? (is|are) (here|with)|snehitu)\b|(ఫ్రెండ్|స్నేహితు|అక్క|చెల్లి|दोस्त|सहेली|दीदी)/i, say: {
    te: ['మంచిది. ఇద్దరూ కలిసే ఉండండి. ఆమెని కూడా ఇంటి దగ్గర దింపుతా.', 'సరే, ఆమె పేరేంటి? తిన్నారా ఇద్దరూ?'], hi: ['अच्छा है। दोनों साथ ही रहना। उसे भी घर छोड़ देंगे।', 'ठीक है, क्या नाम है उसका? तुम दोनों ने खाना खाया?'], en: ["Good. Stay together, we'll drop her home too.", "Okay, what's her name? Have you both eaten?"] } },
  { topic: 'food', re: /\b(eat|eaten|ate|food|dinner|lunch|hungry|tinnava|tinnanu|khana|khaya)\b|(తిన్నా|తినలేదు|భోజనం|ఆకలి|అన్నం|खाना|खाया|खाई|भूख)/i, say: {
    te: ['సరే, ఇంట్లో అన్నం, పప్పు చేశాను. వచ్చి వేడిగా తిను.', 'నీళ్ళు తాగావా? వచ్చేటప్పుడు పెరుగు ప్యాకెట్ తీసుకురా.'], hi: ['ठीक है, घर पर दाल-चावल बना है। आकर गरम-गरम खाना।', 'पानी पिया? आते समय दही का पैकेट लेती आना।'], en: ["Okay, there's dal and rice at home. Come and eat it hot.", 'Did you drink water? Pick up some curd on the way.'] } },
  { topic: 'tired', re: /\b(tired|headache|not well|fever|sleepy|alasi\w*|thak)\b|(అలసి|తలనొప్పి|జ్వరం|నీరసం|थक|सिर दर्द|सिरदर्द|बुखार|तबीयत)/i, say: {
    te: ['అయ్యో, అవునా? వచ్చి కాసేపు పడుకో. మందు ఏమైనా కావాలా, తెస్తాను.', 'సరే, తొందరపడకు. నెమ్మదిగా రా.'], hi: ['अरे, अच्छा? आकर थोड़ा सो जाना। दवाई चाहिए तो ले आऊँ?', 'ठीक है, जल्दी मत करो। आराम से आओ।'], en: ['Oh, really? Come and lie down for a bit. Shall I get you some medicine?', "Okay, don't rush. Come slowly."] } },
  { topic: 'work', re: /\b(work|office|meeting|class|classes|exam|study|studies|college|project|boss)\b|(పని|క్లాస్|పరీక్ష|చదువు|మీటింగ్|ప్రాజెక్ట్|काम|क्लास|परीक्षा|पढ़ाई|मीटिंग)/i, say: {
    te: ['ఈ రోజు పని ఎలా జరిగింది?', 'సరే, అది రేపు చూసుకోవచ్చు. ముందు ఇంటికి రా.'], hi: ['आज का काम कैसा रहा?', 'ठीक है, वह कल देख लेना। पहले घर आ जाओ।'], en: ['How did it go today?', 'Okay, that can wait till tomorrow. Come home first.'] } },
  { topic: 'home', re: /\b(coming home|going home|home|intiki|ghar)\b|(ఇంటికి|ఇంట్లో|घर)/i, say: {
    te: ['సరే, గేట్ దగ్గర నిలబడతా. ఎంతసేపు పడుతుంది?', 'మంచిది. నాన్న కూడా బయటే ఉన్నారు, నీకు ఎదురు వస్తారు.'], hi: ['ठीक है, घर के गेट पर ही मिलेंगे। कितनी देर लगेगी?', 'अच्छा। घर से कोई बाहर ही है, सामने से आ जाएगा।'], en: ["Okay, I'll wait at the gate. How long will it take?", 'Good. Someone from home is already outside, they will meet you on the way.'] } },
  { topic: 'greet', re: /^(hello|hi|hey|halo|amma|nanna|mummy|papa|mum|mom|dad|హలో|అమ్మా?|నాన్నా?|हैलो|हेलो|मम्मी|माँ|पापा)[\s,.!]*(hello|amma|nanna|mummy|papa|mom|dad|అమ్మా?|నాన్నా?|मम्मी|माँ|पापा)?[\s,.!]*$/i, say: {
    te: ['ఆఁ, వినిపిస్తోంది. ఎక్కడున్నావు?', 'చెప్పు కన్నా, బయలుదేరావా?'], hi: ['हाँ, आवाज़ आ रही है। कहाँ हो?', 'हाँ बोलो बेटा, निकल गई?'], en: ['Yes, I can hear you. Where are you?', 'Yes dear, have you left?'] } },
  { topic: 'how', re: /\b(how are you|ela unna\w*|kais[ei] ho)\b|(ఎలా ఉన్నా|కులాసా|कैसी हो|कैसे हो|कैसी हैं|कैसे हैं)/i, say: {
    te: ['బాగానే ఉన్నాం. నువ్వు చెప్పు, ఎంతసేపట్లో వస్తావు?'], hi: ['हम ठीक हैं। तुम बताओ, कब तक पहुँचोगी?'], en: ["We're fine. You tell me, when will you be here?"] } },
  { topic: 'yes', re: /^(yes|yeah|ya|ok|okay|hmm+|fine|sure|avunu|sare|haan?|ji|theek hai|అవును|సరే|ఆఁ?|ఊఁ?|हाँ|हां|ठीक है|जी|अच्छा)[\s,.!a-zA-Z\u0900-\u097F\u0C00-\u0C7F]{0,12}$/i, say: {
    te: ['మంచిది. ఇంకేంటి విశేషాలు?', 'సరే, అలాగే మాట్లాడుతూ ఉండు.'], hi: ['अच्छा। और बताओ?', 'ठीक है, ऐसे ही बात करती रहो।'], en: ['Good. What else is happening?', 'Okay, keep talking to me.'] } },
  { topic: 'no', re: /^(no|nope|not yet|ledu|nahi|లేదు|ఇంకా లేదు|కాదు|नहीं|अभी नहीं)[\s,.!a-zA-Z\u0900-\u097F\u0C00-\u0C7F]{0,12}$/i, say: {
    te: ['సరే పర్వాలేదు. నేను వస్తున్నా కదా.', 'అలాగా. మరి ఎంతసేపు పడుతుంది?'], hi: ['कोई बात नहीं। हम आ ही रहे हैं।', 'अच्छा। तो कितनी देर लगेगी?'], en: ["That's alright. I'm coming anyway.", 'I see. How long will it take then?'] } },
];
const DEFAULT: L3 = {
  te: ['ఊఁ, అలాగా. తర్వాత?', 'సరే, అది ఇంటికొచ్చాక వివరంగా చెప్పు. ఇప్పుడు ఎక్కడిదాకా వచ్చావు?', 'అవునా? నేను కూడా అదే అనుకున్నా.', 'సరే సరే. ఫోన్ చార్జింగ్ ఉందా?', 'విన్నాను. మాట్లాడుతూ ఉండు, నేను దారిలోనే ఉన్నా.'],
  hi: ['हम्म, अच्छा। फिर?', 'ठीक है, यह घर आकर आराम से बताना। अभी कहाँ तक पहुँची?', 'सच में? मुझे भी यही लगा था।', 'ठीक है। फ़ोन में चार्जिंग है न?', 'सुन लिया। बात करती रहो, हम रास्ते में ही हैं।'],
  en: ['Hmm, I see. And then?', 'Okay, tell me all about it at home. How far have you come?', 'Really? I thought so too.', 'Okay. Is your phone charged?', "I heard you. Keep talking, I'm on the way."] };
const SILENT: L3 = {
  te: ['హలో? వినిపిస్తోందా?', 'నేను లైన్‌లోనే ఉన్నా. దారిలో ఉన్నా, ఇంకాసేపట్లో వస్తా.', 'సరే, నువ్వు నడువు. నేను వింటూనే ఉన్నా.', 'ఇప్పుడే మెయిన్ రోడ్డు దాటాను. నువ్వు అక్కడే ఉండు.'],
  hi: ['हैलो? आवाज़ आ रही है?', 'मैं लाइन पर ही हूँ। रास्ते में हैं, थोड़ी देर में पहुँचते हैं।', 'ठीक है, तुम चलती रहो। हम सुन रहे हैं।', 'अभी मेन रोड पार किया है। तुम वहीं रहना।'],
  en: ['Hello? Can you hear me?', "I'm still on the line. I'm on the way, I'll be there soon.", "It's fine, keep walking. I'm listening.", 'I just crossed the main road. Stay where you are.'] };

export function createParentCall(opts: { parent: Parent; lang: Lang; seed?: number }) {
  let lang = opts.lang;
  const used = new Map<string, number>();
  let last = '';
  const next = (topic: string, list: string[]): string => {
    let i = used.get(topic) ?? (opts.seed ?? 0);
    if (list[i % list.length] === last && list.length > 1) i++;
    used.set(topic, i + 1);
    last = list[i % list.length];
    return last;
  };
  return {
    open: (): ParentLine => ({ text: next('open', OPEN[opts.parent][lang]), lang, end: false, topic: 'open' }),
    reply(heard: string): ParentLine {
      const t = heard.normalize('NFKC').trim();
      if (!t) return { text: next('silent', SILENT[lang]), lang, end: false, topic: 'silent' };
      // follow the language she is speaking; a single "hello" or "ok" does not switch it
      if (t.split(/\s+/).length >= 3 || /[\u0900-\u097F\u0C00-\u0C7F]/.test(t)) { const d = detectLang(t, lang); if (!d.other) lang = d.lang; }
      const rule = RULES.find((r) => r.re.test(t));
      if (!rule) return { text: next('default', DEFAULT[lang]), lang, end: false, topic: 'default' };
      return { text: next(rule.topic, rule.say[lang]), lang, end: Boolean(rule.end), topic: rule.topic };
    },
    silence: (): ParentLine => ({ text: next('silent', SILENT[lang]), lang, end: false, topic: 'silent' }),
    lang: () => lang,
  };
}
