// Maps provider abstraction for the apps (phone and web). Two kinds of provider sit behind one interface:
//   • the `maps` Edge Function (Mappls / TomTom / public OpenStreetMap, keys only on the server) — proxyMapsProvider
//   • Apple MapKit on the iPhone, answered on the device (apps/mobile/src/map/service.ts adapts it to these types)
// Every result says which provider answered, whether its times use live traffic ('live'), carry none ('none') or the
// provider doesn't say ('unstated'), and when it was fetched. Swapping or adding a provider (e.g. Google) is a change
// behind the same request / result types (server/supabase/functions/_shared/maps.ts).
export type { TravelMode, Avoid, ProviderId, TrafficKind, PlaceCategory, RouteRequest, Route, RouteStep, RouteResult, NearbyRequest, SearchRequest, Place, NearbyResult, FailReason, ProviderCaps, MapSurface, DetailsRequest, DetailsResult, AutocompleteRequest, AutocompleteResult, ReverseRequest, ReverseResult, PlacePhoto, PlaceReview } from '../../../server/supabase/functions/_shared/maps.ts';
export { GOOGLE_BETA_WARNING } from '../../../server/supabase/functions/_shared/maps.ts';
export { PROVIDER_CAPS, CATEGORIES as PLACE_CATEGORIES, inIndia } from '../../../server/supabase/functions/_shared/maps.ts';
import type { RouteRequest, RouteResult, NearbyRequest, NearbyResult, SearchRequest, FailReason, ProviderId, ProviderCaps, TrafficKind, DetailsRequest, DetailsResult, AutocompleteRequest, AutocompleteResult, ReverseRequest, ReverseResult } from '../../../server/supabase/functions/_shared/maps.ts';

export type CapsResult = { ok: true; providers: (ProviderCaps & { id: ProviderId; stagingOnly?: boolean })[] } | { ok: false; reason: FailReason };
export interface MapsProvider {
  readonly name: string;
  route(r: RouteRequest): Promise<RouteResult>;
  nearby(r: NearbyRequest): Promise<NearbyResult>;
  search(r: SearchRequest): Promise<NearbyResult>;
  caps(): Promise<CapsResult>;
  /** Google maps only (surface 'google'): place card with reviews and photos, autocomplete, reverse geocoding */
  details(r: DetailsRequest): Promise<DetailsResult>;
  autocomplete(r: AutocompleteRequest): Promise<AutocompleteResult>;
  reverse(r: ReverseRequest): Promise<ReverseResult>;
}

const REASONS: FailReason[] = ['not_configured', 'no_route', 'rate_limited', 'unavailable', 'bad_request', 'quota', 'unsupported_mode'];

/** Provider that calls the `maps` Edge Function. Network errors and odd answers become { ok:false, reason }. */
export function proxyMapsProvider(opts: { endpoint: string; headers: () => Record<string, string>; timeoutMs?: number; fetchImpl?: typeof fetch }): MapsProvider {
  const f = opts.fetchImpl ?? fetch;
  async function post<T extends { ok: boolean }>(body: unknown): Promise<T | { ok: false; reason: FailReason }> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 12_000);
    try {
      const res = await f(opts.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', ...opts.headers() }, body: JSON.stringify(body), signal: ctl.signal });
      const j = (await res.json().catch(() => null)) as (T & { reason?: string }) | null;
      if (j && j.ok === true) return j;
      const reason = (j?.reason && REASONS.includes(j.reason as FailReason) ? j.reason : res.status === 429 ? 'rate_limited' : 'unavailable') as FailReason;
      return { ok: false, reason };
    } catch { return { ok: false, reason: 'unavailable' }; } finally { clearTimeout(t); }
  }
  return {
    name: 'maps-server',
    route: (r) => post<RouteResult & { ok: true }>({ op: 'route', ...r }),
    nearby: (r) => post<NearbyResult & { ok: true }>({ op: 'nearby', ...r }),
    search: (r) => post<NearbyResult & { ok: true }>({ op: 'search', ...r }),
    caps: () => post<CapsResult & { ok: true }>({ op: 'caps' }),
    details: (r) => post<DetailsResult & { ok: true }>({ op: 'details', ...r }),
    autocomplete: (r) => post<AutocompleteResult & { ok: true }>({ op: 'autocomplete', ...r }),
    reverse: (r) => post<ReverseResult & { ok: true }>({ op: 'reverse', ...r }),
  };
}

