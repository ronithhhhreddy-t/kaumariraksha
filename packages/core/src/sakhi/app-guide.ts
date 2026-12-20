// Sakhi's guide to the MOTHER:001 app itself: one entry per menu feature (the 55 items of the mobile menu,
// apps/mobile/src/nav/config.ts, plus "Your account"), keyed by the SAME feature id. Sakhi uses it to explain
// what a feature does, where it is and how to use it, and to offer a one-tap "Open" action.
// Routes are NOT stored here: the app resolves a feature id through its own navigation registry, so open_screen
// can only ever open a registered screen (no route injection). apps/mobile/tests/sakhi-guide.test.ts fails if
// this list and the menu registry disagree (missing id, extra id, wrong group or PIN flag).
// Telugu / Hindi lines were written for this app and need native-speaker review (docs/DATA_CARDS).
import type { Lang } from './lang.ts';

export type L3 = Record<Lang, string>;
export type GuideGroup = 'dashboard' | 'protect' | 'locate' | 'nurture' | 'empower' | 'account';
export interface AppFeature {
  id: string;
  group: GuideGroup;
  name: L3;
  /** search words: English, Telugu, Hindi and romanised forms people actually type */
  aka: string[];
  /** what it is and how to use it, one or two short sentences per language */
  say: L3;
  /** detailed English steps (shown in English; spoken answers use `say`) */
  steps: string[];
  permissions?: ('location' | 'notifications' | 'microphone' | 'contacts' | 'motion' | 'camera')[];
  account?: 'none' | 'optional';
  /** the screen asks for her PIN itself; opening it never unlocks anything */
  pin?: boolean;
  offline: 'full' | 'partial' | 'none';
  limits?: string;
  trouble?: string[];
  related?: string[];
  status: 'ready' | 'partial' | 'blocked';
}

const L = (en: string, te: string, hi: string): L3 => ({ en, te, hi });

export const GUIDE_GROUPS: Record<GuideGroup, L3> = {
  dashboard: L('Dashboard', 'డాష్‌బోర్డ్', 'डैशबोर्ड'),
  protect: L('Protect', 'రక్షణ', 'सुरक्षा'),
  locate: L('Locate', 'స్థానం', 'स्थान'),
  nurture: L('Nurture', 'సంరక్షణ', 'देखभाल'),
  empower: L('Empower', 'సాధికారత', 'सशक्तिकरण'),
  account: L('Account', 'ఖాతా', 'खाता'),
};
/** features that are a whole tab: "open the X tab" instead of "menu → group → X" */
export const TAB_OF: Record<string, L3> = {
  dashboard: L('Home', 'హోమ్', 'होम'), 'shield-status': L('Protect', 'రక్షణ', 'सुरक्षा'), map: L('Safe Map', 'సేఫ్ మ్యాప్', 'सेफ मैप'), sakhi: L('Sakhi', 'సఖి', 'सखी'),
};

