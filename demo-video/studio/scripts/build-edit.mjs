// Writes src/segments.json and the phone scenes of src/timeline.json from the edit below.
// Each clip is [raw source, from, to (source seconds), seconds on screen, device?, blur boxes?].
// One proxy is cut per clip, so a clip always plays its whole proxy.
//
//   node scripts/build-edit.mjs && node scripts/proxies.mjs && node scripts/durations.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Blur boxes, proxy pixels (600 px wide). Demo data, but phone numbers and demo-only hints are hidden anyway.
const PHONE_FIELD = { x: 60, y: 484, w: 220, h: 52 }; // c01 contact form, Phone field
const SAVED_NUMBER = { x: 110, y: 275, w: 210, h: 30 }; // c01 saved contact card, number
const DEMO_PIN_HINT = { x: 170, y: 546, w: 260, h: 54 }; // c01 PIN screen, "Demo: use 1234 / 9999"

const W = 'watch';
const edit = [
  { id: 'onboarding', vo: 'v01', chimes: [6.4], kicker: 'Setup', title: 'Ready in *two minutes*',
    subtitle: 'Pick English, Telugu or Hindi, add a trusted contact, then set a normal PIN and a secret SOS PIN.',
    chips: ['3 languages', '2 PINs'],
    clips: [
      ['c01_onboarding', 8.0, 11.0, 1.5],
      ['c01_onboarding', 33.0, 40.8, 2.6, null, [PHONE_FIELD]],
      ['c01_onboarding', 41.8, 43.5, 1.0, null, [SAVED_NUMBER]],
      ['c01_onboarding', 62.0, 66.0, 1.2, null, [DEMO_PIN_HINT]],
      ['c01_onboarding', 146.0, 150.0, 1.6],
    ] },
  { id: 'home', vo: 'v02', kicker: 'Home', title: 'Calm, honest, *ready*',
    subtitle: 'An honest status, how safe this place is right now, and the people who will come for you.',
    chips: ['Am I safe here?', 'Trusted contacts'],
    clips: [
      ['c02_home', 0.0, 5.0, 3.4],
      ['c02_home', 6.0, 13.0, 4.5],
    ] },
  { id: 'menu', vo: 'v03', kicker: 'Menu', title: 'One *simple* menu',
    subtitle: 'Emergency, Travel Safe, Stay Private, and Help & Rights: the rest of the app, in one place.',
    clips: [
      ['c02_home', 27.0, 31.0, 2.0],
      ['c02_home', 33.0, 36.0, 2.0],
      ['c02_home', 36.0, 40.0, 2.2],
      ['c02_home', 42.0, 46.0, 2.3],
    ] },
  { id: 'sos', vo: 'v04', kicker: 'Emergency · SOS', title: 'Hold for *three seconds*',
    subtitle: 'A tap never sends it. Your contacts get your live location, audio evidence is recorded, and help escalates step by step.',
    chips: ['Live location', 'Audio evidence', 'Escalation'],
    clips: [
      ['c03_sos', 7.0, 9.0, 1.6],
      ['c03_sos', 13.5, 17.5, 3.0],
      ['c03_sos', 17.5, 23.0, 3.2],
      ['c03_sos', 29.5, 34.5, 3.4],
    ] },
  { id: 'pin', vo: 'v05', chimes: [6.4], kicker: 'Emergency · Cancel', title: 'A PIN that *protects you*',
    subtitle: 'Your normal PIN stops SOS. Your secret PIN shows “cancelled” while help keeps coming, silently.',
    chips: ['Secret duress PIN'],
    clips: [
      ['c03_sos', 41.0, 44.5, 2.6],
      ['c03_sos', 54.0, 60.0, 3.6],
      ['c03_sos', 65.0, 69.0, 4.3],
    ] },
  { id: 'watch', vo: 'v06', kicker: 'Apple Watch', title: 'Help from your *wrist*',
    subtitle: 'Hold SOS on the watch. It hands off to your iPhone, and your circle is alerted.',
    chips: ['watchOS app', 'Hand-off'],
    clips: [
      ['w01_watch', 3.0, 8.8, 2.4, W],
      ['w01_watch', 9.0, 13.0, 1.6, W],
      ['c10_watchphone', 9.0, 14.0, 2.0],
      ['c10_watchphone', 25.0, 29.0, 1.7],
    ] },
  { id: 'map', vo: 'v07', kicker: 'Travel Safe', title: 'Safer routes, *real help*',
    subtitle: 'Apple Maps with help points nearby, and a safety check on the route home.',
    clips: [
      ['c04_map', 0.0, 3.0, 1.6],
      ['c04_map', 7.0, 10.0, 1.5],
      ['c04_map', 13.0, 16.0, 1.5],
      ['c04_map', 20.0, 22.5, 1.6],
    ] },
  { id: 'walk', vo: 'v08', chimes: [2.9], kicker: 'Travel Safe · Walk With Me', title: 'Never walk *alone*',
    subtitle: 'Set an arrival time; miss it and your contacts get your location. Fake Call gives you a way out.',
    chips: ['Walk With Me', 'Fake Call'],
    clips: [
      ['c05_walk', 8.5, 15.5, 2.8],
      ['c05_walk', 16.5, 18.5, 1.2],
      ['c05_walk', 52.0, 55.0, 1.6],
      ['c05_walk', 56.5, 61.0, 2.3],
    ] },
  { id: 'sakhi', vo: 'v09', kicker: 'On-device AI · Sakhi', title: 'An AI that stays *on your phone*',
    subtitle: 'Ask in English, Telugu, Hindi or Tenglish. Clear answers that cite the law and section, fully offline.',
    chips: ['Runs on the phone', 'Cited answers', 'Tenglish'],
    clips: [
      ['c06b_sakhi', 0.5, 4.0, 2.0],
      ['c06b_sakhi', 5.0, 10.5, 2.4],
      ['c06b_sakhi', 11.0, 17.0, 3.8],
      ['c06b_sakhi', 19.0, 23.0, 3.7],
    ] },
  { id: 'danger', vo: 'v10', kicker: 'On-device AI · Danger check', title: "It knows when it's *urgent*",
    subtitle: 'Real danger in a message brings up SOS with a 10-second countdown you can cancel. Safety rules decide, not the AI.',
    chips: ['Rules, not the AI'],
    clips: [
      ['c06b_sakhi', 26.5, 28.0, 1.5],
      ['c06b_sakhi', 28.0, 33.0, 3.5],
      ['c06b_sakhi', 38.0, 39.0, 1.6],
      ['c06b_sakhi', 39.0, 45.0, 4.0],
    ] },
  { id: 'scam', vo: 'v11', kicker: 'On-device AI · Scam check', title: 'Stops scams *early*',
    subtitle: '“Digital arrest” calls and fake KYC messages are flagged, explained, and sent to helpline 1930 in the golden hour.',
    chips: ['Helpline 1930'],
    clips: [
      ['c11_scam', 6.5, 8.0, 1.2],
      ['c11_scam', 8.0, 13.0, 3.4],
      ['c11_scam', 14.5, 16.0, 1.2],
      ['c11_scam', 19.5, 24.0, 3.1],
    ] },
  { id: 'sound', vo: 'v12', kicker: 'On-device AI · Safe Mode', title: 'Hears a scream, *not the TV*',
    subtitle: 'Two signals must agree, a scream and a sudden jolt, before a countdown starts. A TV serial does nothing.',
    chips: ['Sound + motion'],
    clips: [
      ['c07_sound', 0.0, 2.0, 1.4],
      ['c07_sound', 6.5, 11.0, 2.8],
      ['c07_sound', 13.0, 17.0, 2.4],
      ['c07_sound', 26.5, 29.5, 2.8],
    ] },
  { id: 'private', vo: 'v13', kicker: 'Stay Private', title: 'Spot trackers, *stay private*',
    subtitle: 'Find Bluetooth trackers that follow you, then walk through a guided phone privacy check.',
    chips: ['Tracker Scan', 'Privacy Check'],
    clips: [
      ['c08_private', 2.0, 4.0, 1.0],
      ['c08_private', 25.5, 29.5, 1.7],
      ['c08_private', 19.0, 22.0, 1.5],
      ['c08_private', 113.5, 117.0, 1.6],
      ['c08_private', 121.5, 124.0, 1.6],
    ] },
  { id: 'disguise', vo: 'v14', chimes: [4.5], kicker: 'Disguise', title: 'Hidden in *plain sight*',
    subtitle: 'A calculator that really works. Type your PIN and press equals to open the real app.',
    chips: ['Calc+'],
    clips: [
      ['c09_disguise', 0.5, 2.0, 1.0],
      ['c09_disguise', 13.5, 15.5, 1.8],
      ['c09_disguise', 15.8, 17.4, 1.6],
      ['c09_disguise', 17.4, 20.0, 2.5],
    ] },
];

