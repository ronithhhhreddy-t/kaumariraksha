// Explainable scam / "digital arrest" rules (guide §10.4). These are the red-flag FEATURES shown to the
// user. The trained classifier in models/scam.ts gives the label; these rules explain it and act as the
// fallback when the model is missing.

export type ScamGroup = 'authority' | 'threat' | 'payment' | 'isolation' | 'urgency' | 'lure' | 'link' | 'sextortion';

export const GROUPS: Record<ScamGroup, { label: string; words: string[] }> = {
  authority: { label: 'Claims to be police / CBI / customs / courier', words: ['cbi', 'police', 'customs', 'enforcement directorate', ' ed ', 'narcotics', 'ncb', 'rbi', 'trai', 'cyber cell', 'crime branch', 'income tax', 'court', 'judge', 'officer', 'fedex', 'courier', 'parcel', 'dhl', 'mumbai police', 'telecom department', 'పోలీస్', 'పోలీసు', 'కొరియర్', 'पुलिस', 'कूरियर', 'सीबीआई'] },
  threat: { label: 'Threatens arrest, case or blocking', words: ['arrest', 'digital arrest', 'warrant', 'case filed', 'case registered', 'fir', 'jail', 'money laundering', 'drugs', 'illegal parcel', 'sim will be blocked', 'blocked', 'account frozen', 'freeze', 'suspended', 'అరెస్ట్', 'జైలు', 'गिरफ्तार', 'गिरफ़्तार', 'जेल', 'केस'] },
  payment: { label: 'Asks for money, UPI, gift cards or OTP', words: ['pay', 'transfer', 'upi', 'gift card', 'bitcoin', 'crypto', 'verification fee', 'security deposit', 'refund', 'bank details', 'account number', 'otp', 'cvv', 'pin', 'scan qr', 'processing fee', 'డబ్బు', 'పంపండి', 'ఓటీపీ', 'पैसे', 'भेजो', 'ओटीपी'] },
  isolation: { label: 'Keeps you on a video call / tells you to keep it secret', words: ['stay on video call', 'video call', 'skype', "don't tell", 'do not tell', 'keep secret', 'keep it secret', 'confidential', "don't disconnect", 'do not disconnect', "don't hang up", 'stay in the room', 'రహస్యం', 'किसी को मत बताना', 'गुप्त'] },
  urgency: { label: 'Rushes you', words: ['immediately', 'within 1 hour', 'within one hour', 'right now', 'urgent', 'last chance', 'today only', 'వెంటనే', 'तुरंत', 'अभी'] },
  lure: { label: 'Too-good offer (prize, job, loan)', words: ['lottery', 'prize', 'won', 'reward', 'kbc', 'job offer', 'work from home', 'part time job', 'loan approved', 'instant loan', 'cashback', 'లాటరీ', 'लॉटरी', 'इनाम'] },
  link: { label: 'Asks you to click a link / install an app', words: ['click', 'link', 'apk', 'install', 'anydesk', 'teamviewer', 'screen share', 'kyc update', 'update kyc'] },
  sextortion: { label: 'Threatens to leak a photo or video', words: ['leak', 'viral', 'morphed', 'nude', 'video will be sent', 'send to your family', 'obscene video'] },
};

export interface ScamFlag { key: ScamGroup; label: string; words: string[] }
export interface ScamResult { verdict: 'scam' | 'likely' | 'careful' | 'unclear'; title: string; advice: string; flags: ScamFlag[] }

const norm = (s: unknown) => ' ' + String(s || '').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ') + ' ';

export function scamFlags(text: string): ScamFlag[] {
  const t = norm(text);
  const out: ScamFlag[] = [];
  for (const [k, g] of Object.entries(GROUPS) as [ScamGroup, (typeof GROUPS)[ScamGroup]][]) {
    const found = g.words.filter((w) => t.includes(w));
    if (found.length) out.push({ key: k, label: g.label, words: found });
  }
  return out;
}

export function checkScam(text: string): ScamResult {
  const flags = scamFlags(text);
  const has = (k: ScamGroup) => flags.some((f) => f.key === k);
  let verdict: ScamResult['verdict'] = 'unclear';
  let title = 'No known scam pattern found';
  let advice = 'Still be careful: never share an OTP or PIN, and verify by calling the official number yourself.';
  if (has('authority') && has('threat') && (has('payment') || has('isolation'))) {
    verdict = 'scam';
    title = '“Digital arrest” scam';
    advice = 'Police, CBI or courts never arrest anyone on a video call or ask for money to “clear” a case. Hang up now. Do not pay. Call 1930.';
  } else if (has('sextortion')) {
    verdict = 'scam';
    title = 'Sextortion threat';
    advice = 'Do not pay — paying leads to more demands. Save evidence, report at cybercrime.gov.in or 1930. StopNCII.org can help stop images spreading.';
  } else if ((has('payment') && (has('urgency') || has('lure') || has('threat') || has('link'))) || (has('lure') && has('link'))) {
    verdict = 'likely';
    title = 'Likely a scam';
    advice = 'Do not pay or share OTP / PIN. Contact the organisation using a number you find yourself. If you paid, call 1930 within the hour.';
  } else if (flags.length) {
    verdict = 'careful';
    title = 'Be careful';
    advice = 'Some warning signs. Verify independently before you do anything.';
  }
  return { verdict, title, advice, flags };
}
