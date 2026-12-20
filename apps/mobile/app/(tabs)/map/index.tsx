// Safe Map — the iOS 26 Maps experience for MOTHER:001 (Figma "Apple Maps iOS26" + the Directions reference):
// a full-screen map (Apple Maps on iPhone, MapLibre/OSM on Android), a top-left safety chip, a right-hand control
// stack, and one floating sheet that moves through four states:
//   browse      search pill · category chips · Places (Home / Work / 24×7 help) · Recents · Help nearby
//   place       share · name · close · Directions (with real drive time) / Call / Website · Hours · Distance ·
//               MOTHER:001 safety check · Source · Protected journey
//   directions  transport modes (only modes a provider routes here) · stops (add, remove, reorder, swap) ·
//               Now / Avoid (only when the provider applies them) · real alternatives with ETA, distance, traffic
//               kind and a safety check · GO
//   nav         next manoeuvre, distance to it, arrival time, time and distance left, re-routing after a sustained
//               deviation, and — when protected — the "are you safe?" check (never an automatic SOS)
// Data: providers via src/map/service.ts (Apple MapKit on the iPhone; Mappls / TomTom / public OSM through our server
// elsewhere). Help points from the verified list (offline). Reports: hers, plus synthetic ones only in demo mode.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Platform, Alert, Linking, Share, Keyboard, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { Stack, useLocalSearchParams, useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as SMS from 'expo-sms';
import * as Crypto from 'expo-crypto';
import {
  computeScore, nearest, haversine, data, formatDuration, arrivalClock, navProgress, rerouteCheck, assessRoute, startJourney, tickJourney, answerJourney, endJourney, tickZone, initialZoneState,
  type Fix, type LatLng, type TravelMode, type Avoid, type RouteResult, type Route, type NavProgress, type RerouteState, type JourneyState, type JourneyPlan, type JourneyMode, type FailReason, type Place, type ZoneAlertState,
} from '@mother/core';
import { MapCanvas } from '../../../src/map/canvas';
import type { MapCanvasHandle, MapPin, MapLine, MapBubble, MapCircle, CameraTarget } from '../../../src/map/types';
import { ControlStack, CornerChip, MapSheet, SearchPill, Material, tap } from '../../../src/map/ui';
import { BrowsePanel, SearchField, PlaceHeader, PlacePanel, DirectionsPanel, NavBanner, NavFooter, DeviationPrompt, CATS, catOf, SOURCE_NAME, type CatKey, type Sel, type Stop, type When } from '../../../src/map/panels';
import { mapCaps, availableModes, optionsFor, route as fetchRoute, nearby, search, mapSurface, placeDetails, autocomplete, reverseGeocode, type MapCaps } from '../../../src/map/service';
import { GoogleShell, GoogleNavigation } from '../../../src/map/google';
import { T, Icon } from '../../../src/ui';
import { openDrawer } from '../../../src/nav/drawer';
import { useStore, setSettings, type MapRecent } from '../../../src/state/store';
import { useNearHelp, asHelpPoints } from '../../../src/map/near-help';
import { cachedFix, currentFix, setSimulated, usingDemo, watchFixes, ensurePermission } from '../../../src/platform/location';
import { trigger, startCheckin, setWatchJourney } from '../../../src/sos/engine';
import { useT, useTheme } from '../../../src/theme';
import { log } from '../../../src/platform/log';

type HP = { id: string; type: string; name: { en: string; te?: string; hi?: string }; lat: number; lng: number; phone?: string; staffed24x7?: boolean; verified?: boolean | string };
// before the phone has a position: all of India, never somebody else's city
const COUNTRY = { lat: 21.0, lng: 78.5 };
type UI = 'browse' | 'place' | 'directions' | 'nav';
const JOURNEY_MODE: Record<TravelMode, JourneyMode> = { walk: 'walk', drive: 'cab', two_wheeler: 'own', cycle: 'own', transit: 'bus' };
const DEMO_SPEED: Record<TravelMode, number> = { walk: 1.4 * 6, cycle: 4.5 * 5, drive: 11 * 4, two_wheeler: 10 * 4, transit: 8 * 4 }; // m/s, sped up for demos

const toSel = (p: Place): Sel | null => (p.lat == null || p.lng == null ? null : { id: p.id || `${p.name}@${p.lat},${p.lng}`, name: p.name, address: p.address, lat: p.lat, lng: p.lng, phone: p.phone, url: p.url ?? null, category: p.category ?? p.type, openingHours: p.openingHours ?? null, source: (p.source ?? 'osm') as Sel['source'], distanceM: p.distanceM,
  rating: p.rating ?? null, ratingCount: p.ratingCount ?? null, openNow: p.openNow ?? null, hours: p.hours ?? null, googleMapsUri: p.googleMapsUri ?? null, photos: p.photos, reviews: p.reviews });
const G = mapSurface() === 'google'; // Android with a Google key: Google map, Google places and routes, Navigation SDK

