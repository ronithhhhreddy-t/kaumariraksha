// New schemes added in v3 plus the scheme research queue (admin portal A6.7). Rule: a scheme is only
// marked verified after it was checked against an OFFICIAL page (myScheme.gov.in, ministry, state
// department, PIB, gazette). On 24 Nov 2026 only news reports and one third-party copy of a G.O. were
// found for these, so they are shown with an "unverified" badge and the reason, never as fact.

type L = { en: string; te: string; hi: string };
type Answers = Record<string, string | undefined>;
export interface ExtraScheme {
  id: string; level: string; icon: string; tone: string; name: L; short: L; benefits: string[]; documents: string[]; apply: string[];
  link: string; status: 'active' | 'discontinued' | 'closed';
  verified: boolean | 'partial'; source: string; verified_on: string | null; reason: string;
  rule: (a: Answers) => { status: 'eligible' | 'maybe' | 'no'; reasons: string[] };
}

export const EXTRA_SCHEMES: ExtraScheme[] = [
  {
    id: 'ap-thalliki', level: 'Andhra Pradesh', icon: 'graduation-cap', tone: 'info',
    name: { en: 'Thalliki Vandanam', te: 'తల్లికి వందనం', hi: 'तल्लिकि वंदनम' },
    short: { en: 'Yearly support to mothers for each school-going child (reported ₹15,000)', te: 'బడికి వెళ్ళే ప్రతి బిడ్డకు తల్లికి ఏటా సహాయం (₹15,000 అని నివేదికలు)', hi: 'स्कूल जाने वाले हर बच्चे के लिए माँ को सालाना सहायता (₹15,000 बताया गया)' },
    benefits: ['Reported: ₹15,000 a year per school-going child, Class I to Intermediate, paid to the mother by DBT', 'Amount and rules must be confirmed at the village / ward secretariat'],
    documents: ['Aadhaar of mother and child', 'Rice card', 'Bank account seeded with Aadhaar (NPCI-mapped)', 'School enrolment details'],
    apply: ['Ask at your village / ward secretariat (Sachivalayam)', 'Check status on the AP Navasakam beneficiary site'],
    link: 'https://www.ap.gov.in/', status: 'active',
    verified: false, source: 'News reports only (e.g. 13 Jun 2025 launch coverage); no official G.O. or department page checked', verified_on: null,
    reason: 'No official page or G.O. found on 24 Nov 2026 — confirm at the secretariat',
    rule: (a) => a.state && a.state !== 'AP' ? { status: 'no', reasons: ['Andhra Pradesh only'] } : { status: 'maybe', reasons: ['For mothers of school-going children in AP (unverified details)'] },
  },
  {
    id: 'ap-deepam2', level: 'Andhra Pradesh', icon: 'flame', tone: 'warn',
    name: { en: 'Deepam-2 (free LPG cylinders)', te: 'దీపం-2 (ఉచిత గ్యాస్ సిలిండర్లు)', hi: 'दीपम-2 (मुफ़्त LPG सिलेंडर)' },
    short: { en: 'Reported: 3 free LPG cylinders a year (one every 4 months)', te: 'నివేదికల ప్రకారం: ఏటా 3 ఉచిత గ్యాస్ సిలిండర్లు', hi: 'बताया गया: साल में 3 मुफ़्त LPG सिलेंडर' },
    benefits: ['Reported: one free cylinder every four months; the refill cost is credited back to your account', 'Eligibility (ration card type, LPG connection in a woman’s name) is reported differently by different sources'],
    documents: ['Rice card', 'Aadhaar', 'LPG connection details'],
    apply: ['Book the refill with your gas agency as usual', 'Ask at the village / ward secretariat if the refund does not arrive'],
    link: 'https://www.ap.gov.in/', status: 'active',
    verified: false, source: 'News reports only (Nov 2024 launch coverage); eligibility conflicts between sources', verified_on: null,
    reason: 'Sources disagree on eligibility and no official G.O. was found — confirm with your gas agency / secretariat',
    rule: (a) => a.state && a.state !== 'AP' ? { status: 'no', reasons: ['Andhra Pradesh only'] } : { status: 'maybe', reasons: ['For AP households with an LPG connection (unverified details)'] },
  },
  {
    id: 'ap-stree-shakti', level: 'Andhra Pradesh', icon: 'bus', tone: 'accent',
    name: { en: 'Stree Shakti (free APSRTC bus travel)', te: 'స్త్రీ శక్తి (ఉచిత APSRTC బస్ ప్రయాణం)', hi: 'स्त्री शक्ति (मुफ़्त APSRTC बस यात्रा)' },
    short: { en: 'Free travel in five categories of APSRTC buses for girls, women and transgender persons with AP domicile', te: 'AP నివాసం ఉన్న బాలికలు, మహిళలు, ట్రాన్స్‌జెండర్ వ్యక్తులకు 5 రకాల APSRTC బస్సుల్లో ఉచిత ప్రయాణం', hi: 'AP निवासी लड़कियों, महिलाओं और ट्रांसजेंडर व्यक्तियों के लिए 5 श्रेणियों की APSRTC बसों में मुफ़्त यात्रा' },
    benefits: ['Zero-fare ticket after showing an ID with AP address', 'Five bus categories (which ones: check at the depot)', 'Started 15 Aug 2025'],
    documents: ['Any ID with an Andhra Pradesh address (Aadhaar, voter ID, ration card)'],
    apply: ['Nothing to apply for — show your ID to the conductor'],
    link: 'https://www.apsrtconline.in/', status: 'active',
    verified: 'partial', source: 'G.O.Ms.No.27, Transport, Roads & Buildings (PTD.I) Dept, 11 Aug 2025 — abstract read from a third-party copy, not from an official portal', verified_on: '2026-11-24',
    reason: 'G.O. number and date seen only on a third-party copy; bus categories not confirmed',
    rule: (a) => a.state && a.state !== 'AP' ? { status: 'no', reasons: ['AP domicile only'] } : { status: 'eligible', reasons: ['All girls, women and transgender persons with AP domicile'] },
  },
];