export const APP_FEATURES: AppFeature[] = [
  /* ───── Dashboard ───── */
  { id: 'dashboard', group: 'dashboard', status: 'ready', offline: 'full', name: L('Dashboard', 'డాష్‌బోర్డ్', 'डैशबोर्ड'),
    aka: ['home', 'dashboard', 'main screen', 'readiness', 'హోమ్', 'होम'],
    say: L('Home shows how ready your protection is, the big SOS button and quick actions like Walk With Me and Fake call.', 'హోమ్‌లో మీ రక్షణ ఎంత సిద్ధంగా ఉందో, పెద్ద SOS బటన్, వాక్ విత్ మీ, ఫేక్ కాల్ వంటి త్వరిత చర్యలు కనిపిస్తాయి.', 'होम पर आपकी सुरक्षा कितनी तैयार है, बड़ा SOS बटन और वॉक विद मी, फ़ेक कॉल जैसे झटपट काम दिखते हैं।'),
    steps: ['Tap the Home tab.', 'Readiness shows what is set up; tap "Finish setting up" to add what is missing.', 'Hold the red SOS button for 3 seconds to send an SOS.', 'Use Quick actions for Walk With Me, Fake call, Safe Mode or Medical SOS.'],
    related: ['sos', 'contacts', 'safe-mode'] },

  /* ───── Protect ───── */
  { id: 'shield-status', group: 'protect', status: 'ready', offline: 'full', name: L('Safety Shield', 'సేఫ్టీ షీల్డ్', 'सेफ़्टी शील्ड'),
    aka: ['safety shield', 'protection status', 'what protects me', 'shield', 'protect tab', 'safety settings', 'safety status', 'సేఫ్టీ షీల్డ్', 'रक्षा स्थिति'],
    say: L('Safety Shield checks, live on your phone, what protects you right now: contacts, PINs, location, notifications, microphone, Safe Mode, network and Apple Watch.', 'సేఫ్టీ షీల్డ్ మీ ఫోన్‌లో ఇప్పుడే ఏవి పనిచేస్తున్నాయో చూపిస్తుంది: కాంటాక్టులు, PINలు, లొకేషన్, నోటిఫికేషన్లు, మైక్, సేఫ్ మోడ్, నెట్‌వర్క్.', 'सेफ़्टी शील्ड अभी आपके फ़ोन पर दिखाता है कि क्या चालू है: संपर्क, PIN, लोकेशन, सूचनाएँ, माइक, सेफ़ मोड और नेटवर्क।'),
    steps: ['Tap the Protect tab.', 'Each row shows Allowed, Blocked or Not asked; red rows need attention.', 'Tap a row such as Trusted contacts or Safe Mode to fix it.', 'Scroll down for All protection tools.'],
    related: ['permissions', 'contacts', 'offline'] },
  { id: 'sos', group: 'protect', status: 'ready', offline: 'full', permissions: ['location', 'microphone'], name: L('Emergency SOS', 'అత్యవసర SOS', 'आपात SOS'),
    aka: ['sos', 'emergency', 'red button', 'hold button', 'alert my contacts', 'panic button', 'emergency alert', 'అత్యవసర', 'आपात', 'sos ela', 'sos kaise'],
    say: L('Hold the red SOS button for 3 seconds. The phone shares your location, opens a ready SMS for your trusted contacts (you tap Send), and shows every step. Cancelling needs your PIN.', 'ఎరుపు SOS బటన్‌ను 3 సెకన్లు నొక్కి ఉంచండి. ఫోన్ మీ లొకేషన్ పంచుకుంటుంది, మీ వాళ్లకు సిద్ధమైన SMS తెరుస్తుంది (మీరు పంపు నొక్కాలి), ప్రతి అడుగు చూపిస్తుంది. రద్దు చేయడానికి PIN కావాలి.', 'लाल SOS बटन 3 सेकंड दबाए रखें। फ़ोन आपकी लोकेशन शेयर करता है, आपके लोगों के लिए तैयार SMS खोलता है (भेजें आपको दबाना है) और हर कदम दिखाता है। रद्द करने के लिए PIN चाहिए।'),
    steps: ['Hold the red SOS button (Home, the bar above the tabs, or Protect → Emergency SOS) for 3 seconds. A quick tap does nothing.', 'The SOS sheet shows the plan: location sharing, SMS, WhatsApp, calls, voice prompt.', 'The SMS composer opens with the message ready; tap Send. Opening it is not the same as sending.', 'If no contact replies "on my way", the next contact is alerted.', 'To stop it, tap Cancel SOS and type your normal PIN.'],
    limits: 'On Android the texts go out by themselves once you allow SMS. WhatsApp and the 112 call need one tap from you, because the phone does not let an app do those alone. On iPhone each text needs one tap too.',
    trouble: ['Location unknown: allow location in Permissions.', 'No contacts: add them in Trusted Contacts.'],
    related: ['silent-sos', 'contacts', 'history', 'offline'] },
  { id: 'silent-sos', group: 'protect', status: 'ready', offline: 'full', name: L('Silent SOS', 'నిశ్శబ్ద SOS', 'साइलेंट SOS'),
    aka: ['silent sos', 'quiet sos', 'duress pin', 'sos pin', 'forced to cancel', 'secret sos', 'no sound', 'without him noticing', 'without anyone knowing', 'without him knowing', 'secretly alert', 'alert secretly', 'నిశ్శబ్ద', 'साइलेंट', 'chupke'],
    say: L('Silent SOS alerts your contacts with no sound and no change on the screen. If someone forces you to cancel an SOS, type your SOS PIN: the screen says cancelled but the alert continues.', 'నిశ్శబ్ద SOS శబ్దం లేకుండా, స్క్రీన్ మారకుండా మీ వాళ్లకు అలర్ట్ పంపుతుంది. ఎవరైనా బలవంతంగా రద్దు చేయమంటే SOS PIN టైప్ చేయండి: స్క్రీన్ రద్దు అని చూపిస్తుంది, అలర్ట్ కొనసాగుతుంది.', 'साइलेंट SOS बिना आवाज़ और बिना स्क्रीन बदले आपके लोगों को अलर्ट भेजता है। अगर कोई ज़बरदस्ती रद्द करवाए, तो SOS PIN डालें: स्क्रीन पर रद्द दिखेगा, पर अलर्ट चलता रहेगा।'),
    steps: ['Open Protect → Silent SOS and hold its button, or use the watch.', 'Nothing visible changes on the phone.', 'To stop a silent SOS for real: SOS History → Private: check with PIN → type your normal PIN → I\'m safe — stop it.'],
    limits: 'The details of a running silent SOS are hidden on every screen until the normal PIN is entered.',
    trouble: ["Nothing seems to happen: that is by design (no sound, no screen). Check SOS History afterwards.","The silent SOS PIN is the second PIN you chose when you first set up the app; it must differ from your normal PIN."],
    related: ['sos', 'history', 'settings'] },
  { id: 'voice', group: 'protect', status: 'partial', offline: 'full', permissions: ['microphone'], name: L('Voice Safety', 'వాయిస్ భద్రత', 'वॉइस सुरक्षा'),
    aka: ['voice sos', 'code word', 'kapadandi', 'bachao', 'help me word', 'say help', 'keyword', 'వాయిస్', 'कोड वर्ड', 'kod word'],
    say: L('Voice Safety listens for "Kapadandi", "Bachao", "Help me" or your own code word while Safe Mode is on and the app is open. A match starts a cancellable countdown.', 'సేఫ్ మోడ్ ఆన్‌లో ఉండి యాప్ తెరిచి ఉన్నప్పుడు "కాపాడండి", "బచావో", "హెల్ప్ మీ" లేదా మీ కోడ్ పదం కోసం వింటుంది. వినిపిస్తే రద్దు చేయగల కౌంట్‌డౌన్ మొదలవుతుంది.', 'सेफ़ मोड चालू हो और ऐप खुला हो तो "कापाडंडी", "बचाओ", "हेल्प मी" या आपका कोड वर्ड सुनता है। सुनाई देने पर रद्द की जा सकने वाली उलटी गिनती शुरू होती है।'),
    steps: ['Open Protect → Voice Safety.', 'Set a code word that would not come up in normal talk.', 'Turn on Safe Mode so the phone listens.'],
    limits: 'iPhone only for now, and only while the app is open. The keyword model can miss words: the hold button is always the surest way.',
    trouble: ["Not hearing you: allow the microphone in Permissions and keep the app open."],
    related: ['safe-mode', 'triggers'] },
  { id: 'safe-mode', group: 'protect', status: 'partial', offline: 'full', permissions: ['microphone', 'motion'], name: L('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड'),
    aka: ['safe mode', 'listening', 'scream detection', 'sound detection', 'confidence score', 'distress score', 'సేఫ్ మోడ్', 'सेफ़ मोड', 'safe mod'],
    say: L('Safe Mode listens on the phone for a scream, a hard shake or a fall and explains what it heard. A strong signal starts a 10-second countdown you can cancel; TV or speaker sounds are held back. Nothing leaves the phone.', 'సేఫ్ మోడ్ ఫోన్‌లోనే అరుపు, గట్టి ఊపు లేదా పడిపోవడం కోసం వింటుంది, ఏమి విన్నదో వివరిస్తుంది. బలమైన సంకేతం వస్తే రద్దు చేయగల 10 సెకన్ల కౌంట్‌డౌన్. టీవీ శబ్దాలను పట్టించుకోదు. ఏదీ ఫోన్ బయటకు వెళ్లదు.', 'सेफ़ मोड फ़ोन पर ही चीख़, ज़ोर का झटका या गिरना सुनता है और बताता है कि क्या सुना। पक्का संकेत मिलने पर 10 सेकंड की उलटी गिनती, जिसे रद्द कर सकती हैं। टीवी की आवाज़ों को रोका जाता है। कुछ भी फ़ोन से बाहर नहीं जाता।'),
    steps: ['Open Protect → Safe Mode and tap Start.', 'The card "What Safe Mode heard" explains each decision: confidence, what raised or lowered it, and what happened.', 'Try a scene (TV scream, comedy show, crackers) to see how it decides; no SOS is sent.', 'Turn on Festival mode during Diwali or weddings.'],
    limits: 'The confidence score is how sure the on-device models are about a sound pattern, not proof of danger. Listening works only while the app is open (iPhone). On Android only shake and fall detection run for now.',
    trouble: ["It stopped listening: turn it on again; on iPhone it listens only while the app is open.","Microphone permission off: allow it in Permissions."],
    related: ['voice', 'triggers'] },
  { id: 'walk', group: 'protect', status: 'ready', offline: 'partial', permissions: ['location', 'notifications'], name: L('Walk With Me', 'వాక్ విత్ మీ', 'वॉक विद मी'),
    aka: ['walk with me', 'walking home', 'share my trip', 'follow my walk', 'journey', 'check in', 'వాక్', 'वॉक', 'ghar jaa rahi'],
    say: L('Walk With Me shares your trip with your contacts until you arrive. If the timer ends and you do not tap "I am safe", they are alerted.', 'వాక్ విత్ మీ మీరు చేరే వరకు మీ ప్రయాణాన్ని మీ వాళ్లతో పంచుకుంటుంది. టైమర్ ముగిసినా "నేను సురక్షితం" నొక్కకపోతే వాళ్లకు అలర్ట్ వెళ్తుంది.', 'वॉक विद मी पहुँचने तक आपकी यात्रा आपके लोगों से शेयर करता है। टाइमर ख़त्म होने पर "मैं सुरक्षित हूँ" न दबाया तो उन्हें अलर्ट जाता है।'),
    steps: ['Open Protect → Walk With Me.', 'Choose how long the walk should take and start.', 'Tap "I am safe" when you arrive.', 'If you miss the check-in, a countdown starts and then your contacts are alerted.'],
    trouble: ["Contacts do not see you moving: allow location, and sign in so live tracking links can be made."],
    related: ['arrival', 'trips', 'contacts'] },
  { id: 'arrival', group: 'protect', status: 'ready', offline: 'partial', permissions: ['notifications'], name: L('Arrival Timer', 'చేరిక టైమర్', 'पहुँच टाइमर'),
    aka: ['arrival timer', 'reach home timer', 'missed check in', 'timer', 'చేరిక', 'पहुँच टाइमर'],
    say: L('Set when you expect to arrive. If you have not tapped "I am safe" by then, the app asks if you are okay and then alerts your contacts.', 'మీరు ఎప్పుడు చేరాలో సెట్ చేయండి. అప్పటికి "నేను సురక్షితం" నొక్కకపోతే యాప్ అడిగి, తర్వాత మీ వాళ్లకు అలర్ట్ పంపుతుంది.', 'पहुँचने का समय सेट करें। तब तक "मैं सुरक्षित हूँ" न दबाया तो ऐप पूछेगा और फिर आपके लोगों को अलर्ट भेजेगा।'),
    steps: ['Open Protect → Arrival Timer.', 'Pick the time and start.', 'Tap "I am safe" when you reach.'],
    trouble: ["No alert came: allow notifications in Permissions."],
    related: ['walk', 'night-drop'] },
  { id: 'fake-call', group: 'protect', status: 'ready', offline: 'full', name: L('Fake Call', 'ఫేక్ కాల్', 'फ़ेक कॉल'),
    aka: ['fake call', 'pretend call', 'make the phone ring', 'escape', 'get away', 'leave the situation', 'ఫేక్ కాల్', 'నకిలీ కాల్', 'नकली कॉल', 'फ़ेक कॉल', 'jhoothi call', 'nakili call'],
    say: L('Fake Call makes your phone ring with a caller name you choose, so you have a reason to leave. It is not a real call.', 'ఫేక్ కాల్ మీరు ఎంచుకున్న పేరుతో ఫోన్ మోగిస్తుంది, అక్కడి నుండి వెళ్లడానికి కారణం దొరుకుతుంది. ఇది నిజమైన కాల్ కాదు.', 'फ़ेक कॉल आपकी चुनी हुई कॉलर नेम से फ़ोन बजाता है ताकि आपके पास निकलने का बहाना हो। यह असली कॉल नहीं है।'),
    steps: ['Open Protect → Fake Call, or the Fake call quick action on Home.', 'Answer the ringing screen and talk as if it were real.', 'End it with the red button.'],
    trouble: ["The call did not ring: check the phone is not on silent or Do Not Disturb."],
    related: ['walk'] },
  { id: 'contacts', group: 'protect', status: 'ready', offline: 'full', permissions: ['contacts'], account: 'optional', name: L('Trusted Contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क'),
    aka: ['కాంటాక్ట్స్', 'కాంటాక్ట్‌లు', 'कॉन्टैक्ट्स', 'कॉन्टैक्ट', 'इमरजेंसी कॉन्टैक्ट', 'trusted contacts', 'contacts', 'emergency contact', 'emergency contacts', 'add contact', 'add my mother', 'add my sister', 'add my husband', 'contact order', 'escalation order', 'invite contact', 'kontakt', 'కాంటాక్ట్', 'నమ్మకమైన', 'संपर्क', 'भरोसेमंद', 'contact add', 'contact jodo', 'contact cheyyi'],
    say: L('Trusted Contacts are the people your SOS alerts, in order: contact 1 first, then 2, then 3, then 112. Add a name, phone number and relation, or pick from your phonebook. You can invite a contact so they can follow your live location.', 'నమ్మకమైన కాంటాక్టులు మీ SOS అలర్ట్ పంపే వ్యక్తులు, క్రమంలో: మొదట 1, తర్వాత 2, 3, ఆ తర్వాత 112. పేరు, ఫోన్, సంబంధం జోడించండి లేదా ఫోన్‌బుక్ నుండి ఎంచుకోండి. మీ లైవ్ లొకేషన్ చూడడానికి కాంటాక్ట్‌ను ఆహ్వానించవచ్చు.', 'भरोसेमंद संपर्क वे लोग हैं जिन्हें आपका SOS क्रम से जाता है: पहले 1, फिर 2, फिर 3, फिर 112। नाम, फ़ोन और रिश्ता जोड़ें या फ़ोनबुक से चुनें। संपर्क को आमंत्रित कर सकती हैं ताकि वे आपकी लाइव लोकेशन देख सकें।'),
    steps: ['Open Protect → Trusted Contacts.', 'Tap "Pick from phonebook", or type a name, phone number and relation, then tap Add contact.', 'The order is the escalation order; add at least two people.', 'To let a contact follow your live location: sign in, tap Live tracking access, then Send invite and share the link; they accept it in their own account.'],
    trouble: ['Phonebook does not open: allow Contacts in Permissions, or type the number.'],
    related: ['sos', 'walk', 'my-account'] },
  { id: 'helplines', group: 'protect', status: 'ready', offline: 'full', name: L('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'),
    aka: ['helpline', 'helplines', 'phone numbers', 'women helpline', 'police number', 'ambulance number', 'హెల్ప్‌లైన్', 'हेल्पलाइन', 'number batao'],
    say: L('Helplines lists 112 (emergency), 181 (women), 1098 (children), 1930 (cyber fraud), 108 (ambulance), 14416 (Tele-MANAS) and 15100 (free legal aid). Tap one to call.', 'హెల్ప్‌లైన్లు: 112 (అత్యవసరం), 181 (మహిళలు), 1098 (పిల్లలు), 1930 (సైబర్ మోసం), 108 (అంబులెన్స్), 14416 (టెలి-మానస్), 15100 (ఉచిత న్యాయ సహాయం). కాల్ చేయడానికి నొక్కండి.', 'हेल्पलाइन: 112 (आपात), 181 (महिला), 1098 (बच्चे), 1930 (साइबर धोखा), 108 (एम्बुलेंस), 14416 (टेली-मानस), 15100 (मुफ़्त कानूनी मदद)। कॉल के लिए दबाएँ।'),
    steps: ['Open Protect → Helplines (it is also in the Sakhi tab).', 'Tap a helpline to open the dialler.'],
    trouble: ["A number did not dial: check that the phone has signal and is not in flight mode, then tap again."],
    related: ['sos', 'legal'] },
  { id: 'history', group: 'protect', status: 'ready', offline: 'full', name: L('SOS History', 'SOS చరిత్ర', 'SOS इतिहास'),
    aka: ['old sos', 'previous sos', 'sos alerts', 'old alerts', 'sos history', 'past sos', 'previous alerts', 'incident history', 'report of sos', 'చరిత్ర', 'इतिहास'],
    say: L('SOS History lists your past alerts with time, place and what triggered them. You can share a report after reviewing it.', 'SOS చరిత్రలో మీ పాత అలర్ట్‌లు సమయం, స్థలం, కారణంతో ఉంటాయి. సమీక్షించి రిపోర్ట్ పంచుకోవచ్చు.', 'SOS इतिहास में आपके पुराने अलर्ट समय, जगह और कारण के साथ हैं। देखकर रिपोर्ट शेयर कर सकती हैं।'),
    steps: ['Open Protect → SOS History.', 'Tap "Share report (review first)" to share one.', '"Private: check with PIN" shows anything private, such as a running silent SOS.'],
    trouble: ["An SOS is missing: SOS History shows only alerts from this phone."],
    related: ['sos', 'silent-sos'] },
  { id: 'offline', group: 'protect', status: 'ready', offline: 'full', name: L('Offline Safety', 'ఆఫ్‌లైన్ భద్రత', 'ऑफ़लाइन सुरक्षा'),
    aka: ['ఇంటర్నెట్ లేకపోతే', 'नेट के बिना', 'offline', 'without internet', 'no internet', 'no network', 'airplane mode', 'sync', 'ఇంటర్నెట్ లేకుండా', 'बिना इंटरनेट', 'net nahi'],
    say: L('Without internet, SOS still works: it is saved on the phone, location keeps being recorded, the SMS needs only phone signal, and the server copy syncs when the connection returns. The map, helplines, laws and Sakhi also work offline.', 'ఇంటర్నెట్ లేకపోయినా SOS పనిచేస్తుంది: ఫోన్‌లో సేవ్ అవుతుంది, లొకేషన్ నమోదవుతుంది, SMSకి ఫోన్ సిగ్నల్ చాలు, కనెక్షన్ వచ్చాక సర్వర్‌కు సింక్ అవుతుంది. మ్యాప్, హెల్ప్‌లైన్లు, చట్టాలు, సఖి కూడా ఆఫ్‌లైన్‌లో పనిచేస్తాయి.', 'बिना इंटरनेट भी SOS चलता है: फ़ोन पर सेव होता है, लोकेशन दर्ज होती रहती है, SMS के लिए फ़ोन सिग्नल काफ़ी है, और कनेक्शन लौटने पर सर्वर से सिंक होता है। मैप, हेल्पलाइन, कानून और सखी भी ऑफ़लाइन चलते हैं।'),
    steps: ['Open Protect → Offline Safety to see what is saved on the phone and what is waiting to sync.', 'Download map packs in Offline Downloads before you travel.'],
    limits: 'Live tracking for contacts and contact replies need internet.',
    trouble: ["Map is blank offline: download the map pack for your district in Offline Downloads while on Wi-Fi."],
    related: ['downloads', 'sos'] },
  { id: 'night-drop', group: 'protect', status: 'partial', offline: 'partial', name: L('Night Drop', 'నైట్ డ్రాప్', 'नाइट ड्रॉप'),
    aka: ['night drop', 'late night travel', 'going home at night', 'night cab', 'నైట్', 'रात का सफ़र'],
    say: L('Night Drop helps you plan a late trip home: note the cab or vehicle, set an arrival timer and share the trip. It does not book cabs.', 'నైట్ డ్రాప్ రాత్రి ప్రయాణాన్ని ప్లాన్ చేయడంలో సహాయపడుతుంది: క్యాబ్ వివరాలు రాసుకోండి, చేరిక టైమర్ పెట్టండి, ప్రయాణం పంచుకోండి. ఇది క్యాబ్ బుక్ చేయదు.', 'नाइट ड्रॉप देर रात घर जाने की योजना में मदद करता है: कैब का ब्योरा लिखें, पहुँच टाइमर लगाएँ और यात्रा शेयर करें। यह कैब बुक नहीं करता।'),
    steps: ['Open Protect → Night Drop.', 'Enter where you are going and the vehicle details.', 'Start the arrival timer; tap "I am safe" when you reach.'],
    limits: 'It plans and watches the trip; it does not book a cab or get live data from cab companies.',
    related: ['arrival', 'cab', 'trips'] },
  { id: 'triggers', group: 'protect', status: 'ready', offline: 'full', name: L('Safety Triggers', 'భద్రత ట్రిగ్గర్లు', 'सुरक्षा ट्रिगर'),
    aka: ['triggers', 'shake to sos', 'fall detection', 'what starts sos', 'turn off shake', 'ట్రిగ్గర్', 'ट्रिगर'],
    say: L('Safety Triggers lets you choose what can start an SOS: holding the button, shaking the phone 3 times, a fall, sound in Safe Mode, a missed arrival timer and more. Automatic triggers always give a countdown first.', 'భద్రత ట్రిగ్గర్లలో SOS ఏవి మొదలుపెట్టాలో ఎంచుకోండి: బటన్, ఫోన్ 3 సార్లు ఊపడం, పడిపోవడం, సేఫ్ మోడ్ శబ్దం, మిస్ అయిన టైమర్. ఆటోమేటిక్ ట్రిగ్గర్లు ముందు కౌంట్‌డౌన్ ఇస్తాయి.', 'सुरक्षा ट्रिगर में चुनें कि SOS कैसे शुरू हो: बटन दबाना, फ़ोन 3 बार हिलाना, गिरना, सेफ़ मोड की आवाज़, छूटा टाइमर। अपने-आप वाले ट्रिगर पहले उलटी गिनती देते हैं।'),
    steps: ['Open Protect → Safety Triggers.', 'Switch each trigger on or off.'],
    related: ['safe-mode', 'voice'] },
  { id: 'accessibility', group: 'protect', status: 'ready', offline: 'full', name: L('Accessibility', 'యాక్సెసిబిలిటీ', 'सुलभता'),
    aka: ['accessibility', 'bigger text', 'large text', 'reduce motion', 'screen reader', 'talkback', 'voiceover', 'పెద్ద అక్షరాలు', 'बड़े अक्षर'],
    say: L('Accessibility lets you make text bigger and reduce motion. Every button has a screen-reader label, and Telugu and Hindi use clear fonts.', 'యాక్సెసిబిలిటీలో అక్షరాలు పెద్దవి చేయవచ్చు, కదలికలు తగ్గించవచ్చు. ప్రతి బటన్‌కు స్క్రీన్-రీడర్ లేబుల్ ఉంది.', 'सुलभता में अक्षर बड़े कर सकती हैं और हलचल कम कर सकती हैं। हर बटन पर स्क्रीन-रीडर लेबल है।'),
    steps: ['Open Protect → Accessibility.', 'Choose a text size and turn Reduce motion on if you like.'],
    related: ['settings'] },

  /* ───── Locate ───── */
  { id: 'map', group: 'locate', status: 'ready', offline: 'partial', permissions: ['location'], name: L('Safe Map', 'సేఫ్ మ్యాప్', 'सेफ मैप'),
    aka: ['map', 'safe map', 'nearby police', 'where am i', 'am i safe here', 'safety score', 'మ్యాప్', 'मैप', 'naksha'],
    say: L('Safe Map shows where you are, nearby police, hospitals and One Stop Centres, and a safety score for the area. Help points are labelled verified or unverified.', 'సేఫ్ మ్యాప్ మీరు ఎక్కడ ఉన్నారో, దగ్గరి పోలీస్, ఆసుపత్రులు, వన్ స్టాప్ సెంటర్లు, ఆ ప్రాంత భద్రత స్కోర్ చూపిస్తుంది. సహాయ కేంద్రాలకు ధృవీకరించిన/కాని అని గుర్తు ఉంటుంది.', 'सेफ मैप दिखाता है कि आप कहाँ हैं, पास के पुलिस, अस्पताल, वन स्टॉप सेंटर और इलाक़े का सुरक्षा स्कोर। मदद केंद्रों पर सत्यापित/असत्यापित लिखा होता है।'),
    steps: ['Tap the Safe Map tab.', 'Search for police, PHC or One Stop Centre.', 'Download your area in Offline Downloads to use the map without internet.'],
    limits: 'Many help points are not verified yet; check before relying on one.',
    trouble: ["Map is blank: you are offline without a downloaded map pack; get one in Offline Downloads on Wi-Fi.","Your dot is missing: allow location in Permissions."],
    related: ['help-points', 'downloads', 'report'] },
  { id: 'report', group: 'locate', status: 'partial', offline: 'full', name: L('Report an Incident', 'సంఘటన నివేదిక', 'घटना की रिपोर्ट'),
    aka: ['report harassment', 'report on the map', 'report an incident', 'report incident', 'unsafe place', 'report area', 'mark unsafe', 'నివేదిక', 'रिपोर्ट'],
    say: L('Report an Incident lets you mark an unsafe spot with what happened. It is saved on your phone and colours your map; it is not shared with anyone yet.', 'సంఘటన నివేదికతో అసురక్షిత ప్రదేశాన్ని, ఏమి జరిగిందో గుర్తించవచ్చు. ఇది మీ ఫోన్‌లోనే సేవ్ అవుతుంది, ఇంకా ఎవరితోనూ పంచుకోబడదు.', 'घटना रिपोर्ट से असुरक्षित जगह और क्या हुआ, दर्ज कर सकती हैं। यह आपके फ़ोन पर सेव होता है, अभी किसी से शेयर नहीं होता।'),
    steps: ['Open the menu → Locate → Report an Incident.', 'Choose the type, add a short note and save.'],
    limits: 'Sharing reports with the community needs the server and is not live yet.',
    trouble: ["Report not sent: you are offline; it is kept on this phone and sent when you are back online."],
    related: ['map', 'complaint'] },
  { id: 'route', group: 'locate', status: 'partial', offline: 'full', name: L('Safer Routes', 'సురక్షిత మార్గాలు', 'सुरक्षित रास्ते'),
    aka: ['safer route', 'safe route', 'which way is safe', 'route', 'మార్గం', 'रास्ता'],
    say: L('Safer Routes gives a straight-line check between two places and nearby help points. It cannot plan real roads yet, and no route is guaranteed safe.', 'సురక్షిత మార్గాలు రెండు ప్రదేశాల మధ్య సరళరేఖ దూరం, దగ్గరి సహాయ కేంద్రాలు చూపిస్తుంది. నిజమైన రోడ్డు మార్గం ఇంకా లేదు, ఏ మార్గమూ పూర్తిగా సురక్షితం అని చెప్పలేం.', 'सुरक्षित रास्ते दो जगहों के बीच सीधी दूरी और पास के मदद केंद्र दिखाता है। असली सड़क रास्ता अभी नहीं है, और कोई रास्ता पक्का सुरक्षित नहीं कहा जा सकता।'),
    steps: ['Open the menu → Locate → Safer Routes.', 'Pick start and destination.'],
    limits: 'Road routes, times and alternatives come from Mappls when the maps service is set up; live traffic only for cab, auto or car in India. Otherwise it shows a straight-line estimate.',
    trouble: ["No route shown: you need a location fix and, offline, a downloaded map pack."],
    related: ['map', 'walk'] },
  { id: 'trips', group: 'locate', status: 'ready', offline: 'partial', name: L('Live Trips', 'లైవ్ ట్రిప్స్', 'लाइव ट्रिप'),
    aka: ['share my trip', 'share trip', 'share my ride', 'trip live', 'trips', 'live trip', 'my trips', 'trip log', 'ట్రిప్', 'यात्रा'],
    say: L('Live Trips keeps a log of your trips with vehicle details and lets you share a trip with your contacts.', 'లైవ్ ట్రిప్స్ వాహన వివరాలతో మీ ప్రయాణాల లాగ్ ఉంచుతుంది, ప్రయాణాన్ని మీ వాళ్లతో పంచుకోవచ్చు.', 'लाइव ट्रिप गाड़ी के ब्योरे के साथ आपकी यात्राओं का लॉग रखता है और यात्रा अपने लोगों से शेयर करने देता है।'),
    steps: ['Open the menu → Locate → Live Trips.', 'Add a trip with where you are going and the vehicle.', 'Share it, and end it when you arrive.'],
    trouble: ["Contacts cannot follow the trip: sign in and invite them in Live tracking access."],
    related: ['cab', 'walk'] },
  { id: 'cab', group: 'locate', status: 'partial', offline: 'partial', name: L('Cab Tracking', 'క్యాబ్ ట్రాకింగ్', 'कैब ट्रैकिंग'),
    aka: ['cab', 'taxi', 'auto', 'ola', 'uber', 'vehicle number', 'driver details', 'క్యాబ్', 'कैब', 'auto number'],
    say: L('Cab Tracking lets you note the vehicle number and driver and share them with your contacts. It does not get live data from cab companies.', 'క్యాబ్ ట్రాకింగ్‌లో వాహన నంబర్, డ్రైవర్ వివరాలు రాసి మీ వాళ్లతో పంచుకోవచ్చు. క్యాబ్ కంపెనీల నుండి లైవ్ డేటా రాదు.', 'कैब ट्रैकिंग में गाड़ी नंबर और ड्राइवर लिखकर अपने लोगों से शेयर कर सकती हैं। कैब कंपनियों से लाइव डेटा नहीं आता।'),
    steps: ['Open the menu → Locate → Cab Tracking.', 'Type the vehicle number and driver name, then share.'],
    limits: 'It keeps and shares the details you type; it has no live connection to cab companies.',
    related: ['trips', 'night-drop'] },
  { id: 'safe-spaces', group: 'locate', status: 'ready', offline: 'full', name: L('Safe Spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित जगहें'),
    aka: ['safe space', 'safe places', 'where can i go', 'shelter', 'సురక్షిత ప్రదేశం', 'सुरक्षित जगह'],
    say: L('Safe Spaces lists places you could go to, such as shelters and centres. Each one says whether it is verified; unverified places are not confirmed safe.', 'సురక్షిత ప్రదేశాలు ఆశ్రయాలు, కేంద్రాల వంటి వెళ్లదగిన ప్రదేశాలు చూపిస్తుంది. ప్రతి దానికి ధృవీకరించిందా లేదా అని ఉంటుంది.', 'सुरक्षित जगहें आश्रय और केंद्र जैसी जगहें दिखाता है। हर जगह पर लिखा है कि सत्यापित है या नहीं।'),
    steps: ['Open the menu → Locate → Safe Spaces.', 'Tap a place to see it on the map.'],
    related: ['help-points', 'map'] },
  { id: 'help-points', group: 'locate', status: 'ready', offline: 'full', name: L('Nearby Help Points', 'దగ్గరి సహాయ కేంద్రాలు', 'पास के मदद केंद्र'),
    aka: ['help points', 'nearest police', 'nearest hospital', 'one stop centre', 'phc', 'nearby help', 'సహాయ కేంద్రం', 'मदद केंद्र'],
    say: L('Nearby Help Points shows police stations, 24×7 PHCs, One Stop Centres and shelters nearest to you, each marked verified or unverified. It works offline.', 'దగ్గరి సహాయ కేంద్రాలు మీకు దగ్గరలో ఉన్న పోలీస్ స్టేషన్లు, 24×7 PHCలు, వన్ స్టాప్ సెంటర్లు, ఆశ్రయాలు చూపిస్తుంది. ఆఫ్‌లైన్‌లోనూ పనిచేస్తుంది.', 'पास के मदद केंद्र नज़दीकी पुलिस थाने, 24×7 PHC, वन स्टॉप सेंटर और आश्रय दिखाता है। ऑफ़लाइन भी चलता है।'),
    steps: ['Open the menu → Locate → Nearby Help Points.', 'Tap one for directions on the map.'],
    trouble: ["No places near you: allow location, or the list may not cover your district yet."],
    related: ['map', 'safe-spaces'] },
  { id: 'disaster', group: 'locate', status: 'partial', offline: 'full', name: L('Disaster Alerts', 'విపత్తు హెచ్చరికలు', 'आपदा चेतावनी'),
    aka: ['disaster', 'cyclone', 'flood', 'storm warning', 'tufan', 'తుఫాను', 'వరద', 'चक्रवात', 'बाढ़'],
    say: L('Disaster Alerts has cyclone and flood safety steps. It has no live alert feed yet, so it never shows an alert it cannot confirm; follow official IMD and APSDMA warnings.', 'విపత్తు హెచ్చరికల్లో తుఫాను, వరద భద్రత సూచనలు ఉన్నాయి. ఇంకా లైవ్ హెచ్చరికలు లేవు; IMD, APSDMA అధికారిక హెచ్చరికలను అనుసరించండి.', 'आपदा चेतावनी में चक्रवात और बाढ़ की सुरक्षा बातें हैं। अभी लाइव चेतावनी नहीं आती; IMD और APSDMA की आधिकारिक चेतावनी मानें।'),
    steps: ['Open the menu → Locate → Disaster Alerts.', 'Read the preparation checklist.'],
    limits: 'No IMD / APSDMA feed is connected yet.',
    related: ['help-points'] },
  { id: 'child-qr', group: 'locate', status: 'ready', offline: 'full', name: L('Child Safety QR', 'చైల్డ్ సేఫ్టీ QR', 'बच्चे का सुरक्षा QR'),
    aka: ['child qr', 'qr code', 'qr tag', 'lost child tag', 'school bag tag', 'QR', 'క్యూఆర్'],
    say: L('Child Safety QR makes a QR tag for your child\'s bag or ID card. Someone who finds your child can scan it to reach you; it shows no private details, and you can replace the code any time.', 'చైల్డ్ సేఫ్టీ QR మీ బిడ్డ బ్యాగ్ లేదా ID కార్డుకు QR ట్యాగ్ తయారు చేస్తుంది. మీ బిడ్డను కనుగొన్నవారు స్కాన్ చేసి మిమ్మల్ని సంప్రదించవచ్చు; ప్రైవేట్ వివరాలు చూపదు, ఎప్పుడైనా కోడ్ మార్చవచ్చు.', 'बच्चे का सुरक्षा QR बच्चे के बैग या ID कार्ड के लिए QR टैग बनाता है। बच्चे को पाने वाला स्कैन करके आपसे संपर्क कर सकता है; निजी जानकारी नहीं दिखती और कोड कभी भी बदल सकती हैं।'),
    steps: ['Add your child in Children Profiles first.', 'Open the menu → Locate → Child Safety QR and pick the child.', 'Print or save the QR; tap Replace code if it is lost.'],
    limits: 'Scan alerts to your phone need the server.',
    related: ['children', 'missing-child'] },

  /* ───── Nurture ───── */
  { id: 'mother', group: 'nurture', status: 'ready', offline: 'full', name: L('Maternal Dashboard', 'తల్లి డాష్‌బోర్డ్', 'मातृ डैशबोर्ड'),
    aka: ['maternal', 'mother', 'pregnancy care', 'amma', 'mother tab', 'తల్లి', 'माँ', 'maa'],
    say: L('The Maternal Dashboard brings together your pregnancy week, danger signs, vaccines, nutrition and Manasu mood check-ins.', 'తల్లి డాష్‌బోర్డ్‌లో గర్భ వారం, ప్రమాద సంకేతాలు, టీకాలు, పోషణ, మనసు మూడ్ చెక్-ఇన్ ఒకే చోట ఉంటాయి.', 'मातृ डैशबोर्ड में गर्भ का हफ़्ता, ख़तरे के संकेत, टीके, पोषण और मनसु मूड चेक-इन एक जगह हैं।'),
    steps: ['Open the More tab → Maternal Dashboard (or menu → Nurture).'], related: ['pregnancy', 'danger', 'vaccines'] },
  { id: 'pregnancy', group: 'nurture', status: 'ready', offline: 'full', name: L('Pregnancy Tracker', 'గర్భ ట్రాకర్', 'गर्भ ट्रैकर'),
    aka: ['pregnancy', 'pregnancy week', 'due date', 'how many weeks', 'lmp', 'garbham', 'గర్భం', 'गर्भ', 'pregnant tracker'],
    say: L('Pregnancy Tracker works out your pregnancy week and due date from the first day of your last period, and shows what to watch for this week.', 'గర్భ ట్రాకర్ చివరి నెలసరి మొదటి రోజు నుండి గర్భ వారం, డెలివరీ తేదీ లెక్కిస్తుంది, ఈ వారం ఏమి గమనించాలో చూపిస్తుంది.', 'गर्भ ट्रैकर आख़िरी माहवारी के पहले दिन से गर्भ का हफ़्ता और डिलीवरी की तारीख़ निकालता है और बताता है इस हफ़्ते क्या देखें।'),
    steps: ['Open menu → Nurture → Pregnancy Tracker.', 'Enter the first day of your last period (or your due date).', 'Check the danger signs whenever something feels wrong.'],
    related: ['danger', 'nutrition', 'medical'] },
  { id: 'medical', group: 'nurture', status: 'ready', offline: 'full', name: L('Medical ID', 'మెడికల్ ID', 'मेडिकल ID'),
    aka: ['medical details', 'medical info', 'medical information', 'health details', 'medical id', 'blood group', 'allergies', 'medical card', 'my medicines', 'మెడికల్', 'मेडिकल', 'blood group kaha'],
    say: L('Medical ID holds your blood group, allergies, conditions and medicines. It is added to a Medical SOS so helpers know what to do.', 'మెడికల్ IDలో బ్లడ్ గ్రూప్, అలర్జీలు, వ్యాధులు, మందులు ఉంటాయి. మెడికల్ SOSలో ఇవి జోడించబడతాయి.', 'मेडिकल ID में ब्लड ग्रुप, एलर्जी, बीमारियाँ और दवाइयाँ होती हैं। मेडिकल SOS में ये जोड़ी जाती हैं।'),
    steps: ['Open menu → Nurture → Medical ID.', 'Fill in what you want helpers to know and save.'],
    trouble: ["Lock screen does not show it: the Medical ID is inside the app; add it to the phone's own emergency info too."],
    related: ['sos', 'pregnancy'] },
  { id: 'danger', group: 'nurture', status: 'ready', offline: 'full', name: L('Danger Signs', 'ప్రమాద సంకేతాలు', 'ख़तरे के संकेत'),
    aka: ['danger signs', 'pregnancy problem', 'baby not feeding', 'bleeding in pregnancy', 'warning signs', 'mcp card', 'ప్రమాద సంకేతాలు', 'ख़तरे के संकेत'],
    say: L('Danger Signs lists the warning signs from the government MCP card for pregnancy and newborns, with what to do and whom to call (108 or 102). It is not a diagnosis.', 'ప్రమాద సంకేతాలు ప్రభుత్వ MCP కార్డులోని గర్భం, నవజాత శిశువు హెచ్చరికలు, ఏమి చేయాలి, ఎవరికి కాల్ చేయాలి (108 లేదా 102) చూపిస్తుంది. ఇది రోగ నిర్ధారణ కాదు.', 'ख़तरे के संकेत सरकारी MCP कार्ड से गर्भ और नवजात की चेतावनियाँ, क्या करें और किसे कॉल करें (108 या 102) बताता है। यह जाँच या निदान नहीं है।'),
    steps: ['Open menu → Nurture → Danger Signs.', 'Tick what you see; if any sign matches, go to a 24×7 PHC or call 108 / 102 now.'],
    related: ['pregnancy', 'help-points'] },
  { id: 'vaccines', group: 'nurture', status: 'ready', offline: 'full', permissions: ['notifications'], name: L('Vaccination Calendar', 'టీకాల క్యాలెండర్', 'टीकाकरण कैलेंडर'),
    aka: ['వ్యాక్సిన్', 'వ్యాక్సిన్లు', 'वैक्सीन', 'vaccination', 'vaccine', 'vaccines', 'immunisation', 'baby vaccine', 'tika', 'teeka', 'టీకాలు', 'టీకాల', 'टीका', 'टीके', 'vaccine details'],
    say: L('Vaccination Calendar shows each vaccine your child needs, when it is due, and which are overdue. Mark a dose as given when it is done.', 'టీకాల క్యాలెండర్ మీ బిడ్డకు కావాల్సిన ప్రతి టీకా, ఎప్పుడు వేయాలో, ఏవి ఆలస్యమయ్యాయో చూపిస్తుంది. వేసిన తర్వాత "ఇచ్చారు" అని గుర్తించండి.', 'टीकाकरण कैलेंडर बच्चे का हर टीका, कब लगना है और कौन-सा देर से है, दिखाता है। लगने के बाद "लग गया" चिह्नित करें।'),
    steps: ['Add your child with date of birth in Children Profiles.', 'Open menu → Nurture → Vaccination Calendar.', 'Tap a vaccine when it is given to mark it done.'],
    trouble: ["The list is empty: add your child in Children Profiles first; dates come from the date of birth.","No reminders: allow notifications in Permissions."],
    related: ['children', 'mother'] },
  { id: 'nutrition', group: 'nurture', status: 'ready', offline: 'full', name: L('Nutrition / Poshan Thali', 'పోషణ / పోషణ్ థాళీ', 'पोषण / पोषण थाली'),
    aka: ['nutrition', 'food in pregnancy', 'what to eat', 'diet', 'poshan', 'thali', 'iron', 'పోషణ', 'ఆహారం', 'पोषण', 'खाना'],
    say: L('Nutrition / Poshan Thali shows simple local meals for pregnancy and breastfeeding, rich in iron, protein and calcium.', 'పోషణ్ థాళీ గర్భం, పాలిచ్చే సమయానికి ఐరన్, ప్రోటీన్, కాల్షియం ఉన్న సులభమైన స్థానిక భోజనాలు చూపిస్తుంది.', 'पोषण थाली गर्भ और स्तनपान के लिए आयरन, प्रोटीन और कैल्शियम वाले आसान स्थानीय खाने दिखाती है।'),
    steps: ['Open menu → Nurture → Nutrition.'], related: ['pregnancy'] },
  { id: 'manasu', group: 'nurture', status: 'ready', offline: 'full', name: L('Mental Wellness / Manasu', 'మనసు', 'मनसु'),
    aka: ['manasu', 'mood', 'mental health', 'feeling low', 'stress', 'mood check', 'మనసు', 'मन', 'man udaas'],
    say: L('Manasu is a private weekly mood check-in. It is not a diagnosis; if you are struggling it shows Tele-MANAS 14416 and people you can talk to.', 'మనసు ఒక ప్రైవేట్ వారపు మూడ్ చెక్-ఇన్. ఇది రోగ నిర్ధారణ కాదు; కష్టంగా ఉంటే టెలి-మానస్ 14416 చూపిస్తుంది.', 'मनसु एक निजी साप्ताहिक मूड चेक-इन है। यह निदान नहीं है; मुश्किल हो तो टेली-मानस 14416 दिखाता है।'),
    steps: ['Open menu → Nurture → Mental Wellness.', 'Answer the few questions for this week; your answers stay on the phone.'],
    related: ['helplines'] },
  { id: 'asha', group: 'nurture', status: 'partial', offline: 'partial', name: L('ASHA Connect', 'ఆశా కనెక్ట్', 'आशा कनेक्ट'),
    aka: ['asha', 'asha worker', 'health worker', 'anganwadi', 'ఆశా', 'आशा'],
    say: L('ASHA Connect lets you keep your ASHA worker\'s details and share a summary with her yourself. Nothing is shared without you.', 'ఆశా కనెక్ట్‌లో మీ ఆశా కార్యకర్త వివరాలు ఉంచుకుని, సారాంశాన్ని మీరే పంచుకోవచ్చు. మీరు లేకుండా ఏదీ పంచుకోబడదు.', 'आशा कनेक्ट में अपनी आशा दीदी का ब्योरा रख सकती हैं और सारांश ख़ुद शेयर कर सकती हैं। आपके बिना कुछ शेयर नहीं होता।'),
    steps: ['Open menu → Nurture → ASHA Connect.', 'Add her name and number; tap Share summary when you choose.'],
    limits: 'A direct link to the ASHA through the server is not live yet.',
    related: ['mother', 'vaccines'] },
  { id: 'children', group: 'nurture', status: 'ready', offline: 'full', name: L('Children Profiles', 'పిల్లల ప్రొఫైల్స్', 'बच्चों की प्रोफ़ाइल'),
    aka: ['children', 'add child', 'add my baby', 'child profile', 'my kids', 'పిల్లలు', 'బిడ్డ', 'बच्चे', 'बच्चा जोड़ें', 'baby add'],
    say: L('Children Profiles is where you add each child with name and date of birth. The vaccination calendar and the Child Safety QR use these profiles.', 'పిల్లల ప్రొఫైల్స్‌లో ప్రతి బిడ్డ పేరు, పుట్టిన తేదీ జోడించండి. టీకాల క్యాలెండర్, చైల్డ్ సేఫ్టీ QR ఈ ప్రొఫైల్స్ వాడతాయి.', 'बच्चों की प्रोफ़ाइल में हर बच्चे का नाम और जन्म तारीख़ जोड़ें। टीकाकरण कैलेंडर और सुरक्षा QR इन्हीं से चलते हैं।'),
    steps: ['Open menu → Nurture → Children Profiles.', 'Tap Add child, enter the name and date of birth, and save.', 'Edit or remove a child any time.'],
    trouble: ["Vaccines not showing: check the child's date of birth."],
    related: ['vaccines', 'child-qr', 'kids'] },
  { id: 'kids', group: 'nurture', status: 'ready', offline: 'full', name: L('Kids\' Safety Mode', 'పిల్లల భద్రత మోడ్', 'बच्चों का सुरक्षा मोड'),
    aka: ['kids safety', 'good touch bad touch', 'teach my child safety', 'child lessons', 'పిల్లల భద్రత', 'बच्चों की सुरक्षा'],
    say: L('Kids\' Safety Mode has simple safety stories for children: good touch and bad touch, saying no, and whom to tell.', 'పిల్లల భద్రత మోడ్‌లో పిల్లలకు సులభమైన భద్రత కథలు ఉన్నాయి: మంచి స్పర్శ, చెడు స్పర్శ, "వద్దు" అనడం, ఎవరికి చెప్పాలి.', 'बच्चों के सुरक्षा मोड में आसान सुरक्षा कहानियाँ हैं: अच्छा और बुरा स्पर्श, "ना" कहना और किसे बताना है।'),
    steps: ['Open menu → Nurture → Kids\' Safety Mode and read the stories together.'], related: ['children', 'missing-child'] },

  /* ───── Empower ───── */
  { id: 'sakhi', group: 'empower', status: 'ready', offline: 'full', name: L('Sakhi AI Assistant', 'సఖి', 'सखी'),
    aka: ['sakhi', 'assistant', 'ai', 'chat', 'ask a question', 'talk to sakhi', 'సఖి', 'सखी'],
    say: L('Sakhi answers questions about safety, laws, schemes, health and this app in Telugu, Hindi or English. She runs fully on your phone; nothing you say is uploaded.', 'సఖి భద్రత, చట్టాలు, పథకాలు, ఆరోగ్యం, ఈ యాప్ గురించి తెలుగు, హిందీ, ఇంగ్లీషులో జవాబిస్తుంది. పూర్తిగా మీ ఫోన్‌లోనే పనిచేస్తుంది; మీరు చెప్పేది ఎక్కడికీ వెళ్లదు.', 'सखी सुरक्षा, कानून, योजनाएँ, सेहत और इस ऐप के सवालों के जवाब तेलुगु, हिंदी या अंग्रेज़ी में देती है। पूरी तरह आपके फ़ोन पर चलती है; आपकी बात कहीं नहीं जाती।'),
    steps: ['Tap the Sakhi tab.', 'Type, or on iPhone tap the orb and talk.', 'Tap an action card (for example Open, Call, Check this message) when you want her to do it.'],
    trouble: ["Voice does not work: allow the microphone, or type instead."],
    related: ['scam', 'legal', 'schemes'] },
  { id: 'scam', group: 'empower', status: 'ready', offline: 'full', name: L('Scam Detection', 'మోసం తనిఖీ', 'धोखाधड़ी जाँच'),
    aka: ['scam', 'fraud', 'check message', 'is this a scam', 'otp', 'digital arrest', 'fake call from police', 'మోసం', 'స్కామ్', 'धोखा', 'ठगी', 'fraud check'],
    say: L('Scam Detection checks a message or call script for scam signs such as OTP requests, "digital arrest" threats or fake prizes, explains the red flags and what to do. The check happens on your phone.', 'మోసం తనిఖీ ఒక మెసేజ్‌లో OTP అడగడం, "డిజిటల్ అరెస్ట్" బెదిరింపు, నకిలీ బహుమతి వంటి మోసం సంకేతాలు చూసి, ఏమి చేయాలో చెబుతుంది. తనిఖీ మీ ఫోన్‌లోనే జరుగుతుంది.', 'धोखाधड़ी जाँच किसी मैसेज में OTP माँगना, "डिजिटल अरेस्ट" धमकी या नक़ली इनाम जैसे संकेत देखकर बताती है कि क्या करें। जाँच आपके फ़ोन पर ही होती है।'),
    steps: ['Open the Sakhi tab → Scam check, or menu → Empower → Scam Detection.', 'Paste the message and tap Check.', 'Never share an OTP or PIN. If money was taken, call 1930 at once.'],
    trouble: ["No warning but you still feel unsure: never share an OTP or PIN, and call the organisation on a number you find yourself."],
    related: ['online-harm', 'complaint'] },
  { id: 'missing-child', group: 'empower', status: 'ready', offline: 'full', name: L('Missing Child Assistance', 'తప్పిపోయిన బిడ్డ సహాయం', 'गुमशुदा बच्चा सहायता'),
    aka: ['missing child', 'lost child', 'child missing', 'cannot find my child', 'తప్పిపోయిన', 'गुमशुदा', 'baccha kho gaya'],
    say: L('Missing Child Assistance gives a first-hour checklist: call 112 and 1098, the details police need, and a card with your child\'s details ready to share.', 'తప్పిపోయిన బిడ్డ సహాయం మొదటి గంట చెక్‌లిస్ట్ ఇస్తుంది: 112, 1098కి కాల్, పోలీసులకు కావాల్సిన వివరాలు, పంచుకోవడానికి బిడ్డ వివరాల కార్డు.', 'गुमशुदा बच्चा सहायता पहले घंटे की सूची देती है: 112 और 1098 पर कॉल, पुलिस को चाहिए ब्योरा, और शेयर करने के लिए बच्चे का कार्ड।'),
    steps: ['Call 112 first.', 'Open menu → Empower → Missing Child Assistance and follow the checklist.', 'Share the child card only with police and people you trust.'],
    related: ['children', 'child-qr'] },
  { id: 'online-harm', group: 'empower', status: 'ready', offline: 'full', name: L('Online Abuse Protection', 'ఆన్‌లైన్ వేధింపుల రక్షణ', 'ऑनलाइन उत्पीड़न सुरक्षा'),
    aka: ['online abuse', 'morphed photo', 'cyber harassment', 'blackmail online', 'sextortion', 'fake profile', 'ఆన్‌లైన్ వేధింపు', 'ऑनलाइन उत्पीड़न'],
    say: L('Online Abuse Protection helps you save evidence, report the account, secure your accounts and draft a cybercrime complaint (cybercrime.gov.in or 1930).', 'ఆన్‌లైన్ వేధింపుల రక్షణ సాక్ష్యం దాచడం, అకౌంట్‌ను రిపోర్ట్ చేయడం, మీ అకౌంట్లను భద్రపరచడం, సైబర్ ఫిర్యాదు రాయడంలో సహాయపడుతుంది.', 'ऑनलाइन उत्पीड़न सुरक्षा सबूत सहेजने, अकाउंट रिपोर्ट करने, अपने अकाउंट सुरक्षित करने और साइबर शिकायत लिखने में मदद करती है।'),
    steps: ['Open menu → Empower → Online Abuse Protection.', 'Take screenshots and save them in the Vault.', 'Draft a cyber complaint and report at cybercrime.gov.in or call 1930.'],
    related: ['vault', 'complaint', 'scam'] },
  { id: 'tracker-scan', group: 'empower', status: 'partial', offline: 'full', name: L('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन'),
    aka: ['tracker', 'airtag', 'air tag', 'smarttag', 'tile tracker', 'being tracked', 'hidden tracker', 'gps tracker', 'someone is tracking me', 'bluetooth scan', 'ట్రాకర్', 'ट्रैकर'],
    say: L('Tracker Scan uses Bluetooth to look for AirTags, SmartTags, Tiles and other item trackers, and warns you when the same one keeps moving with you. On iPhone, AirTags are left to the iPhone\'s own alert.', 'ట్రాకర్ స్కాన్ బ్లూటూత్‌తో AirTag, SmartTag, Tile వంటి ట్రాకర్లను వెతుకుతుంది; ఒకటే ట్రాకర్ మీతో కదులుతుంటే హెచ్చరిస్తుంది.', 'ट्रैकर स्कैन ब्लूटूथ से AirTag, SmartTag, Tile जैसे ट्रैकर ढूँढता है, और एक ही ट्रैकर आपके साथ चलता रहे तो चेतावनी देता है।'),
    steps: ['Open Tracker Scan and tap "Scan now" (about 30 seconds); allow Bluetooth when asked.', 'For a real check keep "Watch while I travel" on as you move: a tag is flagged only when it keeps appearing for 10+ minutes while you move.', 'Tap "This is mine" on your own tags so they are ignored.', 'If one is flagged: do not destroy it, photograph it, save it in the Vault and call 112 or 1930.'],
    permissions: ['location'],
    limits: 'Scans only while the app is open. iPhone does not let apps see AirTags reliably, so iPhone uses its own AirTag alert. Browsers cannot scan Bluetooth.',
    trouble: ['Nothing found: that is the usual result; scan again while travelling.', 'Bluetooth is off or not allowed: turn it on and allow MOTHER:001 in Settings.'],
    related: ['privacy-check', 'online-harm', 'vault'] },
  { id: 'privacy-check', group: 'empower', status: 'ready', offline: 'full', name: L('Phone Privacy Check', 'ఫోన్ గోప్యత తనిఖీ', 'फ़ोन प्राइवेसी जाँच'),
    aka: ['spyware', 'stalkerware', 'is my phone hacked', 'phone hacked', 'someone reads my messages', 'my husband watches my phone', 'location sharing', 'safety check', 'privacy check', 'స్పైవేర్', 'फ़ोन हैक', 'जासूसी ऐप'],
    say: L('Phone Privacy Check walks you through the signs that someone is watching your phone: hidden admin or accessibility apps, location sharing, unknown devices on your account and a weak screen lock.', 'ఫోన్ గోప్యత తనిఖీ ఎవరైనా మీ ఫోన్‌ను గమనిస్తున్నారా అనే సంకేతాలను చూపిస్తుంది: దాచిన యాప్‌లు, లొకేషన్ షేరింగ్, తెలియని పరికరాలు, బలహీనమైన లాక్.', 'फ़ोन प्राइवेसी जाँच बताती है कि कोई आपका फ़ोन देख तो नहीं रहा: छिपे ऐप, लोकेशन शेयरिंग, अनजान डिवाइस और कमज़ोर स्क्रीन लॉक।'),
    steps: ['Open Phone Privacy Check.', 'Automatic checks run first (screen lock; on Android also accessibility apps, device admins and USB debugging).', 'Go through each guided item and mark it "Looks fine" or "Found something".', 'If something is wrong, think before removing it: the person may notice. Talk to 181 first and save evidence in the Vault.'],
    related: ['tracker-scan', 'online-harm', 'vault'] },
  { id: 'camera-check', group: 'empower', status: 'partial', offline: 'full', name: L('Hidden Camera Check', 'దాచిన కెమెరా తనిఖీ', 'छिपा कैमरा जाँच'),
    aka: ['hidden camera', 'spy camera', 'trial room camera', 'hotel camera', 'hostel camera', 'camera in room', 'దాచిన కెమెరా','छिपा कैमरा', 'खुफिया कैमरा'],
    say: L('Hidden Camera Check guides you through a room in trial rooms, hotels or hostels: look for lens glints with a torch, and sweep the phone\'s magnetic sensor slowly over objects. It helps you look; it cannot promise a room is clean.', 'దాచిన కెమెరా తనిఖీ ట్రయల్ రూమ్, హోటల్, హాస్టల్‌లో గదిని ఎలా చూడాలో చెబుతుంది. ఇది సహాయం మాత్రమే, హామీ కాదు.', 'छिपा कैमरा जाँच ट्रायल रूम, होटल या हॉस्टल में कमरा जाँचना सिखाती है। यह मदद है, गारंटी नहीं।'),
    steps: ['Open Hidden Camera Check and go through the room checklist.', 'Turn off the lights, shine your phone torch and look for a small blue or purple glint.', 'Use the magnetic sweep: hold still to set a baseline, then move the phone slowly over smoke detectors, clocks, chargers and mirrors.', 'Found something? Do not touch it; leave, photograph it from outside and call 112.'],
    permissions: ['motion'],
    limits: 'The magnetic sensor misses many cameras and reacts to any metal or electronics; it is a hint, not proof.',
    related: ['tracker-scan', 'helplines'] },
  { id: 'safety-plan', group: 'empower', status: 'ready', offline: 'full', pin: true, name: L('Safety Planning', 'భద్రతా ప్రణాళిక', 'सुरक्षा योजना'),
    aka: ['safety plan', 'plan to leave', 'escape plan', 'what if he hits me again', 'భద్రతా ప్రణాళిక', 'सुरक्षा योजना'],
    say: L('Safety Planning helps you write down a plan for leaving or staying safer: safe people, documents to keep ready and where to go. It is saved in the PIN-locked Vault.', 'భద్రతా ప్రణాళిక సురక్షిత వ్యక్తులు, సిద్ధంగా ఉంచాల్సిన పత్రాలు, ఎక్కడికి వెళ్లాలి వంటి ప్రణాళిక రాయడంలో సహాయపడుతుంది. ఇది PIN లాక్ ఉన్న వాల్ట్‌లో సేవ్ అవుతుంది.', 'सुरक्षा योजना सुरक्षित लोग, तैयार रखने वाले काग़ज़ और कहाँ जाना है, जैसी योजना लिखने में मदद करती है। यह PIN वाले वॉल्ट में सेव होती है।'),
    steps: ['Open menu → Empower → Safety Planning; type your PIN.', 'Answer the steps you want to; skip any you like.', 'Or ask Sakhi "help me make a safety plan".'],
    trouble: ["It asks for a PIN: the plan is locked with your normal PIN."],
    related: ['vault', 'helplines'] },
  { id: 'legal', group: 'empower', status: 'ready', offline: 'full', name: L('Legal Library', 'చట్టాల లైబ్రరీ', 'कानून लाइब्रेरी'),
    aka: ['legal library', 'laws', 'my rights', 'pwdva', 'posh act', 'bns', 'చట్టాలు', 'హక్కులు', 'कानून', 'अधिकार'],
    say: L('The Legal Library explains laws that protect women, such as the Domestic Violence Act, POSH and the BNS, in plain words with the section number. It is information, not legal advice; free legal aid is 15100.', 'చట్టాల లైబ్రరీ గృహహింస చట్టం, POSH, BNS వంటి మహిళలను రక్షించే చట్టాలను సెక్షన్ నంబర్‌తో సులభంగా వివరిస్తుంది. ఇది సమాచారం మాత్రమే; ఉచిత న్యాయ సహాయం 15100.', 'कानून लाइब्रेरी घरेलू हिंसा कानून, POSH और BNS जैसे महिलाओं की रक्षा करने वाले कानून धारा नंबर के साथ आसान शब्दों में बताती है। यह जानकारी है, कानूनी सलाह नहीं; मुफ़्त कानूनी मदद 15100।'),
    steps: ['Open the Sakhi tab → Legal library, or menu → Empower → Legal Library.', 'Search or browse by topic.'],
    related: ['complaint', 'helplines'] },
  { id: 'rights-qa', group: 'empower', status: 'ready', offline: 'full', name: L('Offline Rights Q&A', 'ఆఫ్‌లైన్ హక్కుల Q&A', 'ऑफ़लाइन अधिकार Q&A'),
    aka: ['rights qa', 'rights question', 'maternity benefit', 'posh complaint', 'domestic violence', '181', '112', '1098', 'హక్కుల ప్రశ్నలు', 'अधिकार सवाल'],
    say: L('Offline Rights Q&A matches your question in Telugu, Hindi or English to 50 curated, source-backed answers with one-tap helplines (181, 112, 1098) and read-aloud audio.', 'ఆఫ్‌లైన్ హక్కుల Q&A మీ ప్రశ్నను 50 ధృవీకరించబడిన సమాధానాలతో జతచేసి, 181/112/1098 కాల్ బటన్లు మరియు వాయిస్ చదువును అందిస్తుంది.', 'ऑफ़लाइन अधिकार Q&A आपके सवाल को 50 स्रोत-सहित उत्तरों से मिलाता है और 181/112/1098 कॉल व ऑडियो पढ़कर सुनाता है।'),
    steps: ['Open Help & Rights → Offline Rights Q&A.', 'Ask or filter by topic; tap Read aloud to hear the answer.'],
    related: ['legal', 'helplines'] },
  { id: 'maternal-care', group: 'nurture', status: 'ready', offline: 'full', name: L('Maternal & Child Care', 'తల్లి & శిశు సంరక్షణ', 'मातृ एवं शिशु देखभाल'),
    aka: ['maternal care', 'pregnancy', 'anc', 'tt', 'td', 'vaccine', 'immunisation', 'danger sign', 'phc', 'గర్భం', 'టీకా', 'गर्भावस्था', 'टीका'],
    say: L('Maternal & Child Care tracks your pregnancy timeline (ANC visits and TT/Td schedule), child immunisations with 2-day reminders, and a deterministic danger-sign check with the nearest PHC.', 'తల్లి & శిశు సంరక్షణ మీ గర్భ టైమ్‌లైన్, ANC, TT/Td టీకాలు, శిశు టీకా రిమైండర్లు మరియు ప్రమాద సంకేతాల తనిఖీని అందిస్తుంది.', 'मातृ एवं शिशु देखभाल गर्भावस्था टाइमलाइन, ANC, TT/Td टीके, शिशु टीका रिमाइंडर और खतरा संकेत जाँच प्रदान करती है।'),
    steps: ['Open Help & Rights → Maternal & Child Care.', 'Enter LMP/EDD or add a child, or run the Danger Check.'],
    related: ['helplines', 'medical'] },
  { id: 'complaint', group: 'empower', status: 'ready', offline: 'full', name: L('Complaint Generator', 'ఫిర్యాదు రచన', 'शिकायत लेखन'),
    aka: ['complaint', 'fir', 'write complaint', 'police complaint', 'posh complaint', 'cyber complaint', 'ఫిర్యాదు', 'शिकायत', 'complaint likhna'],
    say: L('Complaint Generator helps you write a police, domestic violence, POSH, cybercrime or legal-aid complaint. You review and edit the draft; nothing is sent unless you send it yourself.', 'ఫిర్యాదు రచన పోలీస్, గృహహింస, POSH, సైబర్, న్యాయ సహాయ ఫిర్యాదు రాయడంలో సహాయపడుతుంది. మీరు చదివి మార్చుకోవచ్చు; మీరే పంపకపోతే ఏదీ వెళ్లదు.', 'शिकायत लेखन पुलिस, घरेलू हिंसा, POSH, साइबर या कानूनी-मदद की शिकायत लिखने में मदद करता है। आप पढ़कर बदल सकती हैं; आप ख़ुद न भेजें तो कुछ नहीं जाता।'),
    steps: ['Open the Sakhi tab → Complaint, or menu → Empower → Complaint Generator.', 'Pick the type and answer the questions.', 'Review the draft, then export or share it yourself.'],
    related: ['legal', 'vault'] },
  { id: 'schemes', group: 'empower', status: 'ready', offline: 'full', name: L('Government Schemes', 'ప్రభుత్వ పథకాలు', 'सरकारी योजनाएँ'),
    aka: ['schemes', 'government scheme', 'yojana', 'pmmvy', 'jsy', 'sukanya', 'eligible', 'eligibility', 'benefits', 'పథకాలు', 'పథకం', 'योजना', 'yojana kaun si'],
    say: L('Government Schemes asks a few questions and shows schemes you may be eligible for, with documents, how to apply and the official link. The final decision is always the government office\'s.', 'ప్రభుత్వ పథకాలు కొన్ని ప్రశ్నలు అడిగి మీకు అర్హత ఉండే పథకాలు, పత్రాలు, ఎలా దరఖాస్తు చేయాలి, అధికారిక లింక్ చూపిస్తుంది. చివరి నిర్ణయం ప్రభుత్వ కార్యాలయానిదే.', 'सरकारी योजनाएँ कुछ सवाल पूछकर बताती हैं कि आप किन योजनाओं के लिए पात्र हो सकती हैं, ज़रूरी काग़ज़, आवेदन का तरीक़ा और आधिकारिक लिंक। आख़िरी फ़ैसला सरकारी दफ़्तर का होता है।'),
    steps: ['Open the More tab → Government Schemes (Yojana).', 'Answer the questions.', 'Open a scheme for documents, steps and the official link.'],
    related: ['applications'] },
  { id: 'applications', group: 'empower', status: 'ready', offline: 'full', name: L('Scheme Applications', 'పథకం దరఖాస్తులు', 'योजना आवेदन'),
    aka: ['scheme applications', 'my applications', 'track application', 'application status', 'దరఖాస్తు', 'आवेदन'],
    say: L('Scheme Applications lets you track the schemes you applied for and their status as you report it; the app does not get official status from the government.', 'పథకం దరఖాస్తుల్లో మీరు దరఖాస్తు చేసిన పథకాలు, మీరు చెప్పిన స్థితి ట్రాక్ చేయవచ్చు; ప్రభుత్వం నుండి అధికారిక స్థితి రాదు.', 'योजना आवेदन में आप अपनी आवेदन की गई योजनाएँ और उनकी स्थिति, जैसी आप बताएँ, ट्रैक कर सकती हैं; सरकार से आधिकारिक स्थिति नहीं आती।'),
    steps: ['Open menu → Empower → Scheme Applications.', 'Add an application and update its status when you hear back.'],
    related: ['schemes'] },
  { id: 'vault', group: 'empower', status: 'ready', offline: 'full', pin: true, name: L('Encrypted Safety Vault', 'ఎన్‌క్రిప్టెడ్ వాల్ట్', 'एन्क्रिप्टेड वॉल्ट'),
    aka: ['save privately', 'privately', 'keep private', 'private files', 'vault', 'save evidence', 'save proof', 'hide photos', 'private notes', 'evidence', 'proof', 'వాల్ట్', 'సాక్ష్యం', 'वॉल्ट', 'सबूत', 'saboot'],
    say: L('The Vault keeps photos, recordings and notes encrypted and locked with your PIN, each with time, place and a fingerprint so they can be used as evidence.', 'వాల్ట్ ఫోటోలు, రికార్డింగ్‌లు, నోట్స్‌ను ఎన్‌క్రిప్ట్ చేసి మీ PINతో లాక్ చేస్తుంది, ప్రతి దానికి సమయం, స్థలం, వేలిముద్ర ఉంటాయి కాబట్టి సాక్ష్యంగా పనికొస్తాయి.', 'वॉल्ट फ़ोटो, रिकॉर्डिंग और नोट्स को एन्क्रिप्ट करके आपके PIN से बंद रखता है, हर एक के साथ समय, जगह और फ़िंगरप्रिंट होता है ताकि सबूत बन सकें।'),
    steps: ['Open the Sakhi tab → Vault, or menu → Empower → Encrypted Safety Vault.', 'Type your normal PIN.', 'Add a note, photo or recording; it is encrypted at once.'],
    limits: 'Opening the Vault from Sakhi still asks for your PIN.',
    trouble: ["Wrong PIN: use your normal PIN (not the silent SOS PIN)."],
    related: ['journal', 'safety-plan', 'online-harm'] },
  { id: 'journal', group: 'empower', status: 'ready', offline: 'full', pin: true, name: L('Safety Journal', 'భద్రతా డైరీ', 'सुरक्षा डायरी'),
    aka: ['journal', 'diary', 'write what happened', 'notes', 'incident diary', 'డైరీ', 'डायरी'],
    say: L('Safety Journal is a private diary in the Vault: write down what happened and when, so you have a dated record if you need it later.', 'భద్రతా డైరీ వాల్ట్‌లోని ప్రైవేట్ డైరీ: ఏమి, ఎప్పుడు జరిగిందో రాసుకోండి, తర్వాత అవసరమైతే తేదీతో రికార్డ్ ఉంటుంది.', 'सुरक्षा डायरी वॉल्ट में एक निजी डायरी है: क्या और कब हुआ लिखें, ताकि बाद में ज़रूरत हो तो तारीख़ वाला रिकॉर्ड रहे।'),
    steps: ['Open menu → Empower → Safety Journal and type your PIN.', 'Add an entry; it is saved encrypted.'],
    trouble: ["It asks for a PIN: the journal is locked with your normal PIN."],
    related: ['vault'] },

  /* ───── Account ───── */
  { id: 'notifications', group: 'account', status: 'ready', offline: 'full', name: L('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'),
    aka: ['notifications', 'reminders', 'alerts list', 'నోటిఫికేషన్', 'सूचना'],
    say: L('Notifications lists your reminders and app alerts, like vaccine dates and walk check-ins.', 'నోటిఫికేషన్లలో టీకా తేదీలు, వాక్ చెక్-ఇన్‌ల వంటి మీ రిమైండర్లు, అలర్ట్‌లు ఉంటాయి.', 'सूचनाओं में आपके रिमाइंडर और अलर्ट हैं, जैसे टीके की तारीख़ और वॉक चेक-इन।'),
    steps: ['Open menu → Account → Notifications.'], trouble: ["Nothing arrives: allow notifications for MOTHER:001 in the phone's settings."],
    related: ['permissions'] },
  { id: 'privacy', group: 'account', status: 'ready', offline: 'full', name: L('Privacy & Security', 'గోప్యత & భద్రత', 'निजता और सुरक्षा'),
    aka: ['privacy', 'security settings', 'privacy settings', 'is my data safe', 'who can see my data', 'delete my data', 'గోప్యత', 'निजता', 'privacy settings kahan'],
    say: L('Privacy & Security shows what stays on your phone (vault, PINs, Sakhi chats, recordings), what can sync to your account, and lets you wipe data.', 'గోప్యత & భద్రత మీ ఫోన్‌లోనే ఉండేవి (వాల్ట్, PINలు, సఖి చాట్‌లు, రికార్డింగ్‌లు), ఖాతాకు సింక్ అయ్యేవి చూపిస్తుంది, డేటా తొలగించే అవకాశం ఇస్తుంది.', 'निजता और सुरक्षा बताता है कि क्या आपके फ़ोन पर ही रहता है (वॉल्ट, PIN, सखी चैट, रिकॉर्डिंग), क्या खाते से सिंक हो सकता है, और डेटा मिटाने देता है।'),
    steps: ['Open menu → Account → Privacy & Security.'], related: ['settings', 'my-account'] },
  { id: 'permissions', group: 'account', status: 'ready', offline: 'full', name: L('Permissions', 'అనుమతులు', 'अनुमतियाँ'),
    aka: ['permissions', 'location not working', 'location not updating', 'allow location', 'microphone permission', 'notification permission', 'అనుమతి', 'अनुमति', 'location band hai'],
    say: L('Permissions shows, live, whether location, notifications, microphone, motion and contacts are allowed, and why each is needed. If one was blocked, it shows how to turn it back on in your phone settings.', 'అనుమతులు లొకేషన్, నోటిఫికేషన్లు, మైక్, మోషన్, కాంటాక్టులు అనుమతించారా లేదా, ఎందుకు కావాలో చూపిస్తుంది. బ్లాక్ అయితే ఫోన్ సెట్టింగ్స్‌లో ఎలా మార్చాలో చెబుతుంది.', 'अनुमतियाँ अभी दिखाती हैं कि लोकेशन, सूचनाएँ, माइक, मोशन और संपर्क चालू हैं या नहीं, और क्यों चाहिए। बंद हो तो फ़ोन सेटिंग में कैसे चालू करें, बताती है।'),
    steps: ['Open menu → Account → Permissions.', 'Tap Allow next to anything Not asked.', 'If it says Blocked, open your phone Settings → Apps → MOTHER:001 and allow it.'],
    trouble: ['Location not updating: allow location (choose "Always" for SOS while locked), turn on GPS, and check battery saver is not stopping the app.'],
    related: ['shield-status'] },
  { id: 'downloads', group: 'account', status: 'ready', offline: 'full', name: L('Offline Downloads', 'ఆఫ్‌లైన్ డౌన్‌లోడ్లు', 'ऑफ़लाइन डाउनलोड'),
    aka: ['download maps', 'download the map', 'map download', 'offline maps', 'offline downloads', 'download map', 'offline map', 'map pack', 'డౌన్‌లోడ్', 'डाउनलोड'],
    say: L('Offline Downloads saves map areas on your phone so the map works without internet.', 'ఆఫ్‌లైన్ డౌన్‌లోడ్లు మ్యాప్ ప్రాంతాలను ఫోన్‌లో సేవ్ చేస్తుంది, ఇంటర్నెట్ లేకుండా మ్యాప్ పనిచేస్తుంది.', 'ऑफ़लाइन डाउनलोड मैप के इलाक़े फ़ोन पर सेव करता है ताकि बिना इंटरनेट मैप चले।'),
    steps: ['Open menu → Account → Offline Downloads.', 'Tap Download next to your area while on Wi-Fi.'],
    trouble: ["Download will not start: map packs download on Wi-Fi only, and need free storage."],
    related: ['map', 'offline'] },
  { id: 'settings', group: 'account', status: 'ready', offline: 'full', name: L('Settings', 'సెట్టింగ్స్', 'सेटिंग्स'),
    aka: ['settings', 'change pin', 'change language', 'disguise', 'hide the app', 'dark mode', 'theme', 'సెట్టింగ్స్', 'सेटिंग', 'pin badlo'],
    say: L('Settings is where you change language, theme, your PINs, and the disguise that makes the app look like another app.', 'సెట్టింగ్స్‌లో భాష, థీమ్, మీ PINలు, యాప్‌ను వేరే యాప్‌లా చూపించే మారువేషం మార్చవచ్చు.', 'सेटिंग्स में भाषा, थीम, आपके PIN, और ऐप को दूसरे ऐप जैसा दिखाने वाला भेस बदल सकती हैं।'),
    steps: ['Tap the gear on Home, or menu → Account → Settings.'], trouble: ["Language did not change everywhere: some official names (laws, schemes) stay in English."],
    related: ['privacy'] },
  { id: 'about', group: 'account', status: 'ready', offline: 'full', name: L('About', 'గురించి', 'परिचय'),
    aka: ['about the app', 'about this app', 'about page', 'about screen', 'యాప్ గురించి', 'గురించి పేజీ', 'परिचय पेज', 'ऐप के बारे में', 'app version', 'who made this app', 'credits'],
    say: L('About shows the app version, credits and data sources.', 'గురించిలో యాప్ వెర్షన్, క్రెడిట్స్, డేటా మూలాలు ఉంటాయి.', 'परिचय में ऐप वर्ज़न, क्रेडिट और डेटा स्रोत हैं।'),
    steps: ['Open menu → Account → About.'], related: ['help'] },
  { id: 'help', group: 'account', status: 'ready', offline: 'full', name: L('Help Centre', 'సహాయ కేంద్రం', 'सहायता केंद्र'),
    aka: ['help centre', 'faq', 'how to use the app', 'questions', 'సహాయం', 'सहायता'],
    say: L('Help Centre answers common questions about SOS, contacts, privacy and offline use. You can also just ask me.', 'సహాయ కేంద్రం SOS, కాంటాక్టులు, గోప్యత, ఆఫ్‌లైన్ వాడకం గురించి సాధారణ ప్రశ్నలకు జవాబిస్తుంది. నన్ను కూడా అడగవచ్చు.', 'सहायता केंद्र SOS, संपर्क, निजता और ऑफ़लाइन इस्तेमाल के आम सवालों के जवाब देता है। आप मुझसे भी पूछ सकती हैं।'),
    steps: ['Open menu → Account → Help Centre.'], related: ['sakhi'] },

  /* ───── not in the menu, reached from More → profile card ───── */
  { id: 'my-account', group: 'account', status: 'partial', offline: 'none', account: 'optional', name: L('Your account', 'మీ ఖాతా', 'आपका खाता'),
    aka: ['my account', 'sign in', 'log in', 'login', 'create account', 'sign up', 'register', 'forgot password', 'delete account', 'logout', 'సైన్ ఇన్', 'ఖాతా', 'साइन इन', 'खाता'],
    say: L('An account is optional. Signed in, your SOS is linked to you so invited contacts can follow it, and you can back up contacts. Everything works without one.', 'ఖాతా ఐచ్ఛికం. సైన్ ఇన్ అయితే మీ SOS మీకు లింక్ అవుతుంది, ఆహ్వానించిన కాంటాక్టులు చూడగలరు, కాంటాక్టుల బ్యాకప్ చేయవచ్చు. ఖాతా లేకుండానే అన్నీ పనిచేస్తాయి.', 'खाता वैकल्पिक है। साइन इन होने पर आपका SOS आपसे जुड़ता है ताकि आमंत्रित संपर्क देख सकें, और संपर्कों का बैकअप ले सकती हैं। खाते के बिना भी सब चलता है।'),
    steps: ['Open the More tab and tap your profile card at the top.', 'Create an account or sign in with email and password.', 'Signed in, you can back up contacts, sign out or ask for the account to be deleted.'],
    trouble: ["Cannot sign in: check the email and password; use \"Forgot password\" for a reset link.","No internet: everything except backup and live tracking still works on this phone."],
    related: ['contacts', 'privacy'] },
];

