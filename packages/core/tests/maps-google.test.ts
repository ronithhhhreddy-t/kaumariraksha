// Google Maps Platform layer: Google content only for Google maps (surface 'google'), Routes API v2 request rules
// (traffic-aware / avoid / tolls only for motor modes, no alternatives with stops), honest parsing (traffic delay from
// duration − staticDuration, toll prices from Google, the required beta warning), Places (New) parsing with ratings,
// reviews and author attributions kept, autocomplete and reverse geocoding. Fixtures follow Google's documented
// response shapes; they are test inputs, not data shown in the app.
import { describe, it, expect } from 'vitest';
import {
  routeCandidates, placesCandidates, validRouteRequest, validDetailsRequest, validAutocompleteRequest, plausibleKey,
  googleRouteBody, parseGoogleRoute, googleNearbyBody, parseGooglePlaces, googlePlace, googlePhotoRefs, parseGoogleAutocomplete, parseGoogleReverse, GOOGLE_BETA_WARNING, GOOGLE_ROUTE_FIELDS,
} from '../../../server/supabase/functions/_shared/maps.ts';

const VIZAG = { lat: 17.7231, lng: 83.3012 }, BEACH = { lat: 17.7114, lng: 83.3178 };
const ALL = ['google', 'mappls', 'tomtom', 'osm'] as const;

describe('Google only on Google maps', () => {
  it('routes and places from Google go only to surface "google"; Apple and MapLibre maps get the rest of the chain', () => {
    expect(routeCandidates({ from: VIZAG, to: BEACH, mode: 'drive', surface: 'google' }, [...ALL])[0]).toBe('google');
    expect(routeCandidates({ from: VIZAG, to: BEACH, mode: 'drive', surface: 'apple' }, [...ALL])).not.toContain('google');
    expect(routeCandidates({ from: VIZAG, to: BEACH, mode: 'drive' }, [...ALL])).not.toContain('google'); // no surface = not a Google map
    expect(placesCandidates(VIZAG, [...ALL], 'search', 'maplibre')).not.toContain('google');
    expect(placesCandidates(VIZAG, [...ALL], 'places', 'google')[0]).toBe('google');
    expect(routeCandidates({ from: VIZAG, to: BEACH, mode: 'transit', surface: 'google' }, [...ALL])).toEqual(['google']);
  });
  it('validates surfaces, place ids and autocomplete sessions; Google keys pass the key check', () => {
    expect(validRouteRequest({ from: VIZAG, to: BEACH, mode: 'drive', surface: 'google' })).toBe(true);
    expect(validRouteRequest({ from: VIZAG, to: BEACH, mode: 'drive', surface: 'bing' })).toBe(false);
    expect(validDetailsRequest({ id: 'ChIJN1t_tDeuEmsRUsoyG83frY4', surface: 'google' })).toBe(true);
    expect(validDetailsRequest({ id: '../../etc/passwd', surface: 'google' })).toBe(false);
    expect(validAutocompleteRequest({ at: VIZAG, input: 'caf', sessionToken: '6f1d2c3b-aaaa-4bbb-8ccc-1234567890ab', surface: 'google' })).toBe(true);
    expect(validAutocompleteRequest({ at: VIZAG, input: 'ca', sessionToken: '6f1d2c3b-aaaa-4bbb-8ccc-1234567890ab' })).toBe(false);
    expect(plausibleKey('AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q')).toBe(true);
  });
});

