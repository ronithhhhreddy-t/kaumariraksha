// Small on-device legal knowledge base for Sakhi (plain-language summaries written for this app, with
// act + section so every answer carries a source chip). Production: full-text RAG over India Code (§10.2).
// ⚠ Summaries need review by a lawyer before launch. Not legal advice.

export const KB = [
  { id: 'pwdva-3', act: 'PWDVA 2005', sec: 's.3', title: 'What counts as domestic violence', kw: ['domestic violence', 'husband', 'in-laws', 'beat', 'beating', 'hit', 'abuse', 'dowry', 'taunt', 'money', 'economic', 'emotional', 'gruhahimsa', 'గృహహింస', 'घरेलू हिंसा', 'pati', 'భర్త', 'पति', 'maar'],
    text: 'Domestic violence is not only beating. It includes physical, sexual, verbal and emotional abuse, and economic abuse such as taking away your money or stopping you from using the household. Harassment for dowry is also covered.',
    action: 'You can ask the Protection Officer or a One Stop Centre (181) for help to file a Domestic Incident Report.' },
  { id: 'pwdva-12', act: 'PWDVA 2005', sec: 's.12', title: 'Applying to the Magistrate', kw: ['magistrate', 'court', 'apply', 'application', 'protection order', 'domestic violence', 'case'],
    text: 'A woman facing domestic violence (or the Protection Officer or a service provider on her behalf) can apply to the Magistrate for protection, residence, money and custody orders.',
    action: 'Free legal aid is available: call 15100 or visit the District Legal Services Authority.' },
  { id: 'pwdva-17', act: 'PWDVA 2005', sec: 's.17', title: 'Right to stay in the shared home', kw: ['house', 'home', 'thrown out', 'evict', 'leave the house', 'residence', 'shared household', 'illu', 'ఇల్లు', 'ghar', 'घर'],
    text: 'Every woman in a domestic relationship has the right to live in the shared household, whether or not she owns any part of it. She cannot be thrown out except by due process of law.',
    action: 'Ask for a residence order (s.19) through the Protection Officer or the court.' },
  { id: 'pwdva-18', act: 'PWDVA 2005', sec: 's.18', title: 'Protection orders', kw: ['protection order', 'stop', 'threat', 'contact', 'stay away'],
    text: 'The Magistrate can order the abuser to stop the violence, stay away from you, your workplace or school, stop contacting you, and not sell joint assets.',
    action: 'Breaking a protection order is itself an offence — report it to the police.' },
  { id: 'pwdva-20', act: 'PWDVA 2005', sec: 's.20', title: 'Money and maintenance', kw: ['maintenance', 'money', 'expenses', 'compensation', 'medical bills', 'kharchu', 'ఖర్చు', 'kharcha'],
    text: 'The Magistrate can order the abuser to pay for losses and expenses — medical costs, lost earnings, damaged property — and maintenance for you and your children.',
    action: 'Keep bills and records in the Vault; they help your application.' },
  { id: 'pwdva-9', act: 'PWDVA 2005', sec: 's.9', title: 'Protection Officer', kw: ['protection officer', 'officer', 'who helps', 'dir', 'domestic incident report'],
    text: 'Each district has Protection Officers who help women file a Domestic Incident Report, tell them their rights, and arrange shelter, medical help and legal aid.',
    action: 'Call 181 to be connected to the Protection Officer in your district.' },
  { id: 'posh-4', act: 'POSH Act 2013', sec: 's.4', title: 'Internal Committee at work', kw: ['office', 'work', 'workplace', 'boss', 'colleague', 'manager', 'company', 'internal committee', 'icc', 'posh'],
    text: 'Every employer with 10 or more employees must set up an Internal Committee to hear complaints of sexual harassment at the workplace.',
    action: 'Use the Complaint drafter to prepare a written complaint to the Internal Committee.' },
  { id: 'posh-6', act: 'POSH Act 2013', sec: 's.6', title: 'Local Committee', kw: ['small office', 'domestic worker', 'maid', 'no committee', 'local committee', 'employer himself'],
    text: 'Each district has a Local Committee for workplaces with fewer than 10 employees, for domestic workers, and for complaints against the employer.',
    action: 'Contact the District Officer / Women and Child Welfare office for the Local Committee.' },
  { id: 'posh-9', act: 'POSH Act 2013', sec: 's.9', title: 'Time limit for a POSH complaint', kw: ['time limit', 'deadline', 'how long', 'months', 'late', 'complaint posh'],
    text: 'A written complaint should be made within three months of the incident (or the last incident). The committee can extend this by another three months for good reason.',
    action: 'Write down dates now in your Safety journal so you do not lose track.' },
  { id: 'posh-2n', act: 'POSH Act 2013', sec: 's.2(n)', title: 'What is sexual harassment at work', kw: ['sexual harassment', 'touch', 'comments', 'sexual remarks', 'pornography', 'favours', 'unwelcome'],
    text: 'Unwelcome physical contact, a demand for sexual favours, sexually coloured remarks, showing pornography, or any other unwelcome sexual conduct.',
    action: 'You can complain to the Internal Committee and also file a police complaint.' },
  { id: 'pocso-19', act: 'POCSO Act 2012', sec: 's.19', title: 'Reporting abuse of a child', kw: ['child', 'girl', 'boy', 'minor', 'abuse', 'touch', 'school', 'pocso', 'paapa', 'పాప', 'bachchi', 'बच्ची', 'bacha'],
    text: 'Anyone who knows or suspects that a child has been sexually abused must report it to the Special Juvenile Police Unit or the local police. Not reporting is an offence (s.21).',
    action: 'Call 1098 (Childline) or 112. The child’s identity must be kept confidential.' },
  { id: 'bns-74', act: 'BNS 2023', sec: 's.74', title: 'Assault to outrage modesty', kw: ['grope', 'groped', 'touched', 'molest', 'molested', 'bus', 'crowd', 'assault', 'pulled'],
    text: 'Using force on a woman intending to outrage her modesty — for example groping or pulling her clothes — is a crime (earlier IPC 354).',
    action: 'You can file an FIR at any police station (zero FIR) or call 112.' },
  { id: 'bns-75', act: 'BNS 2023', sec: 's.75', title: 'Sexual harassment', kw: ['sexual harassment', 'comments', 'eve teasing', 'teasing', 'vulgar', 'porn', 'favours'],
    text: 'Unwelcome physical contact, demanding sexual favours, showing pornography against her will, or making sexually coloured remarks to a woman is an offence.',
    action: 'Note the time, place and witnesses in your journal and report to police or 181.' },
  { id: 'bns-77', act: 'BNS 2023', sec: 's.77', title: 'Voyeurism', kw: ['photo', 'video', 'recorded', 'hidden camera', 'bathroom', 'changing', 'voyeur', 'filmed'],
    text: 'Watching or capturing images of a woman engaged in a private act where she expects privacy, or sharing such images, is a crime.',
    action: 'Save evidence in the Vault and report on cybercrime.gov.in or call 1930.' },
  { id: 'bns-78', act: 'BNS 2023', sec: 's.78', title: 'Stalking', kw: ['stalk', 'stalking', 'following', 'follows', 'follow', 'keeps calling', 'messages', 'watching me', 'online monitoring', 'venakala', 'వెంబడి', 'peecha', 'पीछा'],
    text: 'Following a woman or repeatedly contacting her despite clear disinterest, or monitoring her use of the internet or email, is the offence of stalking.',
    action: 'Keep screenshots and call logs in the Vault; file a police complaint or call 181.' },
  { id: 'bns-79', act: 'BNS 2023', sec: 's.79', title: 'Insulting the modesty of a woman', kw: ['abuse words', 'gesture', 'whistle', 'insult', 'vulgar words', 'shouting', 'comment'],
    text: 'Words, sounds, gestures or showing objects intended to insult a woman’s modesty are punishable.',
    action: 'Report to police; witnesses and recordings help.' },
  { id: 'bns-85', act: 'BNS 2023', sec: 's.85–86', title: 'Cruelty by husband or relatives', kw: ['cruelty', 'husband', 'in-laws', 'dowry', 'harassment', 'torture', 'mother-in-law', 'atta', 'అత్త', 'saas', 'सास', '498a'],
    text: 'Cruelty by a husband or his relatives — conduct likely to drive a woman to harm herself, or harassment to meet dowry demands — is a crime (earlier IPC 498A).',
    action: 'You can file an FIR; the One Stop Centre (181) can help with medical, legal and shelter support.' },
  { id: 'bns-80', act: 'BNS 2023', sec: 's.80', title: 'Dowry death', kw: ['dowry death', 'died', 'death', 'burn', 'killed'],
    text: 'If a woman dies of unnatural causes within seven years of marriage and was harassed for dowry before her death, it is treated as dowry death.',
    action: 'Report immediately to police (112).' },
  { id: 'bnss-173', act: 'BNSS 2023', sec: 's.173', title: 'FIR at any police station (zero FIR)', kw: ['fir', 'police', 'complaint', 'refuse', 'refused', 'jurisdiction', 'station', 'zero fir', 'e-fir', 'online complaint', 'police not taking'],
    text: 'Information about a cognizable offence can be given at any police station, whatever area it happened in (zero FIR), including by electronic means — an e-FIR must be signed within three days.',
    action: 'If police refuse, you can send the complaint in writing to the Superintendent of Police, or approach the Magistrate. NALSA 15100 can help.' },
  { id: 'bsa-63', act: 'BSA 2023', sec: 's.63', title: 'Using screenshots and recordings as evidence', kw: ['evidence', 'screenshot', 'recording', 'whatsapp', 'proof', 'court', 'certificate', 'electronic'],
    text: 'Electronic records such as recordings, screenshots and messages can be used as evidence in court when produced with a certificate in the prescribed form.',
    action: 'The Vault keeps a SHA-256 hash of every item and exports a dossier with a blank certificate template.' },
  { id: 'dpa-3', act: 'Dowry Prohibition Act 1961', sec: 's.3–4', title: 'Dowry is illegal', kw: ['dowry', 'katnam', 'కట్నం', 'dahej', 'दहेज', 'gifts demanded'],
    text: 'Giving, taking or demanding dowry is a crime. Demanding dowry alone is punishable (s.4); giving or taking it carries a higher penalty (s.3).',
    action: 'Report to police or the Dowry Prohibition Officer; call 181.' },
  { id: 'pcma', act: 'Prohibition of Child Marriage Act 2006', sec: 's.3, s.13, s.16', title: 'Child marriage', kw: ['child marriage', 'marriage', 'underage', 'minor marriage', '18', 'bala vivaham', 'బాల్య వివాహం', 'बाल विवाह', 'early marriage'],
    text: 'A girl under 18 or a boy under 21 is a child for marriage. A court can stop a planned child marriage (s.13); Child Marriage Prohibition Officers can act (s.16); the marriage is voidable at the option of the child (s.3).',
    action: 'Call 1098 or 112 at once to stop a planned child marriage.' },
  { id: 'it-66e', act: 'IT Act 2000', sec: 's.66E', title: 'Private images shared without consent', kw: ['private photo', 'nude', 'intimate', 'leaked', 'shared photo', 'private video', 'morphed', 'morph', 'deepfake'],
    text: 'Capturing, publishing or sending images of a person’s private area without consent violates privacy and is punishable.',
    action: 'Report at cybercrime.gov.in or 1930. For intimate images, StopNCII.org can help stop re-uploads.' },
  { id: 'it-67', act: 'IT Act 2000', sec: 's.67, s.67A', title: 'Obscene or sexually explicit content online', kw: ['obscene', 'sexual content', 'porn', 'explicit', 'video posted', 'morphed', 'deepfake', 'instagram', 'facebook', 'youtube'],
    text: 'Publishing or sending obscene or sexually explicit material electronically is a crime with higher penalties for explicit content.',
    action: 'Ask the platform for takedown and file a complaint at cybercrime.gov.in.' },
  { id: 'it-66d', act: 'IT Act 2000', sec: 's.66C, s.66D', title: 'Fake profiles and online cheating', kw: ['fake profile', 'fake account', 'impersonation', 'cheated online', 'fraud', 'scam', 'otp', 'upi', 'digital arrest', 'money lost'],
    text: 'Using someone’s identity or cheating people by pretending to be someone else using a computer or phone is punishable.',
    action: 'Call 1930 immediately after any money loss — fast reporting can freeze the money.' },
  { id: 'lsa-12', act: 'Legal Services Authorities Act 1987', sec: 's.12', title: 'Free legal aid for women', kw: ['lawyer', 'legal aid', 'free lawyer', 'advocate', 'cannot afford', 'vakil', 'వకీలు', 'वकील', 'legal help', 'nalsa'],
    text: 'Every woman and every child is entitled to free legal services — a lawyer, advice and court costs — whatever her income.',
    action: 'Call 15100 or visit the District Legal Services Authority at the district court.' },
  { id: 'osc', act: 'Mission Shakti', sec: 'One Stop Centre', title: 'One Stop Centre (Sakhi)', kw: ['one stop', 'sakhi', 'shelter', 'counselling', 'help centre', 'where to go', 'stay', 'safe place', 'ashrayam', 'ఆశ్రయం', 'आश्रय'],
    text: 'One Stop Centres give a woman affected by violence medical help, police help, legal aid, counselling and short-stay shelter under one roof.',
    action: 'Call 181 or open the Safe Map to find the nearest centre.' },
];