export const featureById = (id: string) => APP_FEATURES.find((f) => f.id === id) ?? null;
export const FEATURE_IDS = APP_FEATURES.map((f) => f.id);

/* ───────── per-app view of the guide ─────────
   An app whose menu differs from this catalogue (the iPhone app merged and removed screens in v5) tells Sakhi which
   feature ids it really has, what it calls them and where they are. Unconfigured (web, tests) = the full catalogue. */
export interface GuideView {
  /** feature ids this app can open; anything else is never matched, explained or offered as "Open" */
  available: string[];
  /** the app's own name for a feature (its menu label), or null to keep the catalogue name */
  name?: (id: string, lang: Lang) => string | null;
  /** "Menu ☰ → Emergency → SOS" in this app, or null to use the catalogue's place */
  where?: (id: string, lang: Lang) => string | null;
  /** extra search words per feature (the app's labels and hints) */
  aka?: Record<string, string[]>;
}
let VIEW: GuideView | null = null;
let AVAILABLE: Set<string> | null = null;
export function configureAppGuide(view: GuideView | null) { VIEW = view; AVAILABLE = view ? new Set(view.available) : null; }
export const isFeatureAvailable = (id: string) => !AVAILABLE || AVAILABLE.has(id);
/** The name she sees in this app's menu. */
export const featureName = (f: AppFeature, lang: Lang) => VIEW?.name?.(f.id, lang) ?? (f.name[lang] || f.name.en);

