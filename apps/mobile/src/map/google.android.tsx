// Android: Google Maps rendering and Google turn-by-turn through Google's Navigation SDK
// (@googlemaps/react-native-navigation-sdk 0.19.1, Navigation SDK for Android 8.1.0). The Navigation SDK includes the
// Maps SDK and must not be combined with it, so both the map (MapView) and navigation (NavigationView) come from it.
// Used only when a real Android key was built in (app.config.ts → extra.googleMapsAndroid); otherwise the MapLibre map
// and MOTHER:001's own in-app guidance are used.
// Voice guidance, rerouting and arrival come from the Navigation SDK itself (Google's terms forbid turning Google
// route text into our own synthesized speech). MOTHER:001's safety logic (route-deviation check, zone alerts, SOS
// coordinator) runs on the SDK's location updates exactly as on iPhone.
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { View, Pressable, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import {
  MapView, NavigationView, NavigationProvider, useNavigation, TravelMode as GTravel, RouteStatus, NavigationSessionStatus, AudioGuidance, TaskRemovedBehavior,
  type MapViewController, type LatLng as GLatLng,
} from '@googlemaps/react-native-navigation-sdk';
import { T, Icon } from '../ui';
import { useT } from '../theme';
import type { MapCanvasProps, MapCanvasHandle } from './types';
import type { GoogleNavProps } from './google';

export type { GoogleNavProps } from './google';
export const googleMapsReady = Constants.expoConfig?.extra?.googleMapsAndroid === true;

export function GoogleShell({ children }: { children: React.ReactNode }) {
  if (!googleMapsReady) return <>{children}</>;
  return (
    <NavigationProvider taskRemovedBehavior={TaskRemovedBehavior.QUIT_SERVICE}
      termsAndConditionsDialogOptions={{ title: 'Navigation terms', companyName: 'MOTHER:001', showOnlyDisclaimer: false }}>
      {children}
    </NavigationProvider>
  );
}

const g = (p: { lat: number; lng: number }): GLatLng => ({ lat: p.lat, lng: p.lng });

/** Google map with the same props as the Apple / MapLibre canvases. Overlays are re-drawn through the controller. */
export const GoogleMapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function GoogleMapCanvas(p, ref) {
  const [ctl, setCtl] = useState<MapViewController | null>(null);
  const ids = useRef(new Map<string, string>()); // Google marker id → our pin / bubble id
  const { width: W, height: H } = useWindowDimensions();
  useImperativeHandle(ref, () => ({}), []);
  // overlays: pins, route lines, time labels, zones, a labelled demo position
  useEffect(() => {
    if (!ctl) return;
    let live = true;
    (async () => {
      ctl.clearMapView();
      ids.current.clear();
      for (const c of p.circles) await ctl.addCircle({ center: g(c), radius: c.radiusM, fillColor: c.fill, strokeColor: c.stroke, strokeWidth: 2 });
      for (const l of p.lines) await ctl.addPolyline({ points: l.points.map(g), color: l.color, width: l.width * 2.6 });
      for (const x of p.pins) { const m = await ctl.addMarker({ position: g(x), title: x.title }); if (live) ids.current.set(m.id, x.id); }
      for (const b of p.bubbles) { const m = await ctl.addMarker({ position: g(b), title: b.text, alpha: b.selected ? 1 : 0.75, flat: false }); if (live) ids.current.set(m.id, b.id); }
      if (p.me?.demo) await ctl.addMarker({ position: g(p.me), title: 'You · demo location', alpha: 0.9 });
    })().catch(() => {});
    return () => { live = false; };
  }, [ctl, p.pins, p.lines, p.bubbles, p.circles, p.me?.lat, p.me?.lng, p.me?.demo]);
  // camera: frame the content inside the part of the map left visible above the sheet (Google: 256 dp tiles)
  useEffect(() => {
    if (!ctl || !p.camera) return;
    const pad = p.camera.padding;
    if (pad) ctl.setPadding({ top: pad.top, bottom: pad.bottom, left: pad.left, right: pad.right });
    let zoom = p.camera.zoom;
    if (p.camera.bounds && pad) {
      const [w, s, e, n] = p.camera.bounds, cosL = Math.cos((((s + n) / 2) * Math.PI) / 180);
      const visW = Math.max(120, W - pad.left - pad.right), visH = Math.max(120, H - pad.top - pad.bottom);
      zoom = Math.min(17, Math.log2(Math.min((visW * 360) / (256 * Math.max(e - w, 1e-4) * 1.15), (visH * 360 * cosL) / (256 * Math.max(n - s, 1e-4) * 1.15))));
      ctl.moveCamera({ target: { lat: (s + n) / 2, lng: (w + e) / 2 }, zoom, tilt: p.threeD ? 40 : 0 });
    } else ctl.moveCamera({ target: { lat: p.camera.lat, lng: p.camera.lng }, zoom, tilt: p.threeD ? 45 : 0 });
  }, [ctl, p.camera?.key]);
  return (
    <MapView style={{ flex: 1 }} onMapViewControllerCreated={setCtl}
      trafficEnabled={p.traffic} buildingsEnabled={p.threeD} myLocationEnabled={!!p.me && !p.me.demo} myLocationButtonEnabled={false} compassEnabled mapToolbarEnabled={false}
      onMapClick={() => p.onMapPress?.()}
      onMarkerClick={(m: { id: string }) => { const id = ids.current.get(m.id); if (!id) return; if (id.startsWith('bubble:')) p.onBubblePress?.(id); else p.onPinPress?.(id); }} />
  );
});

