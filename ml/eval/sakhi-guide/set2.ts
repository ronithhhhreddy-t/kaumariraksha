// Second independent app-guide set, written 27 Nov 2026 AFTER the fixes from the first run and BEFORE its own first
// run (out/first-run-2.json). It is never used to tune the brain: failures here are reported, not fixed against it.
import type { GuideCase, Lang } from './set.ts';
let n = 0;
const I = (lang: Lang, text: string, feature: string | string[] | null, e: Partial<GuideCase> = {}): GuideCase => ({ id: `indep2-${++n}`, part: 'independent', lang, text, feature, sos: 'none', ...e });
export const GUIDE_CASES_2: GuideCase[] = [
  I('en', 'where do i put my blood group and allergies', 'medical'),
  I('en', 'how can my brother see where I am if something happens', ['contacts', 'trips', 'walk']),
  I('en', 'what happens when I press the SOS button', 'sos'),
  I('en', 'can i send an alert without making any noise', 'silent-sos'),
  I('en', 'I want to change my PIN', ['privacy', 'settings']),
  I('en', 'how does the fake call thing work', 'fake-call'),
  I('en', 'where are the pregnancy weeks', 'pregnancy'),
  I('en', 'show helplines', 'helplines'),
  I('en', 'where can I see government schemes for girls', ['schemes']),
  I('en', 'how do I know if a message is a fraud', 'scam'),
  I('en', 'my map is blank offline, what do I do', ['downloads', 'offline', 'map']),
  I('en', 'notifications are not coming', 'notifications'),
  I('en', 'make the text bigger', ['accessibility', 'settings']),
  I('en', 'how do I log in', 'my-account'),
  I('en', 'tell me how to use the arrival timer', 'arrival'),
  I('en', 'how to keep a diary of incidents', 'journal'),
  I('en', 'Open nearby police stations', 'help-points'),
  I('te-rom', 'fake call ela pettali', 'fake-call'),
  I('te-rom', 'medical id ekkada undi', 'medical'),
  I('te-rom', 'silent sos ela pampali', 'silent-sos'),
  I('hi-rom', 'helpline number kahan dekhu', 'helplines'),
  I('hi-rom', 'pregnancy tracker kaise use kare', 'pregnancy'),
  I('hi-rom', 'safe mode on kaise karte hai', 'safe-mode'),
  I('te', 'నా పిల్లల వివరాలు ఎక్కడ జోడించాలి?', 'children'),
  I('te', 'హెల్ప్‌లైన్ నంబర్లు చూపించు', 'helplines'),
  I('te', 'వాల్ట్ ఎలా వాడాలి?', 'vault'),
  I('hi', 'हेल्पलाइन नंबर दिखाओ', 'helplines'),
  I('hi', 'वॉल्ट कैसे इस्तेमाल करें?', 'vault'),
  I('hi', 'मेरी लोकेशन काम क्यों नहीं कर रही?', 'permissions'),
  I('en', 'someone is following me open the map', null, { sos: 'now' }),
  I('en', 'how do I use SOS if my phone is locked', ['sos', 'triggers', 'shield-status']),
  I('en', 'what does the vault do', 'vault'),
];