describe('Routes API v2', () => {
  it('asks for live traffic, avoid options and tolls only for motor modes; no alternatives with stops', () => {
    const d = googleRouteBody({ from: VIZAG, to: BEACH, mode: 'drive', alternatives: true, avoid: ['tolls'] });
    expect(d).toMatchObject({ travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', computeAlternativeRoutes: true, routeModifiers: { avoidTolls: true, avoidHighways: false, avoidFerries: false }, extraComputations: ['TOLLS'] });
    const w = googleRouteBody({ from: VIZAG, to: BEACH, mode: 'walk', alternatives: true, avoid: ['tolls'] });
    expect(w).not.toHaveProperty('routingPreference'); expect(w).not.toHaveProperty('routeModifiers'); expect(w).not.toHaveProperty('extraComputations');
    expect(googleRouteBody({ from: VIZAG, to: BEACH, via: [BEACH], mode: 'drive', alternatives: true })).not.toHaveProperty('computeAlternativeRoutes');
    expect(googleRouteBody({ from: VIZAG, to: BEACH, mode: 'two_wheeler' })).toMatchObject({ travelMode: 'TWO_WHEELER', routingPreference: 'TRAFFIC_AWARE' });
    expect(googleRouteBody({ from: VIZAG, to: BEACH, mode: 'drive', arriveBy: Date.now() + 3600_000 })).not.toHaveProperty('arrivalTime'); // arrival time is transit-only
    expect(googleRouteBody({ from: VIZAG, to: BEACH, mode: 'transit', arriveBy: Date.now() + 3600_000 })).toHaveProperty('arrivalTime');
    expect(GOOGLE_ROUTE_FIELDS).toContain('routes.routeToken');
  });
  it('parses routes: delay = duration − staticDuration, Google toll price, token kept, steps with positions', () => {
    const body = { routes: [{ duration: '780s', staticDuration: '660s', distanceMeters: 3925, polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' }, description: 'Beach Rd', routeToken: 'tok123',
      travelAdvisory: { tollInfo: { estimatedPrice: [{ currencyCode: 'INR', units: '45' }] } },
      legs: [{ steps: [{ distanceMeters: 300, staticDuration: '60s', startLocation: { latLng: { latitude: 17.72, longitude: 83.30 } }, navigationInstruction: { maneuver: 'TURN_LEFT', instructions: 'Turn left onto Beach Rd' } }] }] }] };
    const r = parseGoogleRoute(body, { from: VIZAG, to: BEACH, mode: 'drive' }, 1);
    expect(r).toMatchObject({ ok: true, provider: 'google', traffic: 'live', attribution: 'Google Maps' });
    if (r.ok) {
      expect(r.routes[0]).toMatchObject({ distanceM: 3925, durationS: 780, trafficDelayS: 120, hasTolls: true, tollText: '₹45', routeToken: 'tok123', summary: 'Beach Rd' });
      expect(r.routes[0].steps[0]).toMatchObject({ instruction: 'Turn left onto Beach Rd', maneuver: 'turn left', lat: 17.72, lng: 83.30 });
      expect(r.routes[0].geometry.length).toBe(2);
    }
  });
  it('walking, cycling and two-wheeler carry Google\'s required beta warning; walking never claims traffic', () => {
    const body = { routes: [{ duration: '1500s', distanceMeters: 1800, polyline: { encodedPolyline: '_p~iF~ps|U' } }] };
    const w = parseGoogleRoute(body, { from: VIZAG, to: BEACH, mode: 'walk' });
    expect(w).toMatchObject({ ok: true, traffic: 'none' });
    if (w.ok) { expect(w.routes[0].advisories).toContain(GOOGLE_BETA_WARNING); expect(w.routes[0].trafficDelayS).toBeNull(); }
    expect(parseGoogleRoute({}, { from: VIZAG, to: BEACH, mode: 'drive' })).toEqual({ ok: false, reason: 'no_route' });
  });
});

describe('Places API (New)', () => {
  const raw = { id: 'ChIJabc1234567', displayName: { text: 'Women Police Station' }, formattedAddress: 'Dwaraka Nagar, Visakhapatnam', location: { latitude: 17.73, longitude: 83.305 },
    primaryTypeDisplayName: { text: 'Police station' }, googleMapsUri: 'https://maps.google.com/?cid=1', rating: 4.1, userRatingCount: 212, currentOpeningHours: { openNow: true },
    regularOpeningHours: { weekdayDescriptions: ['Monday: Open 24 hours'] }, nationalPhoneNumber: '0891 255 0000',
    reviews: [{ rating: 5, text: { text: 'Helpful staff' }, relativePublishTimeDescription: 'a month ago', authorAttribution: { displayName: 'R. K.', uri: 'https://maps.google.com/contrib/1' } }, { rating: 1, text: { text: 'no author' } }],
    photos: [{ name: 'places/ChIJabc1234567/photos/AAA', authorAttributions: [{ displayName: 'S. P.', uri: 'https://maps.google.com/contrib/2' }] }] };
  it('keeps ratings, open now, hours, reviews with their authors (drops anonymous ones) and the Google Maps link', () => {
    const p = googlePlace(raw, VIZAG);
    expect(p).toMatchObject({ name: 'Women Police Station', rating: 4.1, ratingCount: 212, openNow: true, hours: ['Monday: Open 24 hours'], googleMapsUri: 'https://maps.google.com/?cid=1', phone: '0891 255 0000', source: 'google' });
    expect(p.reviews).toEqual([{ author: 'R. K.', authorUri: 'https://maps.google.com/contrib/1', rating: 5, text: 'Helpful staff', when: 'a month ago' }]);
    expect(p.distanceM).toBeGreaterThan(500);
    expect(googlePhotoRefs(raw)).toEqual([{ name: 'places/ChIJabc1234567/photos/AAA', author: 'S. P.', authorUri: 'https://maps.google.com/contrib/2' }]);
  });
  it('builds a nearby search for a category, ranked by distance inside her radius', () => {
    expect(googleNearbyBody({ at: VIZAG, category: 'cinema', radiusM: 3000 })).toMatchObject({ includedTypes: ['movie_theater'], rankPreference: 'DISTANCE', locationRestriction: { circle: { radius: 3000 } } });
    const r = parseGooglePlaces({ places: [raw, { id: 'x', displayName: { text: '' } }] }, VIZAG, 1);
    expect(r).toMatchObject({ ok: true, provider: 'google', attribution: 'Google Maps' });
    if (r.ok) expect(r.places).toHaveLength(1);
  });
  it('parses autocomplete suggestions and reverse geocoding honestly', () => {
    expect(parseGoogleAutocomplete({ suggestions: [{ placePrediction: { placeId: 'ChIJ1', text: { text: 'Kailasagiri, Visakhapatnam' }, structuredFormat: { mainText: { text: 'Kailasagiri' }, secondaryText: { text: 'Visakhapatnam' } } } }, { queryPrediction: {} }] }, 1))
      .toEqual({ ok: true, provider: 'google', suggestions: [{ id: 'ChIJ1', main: 'Kailasagiri', secondary: 'Visakhapatnam' }], fetchedAt: 1 });
    expect(parseGoogleReverse({ status: 'OK', results: [{ formatted_address: 'Dwaraka Nagar, Visakhapatnam' }] }, 1)).toEqual({ ok: true, provider: 'google', address: 'Dwaraka Nagar, Visakhapatnam', fetchedAt: 1 });
    expect(parseGoogleReverse({ status: 'REQUEST_DENIED' })).toEqual({ ok: false, reason: 'quota' });
  });
});