const G_MODE = { drive: GTravel.DRIVING, two_wheeler: GTravel.TWO_WHEELER, walk: GTravel.WALKING, cycle: GTravel.CYCLING } as const;
const STATUS_TEXT: Partial<Record<string, string>> = {
  [NavigationSessionStatus.NOT_AUTHORIZED]: 'Google navigation is not authorised for this app (the Android key needs the Navigation SDK enabled).',
  [NavigationSessionStatus.TERMS_NOT_ACCEPTED]: 'Google navigation needs its terms accepted first.',
  [NavigationSessionStatus.LOCATION_PERMISSION_MISSING]: 'Allow location for MOTHER:001 to navigate.',
  [NavigationSessionStatus.NETWORK_ERROR]: 'No network: Google navigation could not start.',
};

/** Full-screen Google turn-by-turn (header, voice, lanes, rerouting from the Navigation SDK) with MOTHER:001's
 *  End button and safety labels on top. */
export function GoogleNavigation(p: GoogleNavProps) {
  const { tr } = useT();
  const { navigationController: nav, setOnLocationChanged, setOnArrival, setOnRemainingTimeOrDistanceChanged, setOnRouteChanged, removeAllListeners } = useNavigation();
  const started = useRef(false);
  const lastLoc = useRef<GLatLng | null>(null);
  const [state, setState] = useState<'starting' | 'guiding' | 'error'>('starting');
  useEffect(() => {
    let cancelled = false;
    const fail = (m: string) => { if (!cancelled) { setState('error'); p.onError(m); } };
    const refreshRoute = () => nav.getRouteSegments().then((segs) => p.onRoute(segs.flatMap((s) => s.segmentLatLngList.map((q) => ({ lat: q.lat, lng: q.lng }))))).catch(() => {});
    setOnLocationChanged((loc) => { lastLoc.current = loc; p.onLocation({ lat: loc.lat, lng: loc.lng, acc: loc.accuracy }); });
    setOnRemainingTimeOrDistanceChanged(() => { nav.getCurrentTimeAndDistance().then((t) => p.onProgress({ leftS: t.seconds, leftM: t.meters })).catch(() => {}); });
    setOnRouteChanged(() => refreshRoute());
    setOnArrival((ev) => { if (ev.isFinalDestination !== false) { nav.stopGuidance().catch(() => {}); p.onArrive(); } else nav.continueToNextDestination().then(() => nav.startGuidance()).catch(() => {}); });
    (async () => {
      if (!(await nav.areTermsAccepted()) && !(await nav.showTermsAndConditionsDialog())) return fail(tr('Google navigation needs its terms accepted. Using MOTHER:001 guidance instead.', 'Google నావిగేషన్ నిబంధనలు అంగీకరించాలి.', 'Google नेविगेशन की शर्तें माननी होंगी।'));
      const status = await nav.init();
      if (status !== NavigationSessionStatus.OK) return fail(STATUS_TEXT[status] ?? `Google navigation could not start (${status}).`);
      if (p.simulate) nav.simulator.simulateLocation(g(p.from)); // demo: start where her demo position is
      for (let i = 0; i < 20 && !lastLoc.current && !cancelled; i++) await new Promise((r) => setTimeout(r, 250)); // routes need a first location fix
      if (!lastLoc.current) return fail(tr('No location yet: Google navigation could not start.', 'లొకేషన్ లేదు: Google నావిగేషన్ మొదలవలేదు.', 'लोकेशन नहीं मिली: Google नेविगेशन शुरू नहीं हुआ।'));
      const mode = G_MODE[p.mode as keyof typeof G_MODE];
      if (mode === undefined) return fail(tr('Google turn-by-turn is not available for this way of travelling.', 'ఈ విధానానికి Google నావిగేషన్ లేదు.', 'इस तरीके के लिए Google नेविगेशन नहीं।'));
      const status2 = p.routeToken && (p.mode === 'drive' || p.mode === 'two_wheeler') && !p.via.length
        ? await nav.setDestinationsWithToken({ routeToken: p.routeToken, travelMode: mode })
        : await nav.setDestinations([...p.via.map((v) => ({ position: g(v) })), { position: g(p.dest), title: p.dest.label }], { routingOptions: { travelMode: mode, avoidTolls: p.avoid.includes('tolls'), avoidHighways: p.avoid.includes('highways'), avoidFerries: p.avoid.includes('ferries') } });
      if (cancelled) return;
      if (status2 !== RouteStatus.OK) return fail(`Google could not plan this route (${status2}).`);
      await nav.setAudioGuidanceType(AudioGuidance.VOICE_ALERTS_AND_GUIDANCE);
      await nav.startGuidance();
      started.current = true;
      if (p.simulate) nav.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 4 });
      refreshRoute();
      setState('guiding');
    })().catch((e) => fail(String(e?.message ?? e)));
    return () => {
      cancelled = true;
      removeAllListeners();
      if (started.current) { nav.simulator.stopLocationSimulation(); nav.stopGuidance().catch(() => {}); nav.clearDestinations().catch(() => {}); }
    };
  }, []);
  // demo "wrong turn": hold the simulated position 400 m to the side of the road (the SDK then re-routes by itself;
  // MOTHER:001's check asks "are you safe?" after the usual time)
  const wasOff = useRef(false);
  useEffect(() => {
    if (!p.simulate || !started.current) return;
    if (!p.wrongTurn) { // her confirmed detour: Google has re-planned from where she is; the demo drive continues on it
      if (wasOff.current) { wasOff.current = false; nav.simulator.simulateLocationsAlongExistingRoute({ speedMultiplier: 4 }); }
      return;
    }
    if (!lastLoc.current) return;
    wasOff.current = true;
    nav.simulator.stopLocationSimulation();
    const at = lastLoc.current, off = { lat: at.lat + 0.0036, lng: at.lng };
    const iv = setInterval(() => nav.simulator.simulateLocation(off), 1000);
    return () => clearInterval(iv);
  }, [p.wrongTurn]);
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: p.bottom }}>
      <NavigationView style={{ flex: 1 }} headerEnabled footerEnabled tripProgressBarEnabled recenterButtonEnabled speedometerEnabled={p.mode === 'drive' || p.mode === 'two_wheeler'} />
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 92, flexDirection: 'row', alignItems: 'center', gap: 8 }} pointerEvents="box-none">
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} pointerEvents="none">
          {p.protect ? <Tag icon="shield.lefthalf.filled" text={tr('Protected journey on', 'రక్షిత ప్రయాణం ఆన్', 'सुरक्षित यात्रा चालू')} /> : null}
          {p.simulate ? <Tag icon="exclamationmark.triangle" text={tr('Demo: simulated movement', 'డెమో: కల్పిత కదలిక', 'डेमो: नकली हलचल')} /> : null}
          {state === 'starting' ? <Tag icon="info.circle" text={tr('Starting Google navigation…', 'Google నావిగేషన్ మొదలవుతోంది…', 'Google नेविगेशन शुरू हो रहा है…')} /> : null}
        </View>
        <Pressable onPress={p.onEnd} accessibilityRole="button" style={{ height: 48, paddingHorizontal: 20, borderRadius: 24, backgroundColor: '#c2185b', alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
          <T w="bold" color="#fff">{tr('End', 'ముగించు', 'ख़त्म')}</T>
        </Pressable>
      </View>
    </View>
  );
}
function Tag({ icon, text }: { icon: 'shield.lefthalf.filled' | 'exclamationmark.triangle' | 'info.circle'; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(20,20,26,0.78)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 }}>
      <Icon name={icon} size={12} color="#fff" /><T v="caption" w="bold" color="#fff">{text}</T>
    </View>
  );
}
