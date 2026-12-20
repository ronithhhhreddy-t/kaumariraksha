// Every known limitation, shown in Settings → About (kept in sync with docs/LIMITATIONS.md).
import { models } from '@mother/core';
import { listener } from '../modules/mother-native';

export const LIMITS: { title: string; items: string[] }[] = [
  { title: 'Android', items: [
    'SMS goes out by itself. WhatsApp messages and a call to 112 need one tap: WhatsApp and Android do not let an app do these alone.',
    '“Sent” means the mobile network took the SMS; only “Delivered” means it reached her phone.',
    'After the phone restarts, open MOTHER:001 once so listening with the screen off can start again.',
    'Pressing the power button 5 times may also start the phone’s own Emergency SOS, which can call 112. An app cannot see or stop that.',
    'Without internet, listening works only in languages whose speech pack is on the phone. Holding or tapping the SOS button always works.',
  ] },
  { title: 'iPhone', items: [
    'iOS cannot send SMS or place calls silently: a silent SOS on iPhone relies on the optional server; otherwise the SMS composer needs one tap.',
    'Safe Mode listening works only while the app is open or keeps an active audio session (orange microphone dot).',
    'The home-screen app NAME cannot change with a disguise; only the icon can, and iOS shows an alert when it changes.',
    'No quick-settings tile or boot receiver on iPhone (Android build).',
    'Bluetooth SOS relay (off by default) only helps when another MOTHER:001 phone with the relay on is nearby; two iPhones that are both in the background rarely find each other. Not tested on real phones yet.',
  ] },
  { title: 'Apple Watch', items: [
    'The watch cannot send SMS by itself — it uses the iPhone, the server, or a call you tap.',
    'No background microphone or raw motion outside a Walk Home session.',
    'Apple’s fall-detection API needs Apple’s entitlement (not granted yet) and runs Apple’s own SOS first.',
    'The watch app’s name and icon cannot change per disguise.',
    'Live heart rate needs an active session; HealthKit history alone is not real-time.',
  ] },
  { title: 'AI models', items: [
    'The keyword model (MotherKWS) was trained on synthetic system voices only and misses its targets on unseen voices — it is a high-threshold extra signal; on-device speech recognition and the fuzzy matcher do the main work.',
    'Text models (scam, danger signs, Sakhi intent) were trained on synthetic and template data written from official advisories; real-world accuracy is unmeasured.',
    'No on-device large language model ships in this build: Sakhi answers are extractive, grounded and cited.',
    'Danger-sign checks are not a diagnosis; Manasu is not a screening tool.',
  ] },
  { title: 'Data', items: [
    'Nearby places come from live map services and are not verified by us. Call before you rely on one.',
    'Several AP schemes (Thalliki Vandanam, Deepam-2) are unverified: only news reports were found.',
    'Legal, clinical and nutrition content needs professional review (docs/REVIEWS.md).',
    'Satellite and transit map modes are off: no licensed imagery or APSRTC feed is connected. Routing server not connected.',
  ] },
];

export function modelInfoText() {
  const info = listener.info();
  const m = models.modelInfo().map((x) => `${x.name}: ${x.loaded ? `v${x.version}` : 'rules fallback'}`).join(' · ');
  return `${m} · Apple sound classifier ${info.builtinClassifier ? '✓' : '—'} · MotherKWS ${info.kwsModel ? '✓' : '—'}`;
}