const segments = [];
const phoneScenes = edit.map((s) => {
  const clips = s.clips.map(([src, from, to, dur, d, blur], i) => {
    const id = `${s.id}${String.fromCharCode(97 + i)}`;
    segments.push({ id, src, from, to, ...(blur ? { blur } : {}) });
    return { c: id, in: 0, out: +(to - from).toFixed(3), dur, ...(d ? { d } : {}) };
  });
  const dur = +clips.reduce((a, c) => a + c.dur, 0).toFixed(2);
  const { clips: _, ...rest } = s;
  return { ...rest, type: 'phone', dur, voAt: 0.5, clips };
});

const segPath = join(root, 'src', 'segments.json');
const segFile = JSON.parse(readFileSync(segPath, 'utf8'));
writeFileSync(segPath, JSON.stringify({ _note: segFile._note, segments }, null, 1) + '\n');

const tlPath = join(root, 'src', 'timeline.json');
const tl = JSON.parse(readFileSync(tlPath, 'utf8'));
const keep = Object.fromEntries(tl.scenes.filter((s) => s.type !== 'phone').map((s) => [s.id, s]));
tl.scenes = [keep.intro, ...phoneScenes, keep.console, keep.outro];
writeFileSync(tlPath, JSON.stringify(tl, null, 1) + '\n');
const total = tl.scenes.reduce((a, s) => a + s.dur, 0);
console.log(`${segments.length} segments, ${tl.scenes.length} scenes, ${total.toFixed(1)} s`);