export default function SafeMap() {
  const router = useRouter();
  const { tr, L, lang } = useT();
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const canvas = useRef<MapCanvasHandle>(null);
  const params = useLocalSearchParams<{ q?: string; cat?: string }>();
  const demo = useStore((s) => s.settings.demo);
  const myReports = useStore((s) => s.reports);
  const profile = useStore((s) => s.profile);
  const contacts = useStore((s) => s.contacts);
  const recentsRaw = useStore((s) => s.settings.mapRecents ?? []);

  const bottomInset = Platform.OS === 'ios' ? 142 : 178; // clear of the tab bar and its SOS accessory
  const [fix, setFix] = useState<Fix | null>(null);
  const [caps, setCaps] = useState<MapCaps | null>(null);
  const [ui, setUi] = useState<UI>('browse');
  const [detent, setDetent] = useState(0);
  const [camera, setCamera] = useState<CameraTarget | null>({ ...(cachedFix() ?? COUNTRY), zoom: cachedFix() ? 14 : 4, key: 0 });
  const camKey = useRef(1);
  const moveTo = (t: Omit<CameraTarget, 'key'>) => setCamera({ ...t, key: camKey.current++ });
  const [traffic, setTraffic] = useState(false);
  const [threeD, setThreeD] = useState(true);
  const [layer, setLayer] = useState<{ help: boolean; reports: boolean }>({ help: true, reports: false });
  const [layersOpen, setLayersOpen] = useState(false);

  // browse
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [cat, setCat] = useState<CatKey | null>(null);
  const [results, setResults] = useState<Sel[] | null>(null);
  const [resultsNote, setResultsNote] = useState<string | null>(null);
  const [attribution, setAttribution] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // place
  const [sel, setSel] = useState<Sel | null>(null);
  const [eta, setEta] = useState<string | null>(null);
  const [etaBusy, setEtaBusy] = useState(false);
  // directions
  const [stops, setStops] = useState<Stop[]>([]);
  const [mode, setMode] = useState<TravelMode>('drive');
  const [when, setWhen] = useState<When>({ kind: 'now' });
  const [avoid, setAvoid] = useState<Avoid[]>([]);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [routing, setRouting] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [protect, setProtect] = useState(true);
  const [answerMin, setAnswerMin] = useState(2);
  const [addingStop, setAddingStop] = useState(false);
  // navigation
  const [nav, setNav] = useState<{ route: Route; attribution: string; progress: NavProgress; simulated: boolean; rerouting: boolean } | null>(null);
  const navRef = useRef<{ route: Route; reroute: RerouteState; journey: JourneyState | null; plan: JourneyPlan | null; simAlong: number; offset: number; wrongTurn: boolean; stop: (() => void) | null; dest: LatLng; destName: string; via: LatLng[]; zone: ZoneAlertState; google?: boolean } | null>(null);
  const [zoneAlert, setZoneAlert] = useState<{ title: string; why: string[] } | null>(null);
  const sensitivity = useStore((s) => s.settings.sensitivity);
  const [ask, setAsk] = useState<{ reason: string; at: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [suggestions, setSuggestions] = useState<{ id: string; main: string; secondary: string }[]>([]);
  const session = useRef('');
  const [gnav, setGnav] = useState<{ routeToken: string | null; wrongTurn: boolean } | null>(null);
  const sdkLine = useRef<LatLng[] | null>(null);

  useEffect(() => { currentFix(8000).then((f) => { setFix(f); if (f) moveTo({ lat: f.lat - 0.002, lng: f.lng, zoom: 15 }); }).catch(() => {}); mapCaps().then(setCaps); }, []);
  useFocusEffect(useCallback(() => () => setLayersOpen(false), []));
  const here: LatLng = fix ?? COUNTRY;
  const near = useNearHelp(fix);
  const HELP = useMemo(() => asHelpPoints(near.places) as unknown as HP[], [near.places]);
  /** Camera that shows `pts` inside the map area left visible above a sheet of height `sheetH`. iOS (expo-maps):
   *  the view's width spans 360/2^zoom degrees of longitude; MapLibre: 512 points per tile at zoom 0. */
  const fitView = (pts: LatLng[], sheetH: number, maxZoom = 16.5): Omit<CameraTarget, 'key'> => {
    const list = pts.length ? pts : [here];
    const lats = list.map((p) => p.lat), lngs = list.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const midLat = (minLat + maxLat) / 2, midLng = (minLng + maxLng) / 2, cosL = Math.cos((midLat * Math.PI) / 180);
    const visTop = insets.top + 56, visBottom = H - bottomInset - sheetH - 12, visH = Math.max(140, visBottom - visTop);
    const need = Math.max(Math.max(maxLng - minLng, 0.003) / (0.8 * (W - 90)), Math.max(maxLat - minLat, 0.003) / (0.8 * visH * cosL));
    const world = Platform.OS === 'ios' ? W : 512;
    const zoom = Math.max(3, Math.min(maxZoom, Math.log2(360 / (world * need))));
    const dpp = 360 / (world * 2 ** zoom);
    const dy = H / 2 - (visTop + visBottom) / 2; // how far above the screen centre the visible centre is
    const pad = Math.max(0, (0.003 - Math.max(maxLat - minLat, maxLng - minLng)) / 2); // single points: frame ~300 m around them
    return { lat: midLat - dy * dpp * cosL, lng: midLng, zoom, bounds: [minLng - pad, minLat - pad, maxLng + pad, maxLat + pad], padding: { top: visTop, bottom: H - visBottom, left: 36, right: 76 } };
  };


  // ── data the app has: help points (verified list), reports (hers + demo synthetic), safety score ──
  const reports = useMemo(() => [...myReports, ...(demo ? (data.demoReports() as never[]) : [])] as { lat: number; lng: number; severity: number; category: string; createdAt: number }[], [myReports, demo]);
  const helpSel = useMemo(() => near.places.filter((p) => p.kind !== 'pharmacy').map((p): Sel => ({ id: `hp:${p.id}`, name: p.name, address: p.address, lat: p.lat, lng: p.lng, phone: p.phone, category: p.kind, openingHours: p.hours, source: p.source === 'pack' ? 'verified' : (p.source as Sel['source']), verified: p.verified, distanceM: p.dist })), [near.places]);
  const scoreHere = useMemo(() => (fix && near.places.length ? computeScore({ at: fix, reports, helpPoints: asHelpPoints(near.places) as never[] }) : null), [fix, reports, near.places]);
  const recents: Sel[] = recentsRaw.map((r) => ({ ...r, source: r.source as Sel['source'], distanceM: haversine(here, r) }));
  const home: Sel | null = profile.home ? { id: 'home', name: profile.home.label || tr('Home', 'ఇల్లు', 'घर'), address: '', lat: profile.home.lat, lng: profile.home.lng, source: 'verified', distanceM: haversine(here, profile.home) } : null;
  const work: Sel | null = profile.work ? { id: 'work', name: profile.work.label || tr('Work', 'ఆఫీస్', 'काम'), address: '', lat: profile.work.lat, lng: profile.work.lng, source: 'verified', distanceM: haversine(here, profile.work) } : null;

  // ── browse actions ──
  const runCategory = async (k: CatKey) => {
    Keyboard.dismiss(); setCat(k); setQuery(''); setResults(null);
    if (!fix) { setResults([]); setResultsNote(tr('Waiting for your position. Turn on Location if this takes long.', 'మీ స్థానం కోసం వేచి ఉంది. ఆలస్యమైతే లొకేషన్ ఆన్ చేయండి.', 'आपकी लोकेशन का इंतज़ार है। देर लगे तो लोकेशन चालू करें।')); setDetent(1); setUi('browse'); return; }
     setResultsNote(null); setAttribution(null); setDetent(1); setUi('browse');
    if (k === 'help') { setResults(helpSel.slice(0, 15)); setAttribution(near.attribution); if (!helpSel.length) setResultsNote(near.loading ? '…' : placesFailure('unavailable')); moveTo(fitView(helpSel.slice(0, 8).concat([{ ...here } as Sel]), detentsBrowse[1])); return; }
    setBusy(true);
    const r = await nearby({ at: here, category: k, radiusM: 3000 });
    setBusy(false);
    if (!r.ok) { setResults([]); setResultsNote(placesFailure(r.reason)); return; }
    const list = r.places.map(toSel).filter((x): x is Sel => !!x);
    setResults(list); setAttribution(r.attribution ?? SOURCE_NAME[r.provider]);
    if (r.places.length > list.length) setResultsNote(tr(`${r.places.length - list.length} result(s) had no map position and are left out.`, 'కొన్ని ఫలితాలకు స్థానం లేదు.', 'कुछ परिणामों की लोकेशन नहीं थी।'));
    if (list.length) moveTo(fitView([...list.slice(0, 10), here], detentsBrowse[1]));
  };
  const placesFailure = (reason: FailReason) => reason === 'not_configured' || reason === 'unavailable'
    ? tr('Place search cannot be reached right now. Help saved on this phone still shows under 24×7 help.', 'ప్రదేశాల శోధన ఇప్పుడు అందుబాటులో లేదు. ఈ ఫోన్‌లో సేవ్ చేసిన సహాయ కేంద్రాలు 24×7 సహాయంలో కనిపిస్తాయి.', 'जगह खोज अभी नहीं हो पा रही। फ़ोन पर सेव की हुई मदद 24×7 मदद में दिखती है।')
    : reason === 'rate_limited' || reason === 'quota' ? tr('Too many searches just now. Try again in a minute.', 'ఇప్పుడు ఎక్కువ శోధనలు. ఒక నిమిషంలో మళ్లీ.', 'अभी बहुत खोजें। एक मिनट बाद।') : tr('Nothing could be searched.', 'శోధించలేకపోయాం.', 'खोज नहीं हो सकी।');
  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 2) return;
    Keyboard.dismiss(); setCat(null); setBusy(true); setResults(null); setResultsNote(null); setDetent(1); setSuggestions([]); session.current = '';
    const local = helpSel.filter((h) => h.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3);
    const r = await search({ at: here, query: q, limit: 15 });
    setBusy(false);
    const list = r.ok ? r.places.map(toSel).filter((x): x is Sel => !!x).map((x) => ({ ...x, distanceM: x.distanceM ?? haversine(here, x) })) : [];
    setResults([...local, ...list]); setAttribution(r.ok ? r.attribution ?? SOURCE_NAME[r.provider] : null);
    if (!r.ok) setResultsNote(placesFailure(r.reason));
    if (addingStop && list.length === 1) addStop(list[0]);
    else if (list.length) moveTo(fitView(list.slice(0, 8), detentsBrowse[1]));
  };
  useEffect(() => { // Sakhi / deep links: ?cat=cafe (outing ideas) or ?q=police (find help)
    const k = (params.cat ?? (params.q && /police/i.test(params.q) ? 'police' : params.q ? 'help' : null)) as CatKey | null;
    if (k && CATS.some((x) => x.k === k)) { const t = setTimeout(() => runCategory(k), 600); return () => clearTimeout(t); }
  }, [params.cat, params.q]);

  const remember = (s: Sel) => {
    if (s.source === 'verified' && (s.id === 'home' || s.id === 'work')) return;
    const r: MapRecent = { id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng, source: s.source };
    setSettings({ mapRecents: [r, ...recentsRaw.filter((x) => x.id !== s.id)].slice(0, 8) });
  };
  const choose = (s: Sel) => {
    if (addingStop) { addStop(s); return; }
    tap(); Keyboard.dismiss(); setSel(s); setUi('place'); setDetent(1); setEta(null); remember(s);
    moveTo(fitView([s], detentsPlace[1], 15.5));
    setEtaBusy(true);
    fetchRoute({ from: here, to: s, mode: 'drive', alternatives: false }).then((r) => { setEtaBusy(false); setEta(r.ok ? formatDuration(r.routes[0].durationS) : null); });
    // Google place card: hours, reviews and photos are fetched only when she opens it (cost and freshness)
    if (s.source === 'google' && !s.reviews) placeDetails(s.id).then((d) => { const full = d.ok ? toSel(d.place) : null; if (full) setSel((cur) => (cur && cur.id === s.id ? { ...full, distanceM: cur.distanceM } : cur)); });
  };
  // Google autocomplete (Android with a Google key): from the 3rd letter, 350 ms after typing stops, one session token per search
  useEffect(() => {
    if (!G || !focused || query.trim().length < 3) { setSuggestions([]); return; }
    if (!session.current) session.current = Crypto.randomUUID();
    const t = setTimeout(() => { autocomplete(here, query, session.current).then((r) => setSuggestions(r.ok ? r.suggestions : [])); }, 350);
    return () => clearTimeout(t);
  }, [query, focused]);
  const pickSuggestion = async (id: string) => {
    setBusy(true); setSuggestions([]); session.current = '';
    const d = await placeDetails(id);
    setBusy(false);
    const s = d.ok ? toSel(d.place) : null;
    if (s) choose({ ...s, distanceM: haversine(here, s) }); else if (!d.ok) setResultsNote(placesFailure(d.reason));
  };
  // Google map: long-press drops a pin and asks Google what is there (Geocoding API)
  const dropPin = async (p: LatLng) => {
    const r = await reverseGeocode(p);
    choose({ id: `pin:${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, name: tr('Dropped pin', 'పడిన పిన్', 'गिराया पिन'), address: r.ok ? r.address : '', lat: p.lat, lng: p.lng, source: 'google', distanceM: haversine(here, p), reviews: [] });
  };
  const closePlace = () => { setSel(null); setUi('browse'); setDetent(results ? 1 : 0); };

  // ── directions ──
  const modes = caps ? availableModes(caps, here) : [];
  const opts = caps ? optionsFor(caps, mode, here) : null;
  const stagingOnly = !!caps?.server.find((p) => p.id === opts?.provider)?.stagingOnly;
  const openDirections = (to: Sel) => {
    const d = haversine(here, to);
    const pref: TravelMode = d < 1200 && modes.includes('walk') ? 'walk' : modes.includes('drive') ? 'drive' : modes[0] ?? 'drive';
    setMode(pref); setWhen({ kind: 'now' }); setAvoid([]); setChosen(0);
    setStops([{ key: 'me', label: fix?.demo ? tr('My location (demo)', 'నా స్థానం (డెమో)', 'मेरी लोकेशन (डेमो)') : tr('My Location', 'నా స్థానం', 'मेरी लोकेशन'), lat: here.lat, lng: here.lng, me: true }, { key: to.id, label: to.name, lat: to.lat, lng: to.lng }]);
    setUi('directions'); setDetent(1);
  };
  const addStop = (s: Sel) => {
    setAddingStop(false); setResults(null); setQuery('');
    setStops((st) => [...st.slice(0, -1), { key: `${s.id}:${Date.now()}`, label: s.name, lat: s.lat, lng: s.lng }, st[st.length - 1]]);
    setUi('directions'); setDetent(1);
  };
  const reqKey = `${mode}|${stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join(';')}|${when.kind}:${'at' in when ? when.at : 0}|${avoid.join(',')}`;
  useEffect(() => {
    if (ui !== 'directions' || stops.length < 2) return;
    let live = true;
    setRouting(true); setResult(null); setChosen(0);
    const t = setTimeout(async () => {
      const usable: { avoid: Avoid[]; departAt: boolean; arriveBy: boolean; alternatives: boolean } = opts ?? { avoid: [], departAt: false, arriveBy: false, alternatives: false };
      const r = await fetchRoute({
        from: stops[0], to: stops[stops.length - 1], via: stops.slice(1, -1).map((s) => ({ lat: s.lat, lng: s.lng })), mode,
        alternatives: stops.length === 2 && usable.alternatives, avoid: avoid.filter((a) => usable.avoid.includes(a)),
        ...(when.kind === 'depart' && usable.departAt ? { departAt: when.at } : {}), ...(when.kind === 'arrive' && usable.arriveBy ? { arriveBy: when.at } : {}),
      });
      if (!live) return;
      setRouting(false); setResult(r);
      if (r.ok) moveTo(fitView([...r.routes.flatMap((x) => x.geometry.filter((_, i) => i % 5 === 0)), ...stops], detentsDir[1]));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [ui, reqKey]);
  const safety = useMemo(() => (result?.ok ? result.routes.map((r) => (r.geometry.length > 1 ? assessRoute(r.geometry, { reports, helpPoints: HELP as never[], date: new Date(when.kind === 'now' ? Date.now() : when.at) }) : null)) : []), [result, reports, when]);
  const chooseWhen = () => {
    const o = opts!;
    const rows: { text: string; v: When }[] = [{ text: tr('Leave now', 'ఇప్పుడే', 'अभी निकलें'), v: { kind: 'now' } }];
    if (o.departAt) for (const m of [15, 30, 60, 120]) rows.push({ text: tr(`Leave in ${m >= 60 ? `${m / 60} h` : `${m} min`}`, `${m} ని. తర్వాత`, `${m} मिनट बाद निकलें`), v: { kind: 'depart', at: Date.now() + m * 60_000 } });
    if (o.arriveBy) for (const m of [30, 60, 120]) rows.push({ text: tr(`Arrive within ${m >= 60 ? `${m / 60} h` : `${m} min`}`, `${m} ని.లో చేరు`, `${m} मिनट में पहुँचें`), v: { kind: 'arrive', at: Date.now() + m * 60_000 } });
    Alert.alert(tr('When?', 'ఎప్పుడు?', 'कब?'), undefined, [...rows.map((r) => ({ text: r.text, onPress: () => setWhen(r.v) })), { text: tr('Cancel', 'రద్దు', 'रद्द'), style: 'cancel' as const }]);
  };
  const chooseAvoid = () => {
    const name: Record<Avoid, string> = { tolls: tr('Tolls', 'టోల్‌లు', 'टोल'), highways: tr('Highways', 'హైవేలు', 'हाईवे'), ferries: tr('Ferries', 'ఫెర్రీలు', 'फ़ेरी') };
    Alert.alert(tr('Avoid', 'నివారించు', 'बचें'), tr('Tap to switch on or off.', 'ఆన్/ఆఫ్ కోసం నొక్కండి.', 'चालू/बंद करने को दबाएँ।'), [
      ...opts!.avoid.map((a) => ({ text: `${avoid.includes(a) ? '✓ ' : ''}${name[a]}`, onPress: () => setAvoid((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a])) })),
      { text: tr('Done', 'సరే', 'ठीक'), style: 'cancel' as const },
    ]);
  };
  const closeDirections = () => { setUi(sel ? 'place' : 'browse'); setResult(null); setDetent(1); };

  // ── navigation ──
  const processFix = (f: Fix) => {
    const n = navRef.current; if (!n) return;
    const t = Date.now();
    const progress = navProgress(n.route, f);
    setFix(f);
    setNav((x) => (x ? { ...x, progress } : x));
    moveTo({ lat: f.lat - 0.0012, lng: f.lng, zoom: 17 });
    // progressive safety alerts: only when the check gets WORSE, with a cooldown and a minimum move (zones.ts)
    const z = tickZone(n.zone, { at: f, reports, helpPoints: HELP as never[] }, sensitivity);
    n.zone = z.state;
    if (z.decision.alert) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); setZoneAlert({ title: z.decision.title, why: z.decision.why }); setTimeout(() => setZoneAlert(null), 15_000); }
    setWatchJourney({ dest: n.destName, eta: arrivalClock(progress.leftS), leftMin: Math.max(1, Math.round(progress.leftS / 60)), status: n.journey?.status === 'asking' ? 'asking' : 'on_route', protected: !!n.journey });
    if (n.journey && n.plan) {
      if (journeyTick(f, t)) return;
    } else if (progress.arrived) { finishNav(true); return; }
    // re-route only when no safety question is open (a detour she confirmed re-plans the route)
    if (!n.journey || n.journey.status !== 'asking') {
      const rc = rerouteCheck(n.reroute, progress.offRouteM, f.acc, mode, t);
      n.reroute = rc.state;
      if (rc.reroute && (!n.journey || n.journey.status === 'detour')) reroute(f);
    }
  };
  /** The protected-journey check — the same on iPhone, on Android with MOTHER:001 guidance, and on Android with Google
   *  navigation. Returns true when the trip ended. */
  const journeyTick = (f: LatLng & { acc?: number }, t: number): boolean => {
    const n = navRef.current; if (!n?.journey || !n.plan) return false;
    const j = tickJourney(n.journey, n.plan, { lat: f.lat, lng: f.lng, acc: f.acc, t }, t);
    n.journey = j.state;
    if (j.action.kind === 'ask') { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); setAsk({ reason: j.action.reason, at: t }); }
    if (j.action.kind === 'escalate') escalate(j.action.reason, false);
    if (j.action.kind === 'arrived') { finishNav(true); return true; }
    return false;
  };
  /** Google navigation (Navigation SDK) location updates feed the same safety logic; guidance and rerouting are Google's. */
  const googleFix = (f: LatLng & { acc?: number }) => {
    const n = navRef.current; if (!n) return;
    const t = Date.now();
    setFix({ ...f, t, demo: usingDemo(), src: usingDemo() ? 'demo' : 'gps' } as Fix);
    const z = tickZone(n.zone, { at: f, reports, helpPoints: HELP as never[] }, sensitivity);
    n.zone = z.state;
    if (z.decision.alert) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); setZoneAlert({ title: z.decision.title, why: z.decision.why }); setTimeout(() => setZoneAlert(null), 15_000); }
    journeyTick(f, t);
  };
  const reroute = async (from: LatLng) => {
    const n = navRef.current; if (!n) return;
    setNav((x) => (x ? { ...x, rerouting: true } : x));
    const r = await fetchRoute({ from, to: n.dest, via: n.via, mode, alternatives: false });
    if (!navRef.current) return;
    setNav((x) => (x ? { ...x, rerouting: false } : x));
    if (r.ok && r.routes[0].geometry.length > 1) {
      n.route = r.routes[0]; n.simAlong = 0; n.offset = 0; n.wrongTurn = false;
      if (n.plan) n.plan = { ...n.plan, route: r.routes[0].geometry };
      setNav((x) => (x ? { ...x, route: r.routes[0] } : x));
      log.trace('map', 'rerouted');
    }
  };
  const go = async (i: number) => {
    if (!result?.ok) return;
    const r = result.routes[i];
    if (r.etaOnly || r.geometry.length < 2) return;
    const demoLoc = usingDemo();
    if (!demoLoc && !(await ensurePermission(false))) { Alert.alert(tr('Location needed', 'లొకేషన్ అవసరం', 'लोकेशन चाहिए'), tr('Allow location for MOTHER:001 in Settings to start navigation.', 'నావిగేషన్ కోసం సెట్టింగ్స్‌లో లొకేషన్ అనుమతించండి.', 'नेविगेशन के लिए सेटिंग्स में लोकेशन की अनुमति दें।')); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const dest = stops[stops.length - 1];
    const plan: JourneyPlan | null = protect ? { mode: JOURNEY_MODE[mode], route: r.geometry, dest, startedAt: Date.now(), etaMs: r.durationS * 1000, answerMs: answerMin * 60_000 } : null;
    const useGoogleNav = G && !!GoogleNavigation && !googleNavFailed.current && ['drive', 'two_wheeler', 'walk', 'cycle'].includes(mode);
    navRef.current = { route: r, reroute: { offCount: 0, lastRerouteAt: Date.now() }, journey: plan ? startJourney(plan, stops[0]) : null, plan, simAlong: 0, offset: 0, wrongTurn: false, stop: null, dest, destName: dest.label, via: stops.slice(1, -1), zone: initialZoneState(), google: useGoogleNav };
    setNav({ route: r, attribution: result.attribution ?? SOURCE_NAME[result.provider], progress: navProgress(r, stops[0]), simulated: demoLoc, rerouting: false });
    setUi('nav');
    if (useGoogleNav) { setGnav({ routeToken: r.routeToken ?? null, wrongTurn: false }); return; } // Google turn-by-turn with voice (Navigation SDK)
    if (demoLoc) {
      // Demo: move the simulated position along the route (sped up), so the whole flow can be seen without travelling
      const iv = setInterval(() => {
        const n = navRef.current; if (!n) return;
        n.simAlong += DEMO_SPEED[mode];
        const pts = n.route.geometry; let acc = 0, p: LatLng = pts[pts.length - 1], seg = Math.max(1, pts.length - 1);
        for (let k = 1; k < pts.length; k++) { const d = haversine(pts[k - 1], pts[k]); if (acc + d >= n.simAlong) { const f = (n.simAlong - acc) / (d || 1); p = { lat: pts[k - 1].lat + f * (pts[k].lat - pts[k - 1].lat), lng: pts[k - 1].lng + f * (pts[k].lng - pts[k - 1].lng) }; seg = k; break; } acc += d; }
        let q = p;
        if (n.wrongTurn && pts.length > 1) { // demo "wrong turn": 400 m to the side of the road, so it is really off the route
          const a = pts[seg - 1], b = pts[seg], cosL = Math.cos((p.lat * Math.PI) / 180);
          const ex = (b.lng - a.lng) * 111_320 * cosL, ny = (b.lat - a.lat) * 110_540, len = Math.hypot(ex, ny) || 1;
          q = { lat: p.lat + ((ex / len) * 400) / 110_540, lng: p.lng + ((-ny / len) * 400) / (111_320 * cosL) };
        }
        setSimulated(q);
        processFix({ ...q, acc: 10, t: Date.now(), demo: true, src: 'demo' } as Fix);
      }, 1000);
      navRef.current.stop = () => clearInterval(iv);
    } else {
      navRef.current.stop = await watchFixes(1000, processFix);
    }
  };
  const googleNavFailed = useRef(false);
  const finishNav = (arrived: boolean) => {
    setGnav(null); sdkLine.current = null;
    const n = navRef.current;
    n?.stop?.(); if (n?.journey) n.journey = endJourney(n.journey);
    navRef.current = null; setNav(null); setAsk(null); setUi('browse'); setDetent(0); setWatchJourney(null);
    if (arrived) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); Alert.alert(tr('You have arrived', 'మీరు చేరుకున్నారు', 'आप पहुँच गईं'), protect ? tr('Protected journey ended.', 'రక్షిత ప్రయాణం ముగిసింది.', 'सुरक्षित यात्रा ख़त्म।') : undefined); }
  };
  useEffect(() => () => { navRef.current?.stop?.(); }, []);
  // the "no answer" timer needs ticks even without new fixes
  useEffect(() => {
    if (!ask) return;
    const iv = setInterval(() => {
      setNow(Date.now());
      const n = navRef.current; if (!n?.journey || !n.plan) return;
      const j = tickJourney(n.journey, n.plan, null, Date.now());
      n.journey = j.state;
      if (j.action.kind === 'escalate') escalate(j.action.reason, false);
    }, 1000);
    return () => clearInterval(iv);
  }, [ask]);
  const answer = (a: 'safe' | 'detour' | 'help') => {
    const n = navRef.current; if (!n?.journey) { setAsk(null); return; }
    const r = answerJourney(n.journey, a === 'help' ? 'help' : 'safe', Date.now());
    n.journey = r.state; setAsk(null);
    if (a === 'help') { escalate('She asked for help during the journey', true); return; }
    if (n.google) { // Google re-routes by itself; the confirmed detour becomes the plan the check compares against
      if (sdkLine.current && n.plan) n.plan = { ...n.plan, route: sdkLine.current };
      setGnav((g) => (g ? { ...g, wrongTurn: false } : g));
      return;
    }
    if (fix) reroute(fix); // her confirmed detour: plan the way from where she is
  };
  /** Escalation goes only through the SOS coordinator: her "I need help" is a deliberate press (starts the SOS);
   *  no answer starts the coordinator's normal check-in, which she can still cancel. */
  const escalate = (reason: string, deliberate: boolean) => {
    setAsk(null);
    if (deliberate) trigger('button', { kind: 'safety', fix }).catch((e) => log.warn('map', 'sos trigger failed', e));
    else startCheckin(tr('You moved away from your planned route and did not answer. Are you safe?', 'మీరు మార్గం నుండి దూరమై జవాబు ఇవ్వలేదు. సురక్షితమా?', 'आप रास्ते से हटीं और जवाब नहीं दिया। सुरक्षित हैं?'), 'countdown', reason, 'safety', 'checkin-missed');
  };
  const contactTrusted = async () => {
    const who = contacts[0];
    if (!who) return;
    const msg = tr(`I moved off my planned route${fix ? ` near https://maps.apple.com/?ll=${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}` : ''}. Please call me.`, 'నేను నా మార్గం నుండి దూరమయ్యాను. దయచేసి కాల్ చేయండి.', 'मैं अपने रास्ते से हट गई हूँ। कृपया कॉल करें।');
    if (demo) { Alert.alert(tr('Demo mode', 'డెమో', 'डेमो'), tr(`No message is sent in demo mode. It would open a text to ${who.name}.`, 'డెమోలో సందేశం వెళ్లదు.', 'डेमो में संदेश नहीं जाता।')); return; }
    if (await SMS.isAvailableAsync()) await SMS.sendSMSAsync([who.phone], msg);
  };

  // ── map layers ──
  const pins: MapPin[] = useMemo(() => {
    const out: MapPin[] = [];
    if (ui === 'browse' && results) for (const r of results.slice(0, 25)) out.push({ id: r.id, lat: r.lat, lng: r.lng, title: r.name, kind: r.source === 'verified' ? 'help' : 'place', tint: cat ? catOf(cat).tint : '#ff7a1a', symbol: cat ? catOf(cat).icon : 'mappin' });
    if (ui === 'place' && sel) out.push({ id: sel.id, lat: sel.lat, lng: sel.lng, title: sel.name, kind: 'place', tint: sel.source === 'verified' ? '#c2185b' : '#ff7a1a', symbol: sel.source === 'verified' ? 'cross.case.fill' : 'mappin', selected: true });
    if ((ui === 'directions' || ui === 'nav') && stops.length) stops.slice(1).forEach((s, i, a) => out.push({ id: `stop:${s.key}`, lat: s.lat, lng: s.lng, title: s.label, kind: i === a.length - 1 ? 'dest' : 'stop', tint: i === a.length - 1 ? '#c2185b' : '#8e8e93', symbol: i === a.length - 1 ? 'mappin' : 'circle.fill' }));
    if (layer.help && (ui === 'browse' && !results)) for (const h of helpSel.slice(0, 10)) out.push({ id: h.id, lat: h.lat, lng: h.lng, title: h.name, kind: 'help', tint: '#c2185b', symbol: 'cross.case.fill' });
    return out;
  }, [ui, results, sel, stops, layer.help, helpSel, cat]);
  const lines: MapLine[] = useMemo(() => {
    if (ui === 'nav' && nav) return [{ id: 'line:nav', points: nav.route.geometry, color: '#1a73e8', width: 8 }];
    if (ui !== 'directions' || !result?.ok) return [];
    return result.routes.map((r, i) => ({ r, i })).filter(({ r }) => r.geometry.length > 1).sort((a, b) => (a.i === chosen ? 1 : 0) - (b.i === chosen ? 1 : 0))
      .map(({ r, i }) => ({ id: `line:${i}`, points: r.geometry, color: i === chosen ? '#1a73e8' : '#8fb8f2', width: i === chosen ? 8 : 6 }));
  }, [ui, result, chosen, nav]);
  const bubbles: MapBubble[] = useMemo(() => (ui === 'directions' && result?.ok ? result.routes.map((r, i): MapBubble | null => {
    const mid = r.geometry[Math.floor(r.geometry.length * (0.35 + 0.15 * i))];
    return mid ? { id: `bubble:${i}`, lat: mid.lat, lng: mid.lng, text: formatDuration(r.durationS), selected: i === chosen } : null;
  }).filter((b): b is MapBubble => !!b) : []), [ui, result, chosen]);
  const circles: MapCircle[] = useMemo(() => (layer.reports ? reports.slice(0, 60).map((r, i) => ({ id: `rep:${i}`, lat: r.lat, lng: r.lng, radiusM: 120 + r.severity * 30, fill: r.severity >= 4 ? 'rgba(229,37,79,0.22)' : 'rgba(255,170,0,0.22)', stroke: r.severity >= 4 ? 'rgba(229,37,79,0.6)' : 'rgba(255,170,0,0.6)' })) : []), [layer.reports, reports]);

  /** Hand-off to the platform's own maps app for spoken turn-by-turn (iPhone: Apple Maps; Android without the
   *  Navigation SDK: the Google Maps app). Only the destination is passed; nothing else leaves the app. */
  const handoff = (): { label: string; onPress: () => void } | null => {
    const d = stops[stops.length - 1];
    if (Platform.OS === 'ios') return { label: tr('Spoken directions in Apple Maps', 'Apple Mapsలో వాయిస్ దారి', 'Apple Maps में आवाज़ वाला रास्ता'), onPress: () => Linking.openURL(`maps://?daddr=${d.lat},${d.lng}&dirflg=${mode === 'walk' ? 'w' : mode === 'transit' ? 'r' : 'd'}`) };
    if (G && GoogleNavigation && mode !== 'transit') return null;
    return { label: tr('Spoken directions in the Google Maps app', 'Google Maps యాప్‌లో వాయిస్ దారి', 'Google Maps ऐप में आवाज़ वाला रास्ता'), onPress: () => Linking.openURL(`google.navigation:q=${d.lat},${d.lng}&mode=${mode === 'walk' ? 'w' : mode === 'cycle' ? 'b' : mode === 'two_wheeler' ? 'l' : 'd'}`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`)) };
  };
  // ── layout ──
  const detentsBrowse = [92, Math.round(H * 0.46), Math.round(H - insets.top - bottomInset - 16)];
  const detentsPlace = [178, Math.round(H * 0.52), Math.round(H - insets.top - bottomInset - 16)];
  const detentsDir = [176, Math.round(H * 0.56), Math.round(H - insets.top - bottomInset - 16)];
  const detents = ui === 'place' ? detentsPlace : ui === 'directions' ? detentsDir : detentsBrowse;
  const sheetTop = detents[Math.min(detent, detents.length - 1)];
  const initials = (profile.name || 'Me').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const scoreTone = scoreHere ? (scoreHere.band === 'green' ? c.success : scoreHere.band === 'amber' ? c.warning : c.accent) : c.muted;
  const deviationLeft = ask ? Math.round((answerMin * 60_000 - (now - ask.at)) / 1000) : 0;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <GoogleShell>
      <View style={{ flex: 1, backgroundColor: dark ? '#1c1c1e' : '#e9e5dc' }}>
        <MapCanvas ref={canvas} pins={pins} lines={lines} bubbles={bubbles} circles={circles} me={fix} traffic={traffic} threeD={threeD} dark={dark} camera={camera} bottomInset={bottomInset}
          onPinPress={(id) => { const s = [...(results ?? []), ...helpSel].find((x) => x.id === id); if (s) choose(s); }}
          onBubblePress={(id) => { const i = Number(id.split(':')[1]); if (Number.isFinite(i)) setChosen(i); }}
          onMapPress={() => setLayersOpen(false)}
          onLongPress={(p) => { if (G) { dropPin(p); return; } if (usingDemo()) { setSimulated(p); setFix({ ...p, acc: 15, t: Date.now(), demo: true, src: 'demo' } as Fix); } }} />

        {ui !== 'nav' ? (
          <>
            {G ? (
              /* Android with Google Maps: the familiar Google pattern — search bar and category chips at the top */
              <View style={{ position: 'absolute', top: insets.top + 8, left: 0, right: 0, gap: 8 }} pointerEvents="box-none">
                <View style={{ marginHorizontal: 12 }}>
                  <Material radius={28} style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
                    <SearchPill placeholder={tr('Search here', 'ఇక్కడ వెతకండి', 'यहाँ खोजें')} onPress={() => { setUi('browse'); setFocused(true); setDetent(2); }} initials={initials} onAvatar={openDrawer} />
                  </Material>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
                  {CATS.map((x) => (
                    <Pressable key={x.k} onPress={() => runCategory(x.k)} accessibilityRole="button" accessibilityState={{ selected: cat === x.k }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: cat === x.k ? '#1a73e8' : c.surface, elevation: 3 }}>
                      <Icon name={x.icon} size={14} color={cat === x.k ? '#fff' : x.tint} /><T v="small" w="semi" color={cat === x.k ? '#fff' : c.ink}>{L({ en: x.en, te: x.te, hi: x.hi })}</T>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}
            {/* top-left: the safety check where she is (the reference shows weather here) */}
            <View style={{ position: 'absolute', top: insets.top + (G ? 112 : 6), left: 12 }}>
              <CornerChip text={scoreHere ? String(Math.round(scoreHere.score)) : '–'} sub={tr('safety here', 'ఇక్కడ భద్రత', 'यहाँ सुरक्षा')} dot={scoreTone} label={tr('Safety check where you are', 'మీరున్న చోట భద్రత', 'जहाँ आप हैं वहाँ सुरक्षा')}
                onPress={() => Alert.alert(tr('Safety check here', 'ఇక్కడ భద్రత', 'यहाँ सुरक्षा'), [...(scoreHere?.reasons.slice(0, 4).map((r) => `• ${r.text}`) ?? []), '', tr('From time of day, moderated reports and nearby help. Not a guarantee.', 'సమయం, నివేదికలు, సహాయం ఆధారంగా. హామీ కాదు.', 'समय, रिपोर्ट और पास की मदद से। गारंटी नहीं।'), fix?.demo ? tr('Using the demo location.', 'డెమో స్థానం.', 'डेमो लोकेशन।') : ''].join('\n'),
                  [{ text: tr('OK', 'సరే', 'ठीक') }, { text: tr('Zones near me', 'దగ్గరి జోన్లు', 'पास के ज़ोन'), onPress: () => router.navigate('/(tabs)/map/zones' as never, { withAnchor: true }) }])} />
            </View>
            {/* right: control stack, just above the sheet */}
            {detent < 2 ? (
              <View style={{ position: 'absolute', right: 12, bottom: bottomInset + sheetTop + 12 }}>
                <ControlStack items={[
                  ...(Platform.OS === 'ios' ? [{ icon: 'binoculars.fill' as const, label: 'Look Around', onPress: () => canvas.current?.lookAround?.(sel ?? here).catch(() => {}) }] : []),
                  { icon: 'square.3.layers.3d' as const, label: tr('Map layers', 'మ్యాప్ పొరలు', 'मैप परतें'), onPress: () => setLayersOpen((x) => !x), active: layersOpen },
                  { icon: 'location.fill' as const, label: tr('My location', 'నా లొకేషన్', 'मेरी लोकेशन'), onPress: () => moveTo(fitView([here], sheetTop, 16)) },
                ]} />
              </View>
            ) : null}
            {layersOpen ? (
              <View style={{ position: 'absolute', right: 70, bottom: bottomInset + sheetTop + 12, width: 230 }}>
                <Material radius={20} style={{ padding: 6 }}>
                  {[
                    ...(Platform.OS === 'ios' || G ? [{ k: 'traffic', label: G ? tr('Traffic (Google Maps)', 'ట్రాఫిక్ (Google Maps)', 'ट्रैफ़िक (Google Maps)') : tr('Traffic (Apple Maps)', 'ట్రాఫిక్ (Apple Maps)', 'ट्रैफ़िक (Apple Maps)'), on: traffic, set: () => setTraffic(!traffic) }] : []),
                    { k: '3d', label: tr('3D map', '3D మ్యాప్', '3D मैप'), on: threeD, set: () => setThreeD(!threeD) },
                    { k: 'help', label: tr('24×7 help points', '24×7 సహాయం', '24×7 मदद'), on: layer.help, set: () => setLayer((l) => ({ ...l, help: !l.help })) },
                    { k: 'reports', label: demo ? tr('Reports (demo: synthetic)', 'నివేదికలు (డెమో)', 'रिपोर्ट (डेमो)') : tr('My reports', 'నా నివేదికలు', 'मेरी रिपोर्ट'), on: layer.reports, set: () => setLayer((l) => ({ ...l, reports: !l.reports })) },
                  ].map((x) => (
                    <View key={x.k} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, height: 44 }} onTouchEnd={() => { tap(); x.set(); }} accessibilityRole="switch" accessibilityState={{ checked: x.on }} accessible accessibilityLabel={x.label}>
                      <T style={{ flex: 1 }} v="small" w="semi">{x.label}</T>
                      <Icon name={x.on ? 'checkmark.circle.fill' : 'circle'} size={20} color={x.on ? '#1a73e8' : c.muted} />
                    </View>
                  ))}
                  {Platform.OS !== 'ios' && !G ? <T v="caption" muted style={{ padding: 8 }}>{tr('No traffic layer on Android: none of our sources supplies traffic tiles.', 'Androidలో ట్రాఫిక్ పొర లేదు.', 'Android पर ट्रैफ़िक परत नहीं।')}</T> : null}
                </Material>
              </View>
            ) : null}

            <MapSheet detents={detents} detent={Math.min(detent, detents.length - 1)} onDetent={setDetent} bottomInset={bottomInset}
              header={ui === 'browse' ? (
                focused || query || detent > 0 || addingStop
                  ? <SearchField value={query} onChange={setQuery} onSubmit={runSearch} onFocus={() => { setFocused(true); setDetent(2); }} placeholder={addingStop ? tr('Search for a stop', 'ఆపు వెతకండి', 'स्टॉप खोजें') : tr('Search Maps', 'మ్యాప్స్‌లో వెతకండి', 'मैप में खोजें')}
                      onCancel={focused || query || results || addingStop ? () => { Keyboard.dismiss(); setFocused(false); setQuery(''); setResults(null); setCat(null); setDetent(0); if (addingStop) { setAddingStop(false); setUi('directions'); setDetent(1); } } : undefined} autoFocus={focused} />
                  : G ? <View style={{ paddingVertical: 8 }}><T w="bold" style={{ fontSize: 18 }}>{tr('Explore nearby', 'దగ్గరలో చూడండి', 'आस-पास देखें')}</T><T v="small" muted>{tr('Places, help and safety around you', 'మీ చుట్టూ ప్రదేశాలు, సహాయం, భద్రత', 'आपके आसपास जगहें, मदद और सुरक्षा')}</T></View>
                  : <SearchPill placeholder={tr('Search Maps', 'మ్యాప్స్‌లో వెతకండి', 'मैप में खोजें')} onPress={() => { setFocused(true); setDetent(1); }} initials={initials} onAvatar={openDrawer} />
              ) : ui === 'place' && sel ? <PlaceHeader sel={sel} onClose={closePlace} onShare={() => Share.share({ message: `${sel.name}${sel.address ? `, ${sel.address}` : ''} https://maps.apple.com/?ll=${sel.lat.toFixed(5)},${sel.lng.toFixed(5)}&q=${encodeURIComponent(sel.name)}` })} />
                : ui === 'directions' ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <T w="bold" style={{ flex: 1, fontSize: 30, lineHeight: 38, letterSpacing: -0.6 }}>{tr('Directions', 'దారి', 'रास्ता')}</T>
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }} onTouchEnd={closeDirections} accessible accessibilityRole="button" accessibilityLabel={tr('Close directions', 'మూసివేయి', 'बंद करें')}><Icon name="xmark" size={15} color={c.muted} /></View>
                  </View>
                ) : null}>
              {ui === 'browse' && detent > 0 ? (
                <BrowsePanel query={query} setQuery={setQuery} onSubmit={runSearch} focused={focused} onFocus={() => setFocused(true)} cat={cat} onCat={runCategory}
                  results={results} resultsNote={resultsNote} busy={busy} onPick={choose} home={home} work={work} recents={recents} help={helpSel}
                  onRemoveRecent={(id) => setSettings({ mapRecents: recentsRaw.filter((r) => r.id !== id) })} attribution={attribution} suggestions={suggestions} onSuggestion={pickSuggestion} />
              ) : null}
              {ui === 'place' && sel ? (
                <PlacePanel sel={sel} eta={eta} etaBusy={etaBusy} safety={(() => { const s = computeScore({ at: sel, reports, helpPoints: HELP as never[] }); return { score: Math.round(s.score), band: s.band, reasons: s.reasons.map((r) => r.text) }; })()}
                  nearestHelp={(() => { const n = nearest(sel, HELP, (p) => Boolean(p.staffed24x7) && p.type !== 'relief'); return n.item && `hp:${n.item.id}` !== sel.id ? { name: L(n.item.name as never), dist: n.dist } : null; })()}
                  onDirections={() => openDirections(sel)} onCall={sel.phone ? () => (demo ? Alert.alert(tr('Demo mode', 'డెమో', 'डेमो'), tr('No number is dialled in demo mode.', 'డెమోలో కాల్ వెళ్లదు.', 'डेमो में कॉल नहीं जाती।')) : Linking.openURL(`tel:${sel.phone}`)) : null}
                  onWebsite={sel.url ? () => Linking.openURL(sel.url!) : null} onLookAround={Platform.OS === 'ios' ? () => canvas.current?.lookAround?.(sel).catch(() => {}) : null}
                  onProtect={() => { setProtect(true); openDirections(sel); }} saved={recentsRaw.some((r) => r.id === sel.id)} onSave={() => remember(sel)} />
              ) : null}
              {ui === 'directions' ? (
                <DirectionsPanel modes={modes} mode={mode} setMode={setMode} stops={stops}
                  onAddStop={() => { setAddingStop(true); setUi('browse'); setFocused(true); setQuery(''); setResults(null); setDetent(2); }} canAddStop={stops.length - 2 < (opts?.maxStops ?? 0) && mode !== 'transit'}
                  onRemoveStop={(k) => setStops((s) => s.filter((x) => x.key !== k))}
                  onMoveUp={(k) => setStops((s) => { const i = s.findIndex((x) => x.key === k); if (i <= 0) return s; const n = s.slice(); [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}
                  onSwap={() => setStops((s) => s.slice().reverse())}
                  when={when} whenOptions={{ depart: !!opts?.departAt, arrive: !!opts?.arriveBy }} onWhen={chooseWhen}
                  avoid={avoid} avoidOptions={opts?.avoid ?? []} onAvoid={chooseAvoid}
                  result={result} busy={routing} chosen={chosen} onChoose={setChosen} safety={safety} onGo={go}
                  protect={protect} setProtect={setProtect} answerMin={answerMin} onAnswerMin={() => setAnswerMin((m) => (m === 1 ? 2 : m === 2 ? 5 : 1))} stagingOnly={stagingOnly}
                  goLabel={G && GoogleNavigation && mode !== 'transit' ? tr('GO starts Google turn-by-turn with voice guidance (Navigation SDK).', 'GO తో Google వాయిస్ నావిగేషన్ మొదలవుతుంది.', 'GO से Google की आवाज़ वाली नेविगेशन शुरू होगी।') : undefined}
                  handoff={stops.length >= 2 ? handoff() : null} />
              ) : null}
            </MapSheet>
          </>
        ) : null}

        {ui === 'nav' && nav && gnav && GoogleNavigation ? (
          <>
            <GoogleNavigation from={stops[0]} dest={{ ...stops[stops.length - 1], label: stops[stops.length - 1].label }} via={stops.slice(1, -1)} mode={mode} avoid={avoid} routeToken={gnav.routeToken}
              simulate={nav.simulated} wrongTurn={gnav.wrongTurn} bottom={bottomInset} protect={!!navRef.current?.journey}
              onLocation={googleFix}
              onProgress={({ leftS }) => setWatchJourney({ dest: navRef.current?.destName ?? '', eta: arrivalClock(leftS), leftMin: Math.max(1, Math.round(leftS / 60)), status: navRef.current?.journey?.status === 'asking' ? 'asking' : 'on_route', protected: !!navRef.current?.journey })}
              onRoute={(line) => { sdkLine.current = line; const n = navRef.current; if (n?.plan && n.journey?.status === 'on_route' && line.length > 1) n.plan = { ...n.plan, route: line }; }}
              onArrive={() => finishNav(true)} onEnd={() => finishNav(false)}
              onError={(m) => { googleNavFailed.current = true; finishNav(false); Alert.alert(tr('Google navigation', 'Google నావిగేషన్', 'Google नेविगेशन'), `${m}\n\n${tr('Press GO again to use MOTHER:001 guidance.', 'MOTHER:001 మార్గదర్శనం కోసం మళ్లీ GO నొక్కండి.', 'MOTHER:001 मार्गदर्शन के लिए फिर GO दबाएँ।')}`); }} />
            {nav.simulated && navRef.current?.journey && !gnav.wrongTurn ? (
              <Pressable onPress={() => setGnav((g) => (g ? { ...g, wrongTurn: true } : g))} accessibilityRole="button"
                style={{ position: 'absolute', left: 12, bottom: bottomInset + 150, backgroundColor: 'rgba(20,20,26,0.8)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 }}>
                <T v="small" w="bold" color="#fff">{tr('Demo: take a wrong turn', 'డెమో: తప్పు మలుపు', 'डेमो: ग़लत मोड़')}</T>
              </Pressable>
            ) : null}
          </>
        ) : ui === 'nav' && nav ? (
          <>
            <NavBanner progress={nav.progress} rerouting={nav.rerouting} top={insets.top + 6} />
            {zoneAlert ? (
              <View style={{ position: 'absolute', top: insets.top + 120, left: 10, right: 10 }} accessibilityLiveRegion="assertive"
                onTouchEnd={() => Alert.alert(zoneAlert.title, zoneAlert.why.map((w) => `• ${w}`).join('\n') + '\n\n' + tr('From the MOTHER:001 safety check (time of day, moderated reports, nearby help). Not a guarantee.', 'MOTHER:001 భద్రత చెక్ నుండి. హామీ కాదు.', 'MOTHER:001 सुरक्षा जाँच से। गारंटी नहीं।'))}>
                <Material radius={18} style={{ padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Icon name="exclamationmark.triangle.fill" size={18} color={c.warning} />
                  <View style={{ flex: 1 }}><T w="bold">{zoneAlert.title}</T><T v="small" muted numberOfLines={2}>{zoneAlert.why[0]} · {tr('tap for why', 'ఎందుకో చూడండి', 'क्यों, देखें')}</T></View>
                </Material>
              </View>
            ) : null}
            <NavFooter progress={nav.progress} onEnd={() => finishNav(false)} protect={!!navRef.current?.journey} simulated={nav.simulated} attribution={nav.attribution} bottom={bottomInset + 8}
              onWrongTurn={nav.simulated && navRef.current?.journey ? () => { if (navRef.current) navRef.current.wrongTurn = true; } : null} />
          </>
        ) : null}
        {ask ? (
          <DeviationPrompt mode={mode} reason={ask.reason} secondsLeft={deviationLeft} onSafe={() => answer('safe')} onDetour={() => answer('detour')} onHelp={() => answer('help')}
            onContact={contacts[0] ? contactTrusted : null} contactName={contacts[0]?.name ?? null} />
        ) : null}
      </View>
      </GoogleShell>
    </>
  );
}