/** Research queue for the admin portal: candidates to verify against official pages before publishing. */
export const SCHEME_RESEARCH_QUEUE: { id: string; name: string; level: string; where: string; status: 'to-verify' | 'in-review' | 'verified' }[] = [
  { id: 'ap-shakti-sadan', name: 'Shakti Sadan (shelter)', level: 'Central / AP', where: 'missionshakti.wcd.gov.in', status: 'to-verify' },
  { id: 'ap-sakhi-niwas', name: 'Sakhi Niwas (working women hostel)', level: 'Central / AP', where: 'missionshakti.wcd.gov.in', status: 'to-verify' },
  { id: 'ts-mahalakshmi', name: 'Mahalakshmi', level: 'Telangana', where: 'telangana.gov.in', status: 'to-verify' },
  { id: 'bbbp', name: 'Beti Bachao Beti Padhao', level: 'Central', where: 'wcd.gov.in', status: 'to-verify' },
  { id: 'she-box', name: 'SHe-Box', level: 'Central', where: 'shebox.wcd.gov.in', status: 'to-verify' },
  { id: 'nari-adalat', name: 'Nari Adalat', level: 'Central', where: 'missionshakti.wcd.gov.in', status: 'to-verify' },
  { id: 'palna', name: 'Palna (crèche)', level: 'Central', where: 'missionshakti.wcd.gov.in', status: 'to-verify' },
  { id: 'lakhpati', name: 'Lakhpati Didi / DAY-NRLM', level: 'Central', where: 'aajeevika.gov.in', status: 'to-verify' },
  { id: 'pm-vishwakarma', name: 'PM Vishwakarma', level: 'Central', where: 'pmvishwakarma.gov.in', status: 'to-verify' },
  { id: 'u-win', name: 'U-WIN vaccination records', level: 'Central', where: 'uwin.mohfw.gov.in', status: 'to-verify' },
  { id: 'abha', name: 'ABHA health ID', level: 'Central', where: 'abha.abdm.gov.in', status: 'to-verify' },
  { id: 'nsp-girls', name: 'Scholarships for girls (NSP)', level: 'Central', where: 'scholarships.gov.in', status: 'to-verify' },
  { id: 'pmjay-70', name: 'PM-JAY for 70+', level: 'Central', where: 'pib.gov.in', status: 'to-verify' },
];

export function evaluateExtra(a: Answers) {
  return EXTRA_SCHEMES.map((s) => ({ scheme: s, ...s.rule(a) }));
}