/** "Menu ☰ → Protect → Trusted Contacts", or "the Safe Map tab", in her language. */
export function whereIs(f: AppFeature, lang: Lang): string {
  const own = VIEW?.where?.(f.id, lang);
  if (own) return own;
  const tab = TAB_OF[f.id];
  if (tab) return lang === 'te' ? `${tab.te} ట్యాబ్` : lang === 'hi' ? `${tab.hi} टैब` : `the ${tab.en} tab`;
  if (f.id === 'my-account') return lang === 'te' ? 'మరిన్ని ట్యాబ్ → పైన ప్రొఫైల్ కార్డు' : lang === 'hi' ? 'और टैब → ऊपर प्रोफ़ाइल कार्ड' : 'More tab → your profile card at the top';
  const menu = lang === 'te' ? 'మెనూ ☰' : lang === 'hi' ? 'मेनू ☰' : 'Menu ☰';
  return `${menu} → ${GUIDE_GROUPS[f.group][lang]} → ${f.name[lang]}`;
}

/* ───────── matching a question to a feature ───────── */
const norm = (s: string) => s.toLowerCase().normalize('NFC').replace(/[’'`]/g, '').replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const FIX: [RegExp, string][] = [[/\bcontcts?\b|\bcontats?\b|\bcontact s\b/g, 'contacts'], [/\bvaccin\b|\bvacine\b|\bvaxin\b/g, 'vaccine'], [/\bschem\b|\bshemes?\b/g, 'scheme'], [/\bvalt\b|\bvolt\b/g, 'vault'], [/\bsettng?s?\b/g, 'settings'], [/\bpermision?s?\b/g, 'permissions'], [/\bmedicle\b/g, 'medical'], [/\bsilant\b/g, 'silent']];
function clean(text: string): string { let t = ` ${norm(text)} `; for (const [re, to] of FIX) t = t.replace(re, to); return t; }

const COMMON_WORD_NAMES = new Set(['about', 'గురించి', 'परिचय', 'help', 'home']);
/** Best feature for a question, or null. Longer phrase matches win; names count more than search words. */
export function matchFeature(text: string, opts: { allowCommon?: boolean } = {}): { feature: AppFeature; score: number } | null {
  const t = clean(text);
  let best: { feature: AppFeature; score: number } | null = null;
  // Latin words must match whole words; Telugu / Devanagari match inside words (case endings attach to the noun)
  // a Telugu word that ends in a virama (కాంటాక్ట్) takes a vowel sign before suffixes (కాంటాక్టులు): drop the final ్
  const hit = (k: string) => (/[^\x00-\x7F]/.test(k) ? t.includes(k) || (k.endsWith("\u0C4D") && t.includes(k.slice(0, -1))) : t.includes(` ${k} `));
  for (const f of APP_FEATURES) {
    if (!isFeatureAvailable(f.id)) continue;
    let score = 0;
    // a name that is also an everyday word ("About") counts only through its longer search phrases
    for (const n of Object.values(f.name)) { const k = norm(n); if (k && (opts.allowCommon || !COMMON_WORD_NAMES.has(k)) && hit(k)) score = Math.max(score, 6 + k.length / 6); }
    for (const a of [...f.aka, ...(VIEW?.aka?.[f.id] ?? [])]) { const k = norm(a); if (k && hit(k)) score = Math.max(score, 3 + k.split(' ').length * 1.5 + k.length / 12); }
    if (score > (best?.score ?? 0)) best = { feature: f, score };
  }
  return best && best.score >= 4 ? best : null;
}

/** "open / take me to / go to / show me X" — an explicit request to navigate (not "how do I open"). */
// (?:^|\s) instead of \b: JavaScript's \b does not see Telugu or Devanagari letters as word characters
export const NAV_REQUEST = /^(please |pls |sakhi,? )?(open|take me to|go to|show me|show|navigate to|launch|bring up)\b|(?:^|\s)(kholo|khol do|dikhao|le chalo|par le chalo|teruvu|teravu|terava|teravandi|chupinchu|chupinchandi|తెరువు|తెరవు|తెరవండి|చూపించు|చూపించండి|खोलो|खोलें|खोल दो|दिखाओ|दिखाएँ|ले चलो)\s*[.!]?$/i;
/** "how / where / what is / why" questions about the app */
// "use" / "work" / "find" alone are too common ("walking home from work"); they count only after it / this / SOS
export const HOW_QUESTION = /\b(how|where|what is|what's|what does|why|can i|is there|explain|i want to (add|change|see|check|set up|use|turn on)|i need to (add|change|see|check|set up|use|turn on))\b|(जोड़ने|जोड़ना|बदलने|बदलना) (है|हैं)|\b(will|does|do|can) (it|this|sos|the app|my \w+) (work|use|find|save|send)\b|\?|(ఎలా|ఎక్కడ|ఏమిటి|ఎందుకు|कैसे|कहाँ|क्या है|क्यों|(?:^|\s)(ela|ekkada|kaise|kahan|kahaan)(?:\s|$))/i;