// Section numbers spot-checked on India Code (https://indiacode.gov.in/) on 2026-11-24: the section number and
// heading of each id below matched. Other entries are not yet spot-checked (see docs/DATA_VERIFICATION.md).
const INDIA_CODE_CHECKED = ['pwdva-3', 'pwdva-9', 'pwdva-12', 'pwdva-17', 'posh-4', 'posh-6', 'posh-9', 'pocso-19', 'bns-74', 'bns-75', 'bns-77', 'bns-78', 'bns-79', 'bns-80', 'bns-85', 'bnss-173', 'bsa-63', 'dpa-3', 'it-66d', 'it-66e', 'it-67', 'lsa-12', 'pcma'];
const INDIA_CODE_PARTIAL = { 'posh-2n': 's.2 is "Definitions" on India Code, but its item page does not show clause letters, so clause (n) is not confirmed' };
// Checked on other official pages: PWDVA s.18 (protection order) and s.20 (monetary relief) are listed on the AP
// WDCW page; the One Stop Centre services are on the Mission Shakti site.
const OTHER_CHECKED = { 'pwdva-18': 'https://wdcw.ap.gov.in/Schemes/Shakthi', 'pwdva-20': 'https://wdcw.ap.gov.in/Schemes/Shakthi', osc: 'https://missionshakti.wcd.gov.in/' };
for (const e of KB) {
  if (INDIA_CODE_CHECKED.includes(e.id)) Object.assign(e, { verified: true, source: 'https://indiacode.gov.in/', verified_on: '2026-11-24' });
  else if (INDIA_CODE_PARTIAL[e.id]) Object.assign(e, { verified: 'partial', source: 'https://indiacode.gov.in/', verified_on: '2026-11-24', note: INDIA_CODE_PARTIAL[e.id] });
  else if (OTHER_CHECKED[e.id]) Object.assign(e, { verified: true, source: OTHER_CHECKED[e.id], verified_on: '2026-11-24' });
  else Object.assign(e, { verified: false, source: 'Not yet spot-checked on India Code', verified_on: null });
}

export const STOP = new Set('the a an and or but in on at to for of with by is are was were be been have has had do does did will would can could should may might i you he she it we they me him her us them my your what how where when why who which this that there here am im not no yes'.split(' '));

const norm = (s) => String(s).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Keyword retrieval. Returns top entries with a score. */
export function retrieve(question, k = 3) {
  const q = norm(question);
  const words = q.split(' ').filter((w) => w && !STOP.has(w));
  const scored = KB.map((e) => {
    let s = 0;
    for (const kw of e.kw) {
      const n = norm(kw);
      if (q.includes(n)) s += n.includes(' ') ? 3 : 2;
    }
    const title = norm(e.title + ' ' + e.text);
    for (const w of words) if (w.length > 3 && title.includes(w)) s += 0.5;
    return { e, s };
  }).filter((x) => x.s >= 2).sort((a, b) => b.s - a.s);
  return scored.slice(0, k);
}