type L3 = [string, string, string];
const pick = (t: L3, lang: 'en' | 'te' | 'hi') => t[lang === 'te' ? 1 : lang === 'hi' ? 2 : 0];

/** Plain-language line for a failure, in her language. */
export function mapsFailureText(reason: FailReason, lang: 'en' | 'te' | 'hi'): string {
  const t: Record<FailReason, L3> = {
    not_configured: ['Road routes and places are not switched on in this build (no maps provider is set up). Showing a straight-line estimate.', 'ఈ బిల్డ్‌లో రోడ్ మార్గాలు, ప్రదేశాలు ఆన్ కాలేదు (మ్యాప్స్ ప్రొవైడర్ లేదు). నేరుగా అంచనా చూపిస్తున్నాం.', 'इस बिल्ड में सड़क रास्ते और जगहें चालू नहीं हैं (कोई मैप प्रदाता नहीं)। सीधी दूरी का अनुमान दिखा रहे हैं।'],
    no_route: ['No road route was found between these places.', 'ఈ ప్రదేశాల మధ్య రోడ్ మార్గం దొరకలేదు.', 'इन जगहों के बीच सड़क रास्ता नहीं मिला।'],
    rate_limited: ['Too many requests just now. Try again in a minute.', 'ఇప్పుడు ఎక్కువ అభ్యర్థనలు. ఒక నిమిషంలో మళ్లీ ప్రయత్నించండి.', 'अभी बहुत अनुरोध हैं। एक मिनट में फिर कोशिश करें।'],
    quota: ['The maps service limit is reached for now. Showing a straight-line estimate.', 'మ్యాప్స్ సేవ పరిమితి ఇప్పటికి అయిపోయింది. నేరుగా అంచనా చూపిస్తున్నాం.', 'मैप सेवा की सीमा अभी पूरी हो गई। सीधी दूरी का अनुमान दिखा रहे हैं।'],
    bad_request: ['That route could not be requested.', 'ఆ మార్గం అడగలేకపోయాం.', 'वह रास्ता माँगा नहीं जा सका।'],
    unavailable: ['The maps service is not reachable (offline?). Showing a straight-line estimate.', 'మ్యాప్స్ సేవ అందుబాటులో లేదు (ఆఫ్‌లైన్?). నేరుగా అంచనా చూపిస్తున్నాం.', 'मैप सेवा नहीं मिल रही (ऑफ़लाइन?)। सीधी दूरी का अनुमान दिखा रहे हैं।'],
    unsupported_mode: ['Directions for this way of travelling are not available here.', 'ఈ ప్రయాణ విధానానికి ఇక్కడ దారి అందుబాటులో లేదు.', 'इस तरह के सफ़र के लिए यहाँ रास्ता उपलब्ध नहीं।'],
  };
  return pick(t[reason], lang);
}

/** What a route's time is based on, in one honest line. */
export function trafficLabel(provider: ProviderId, traffic: TrafficKind, lang: 'en' | 'te' | 'hi'): string {
  if (traffic === 'live') return pick(['Includes live traffic', 'లైవ్ ట్రాఫిక్‌తో', 'लाइव ट्रैफ़िक सहित'], lang);
  if (traffic === 'unstated') return pick([`${provider === 'apple' ? 'Apple Maps' : 'Provider'} estimate · live traffic not stated`, `${provider === 'apple' ? 'Apple Maps' : 'ప్రొవైడర్'} అంచనా · లైవ్ ట్రాఫిక్ చెప్పలేదు`, `${provider === 'apple' ? 'Apple Maps' : 'प्रदाता'} अनुमान · लाइव ट्रैफ़िक नहीं बताया`], lang);
  return pick(['No traffic data · typical speeds', 'ట్రాఫిక్ డేటా లేదు · సాధారణ వేగం', 'ट्रैफ़िक डेटा नहीं · सामान्य गति'], lang);
}
