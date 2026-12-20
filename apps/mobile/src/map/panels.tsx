// Sheet contents for the Safe Map: browse (search, categories, places, recents, help nearby), the place card, the
// directions sheet, turn-by-turn navigation and the route-deviation check. Every number shown comes from a provider
// answer or from the app's own verified list; sources are named on screen; nothing is invented.
import React from 'react';
import { View, Pressable, ScrollView, TextInput, Text, ActivityIndicator, Platform, Linking } from 'react-native';
import { Image } from 'expo-image';
import { fonts } from '@mother/ui-tokens';
import { compareRoutes, formatDistance, formatDuration, arrivalClock, trafficLabel, mapsFailureText, type PlacePhoto, type PlaceReview, type Route, type RouteResult, type ProviderId, type TravelMode, type Avoid, type PlaceCategory, type NavProgress, type RouteSafety, type FailReason } from '@mother/core';
import { T, Icon, type SFSymbol } from '../ui';
import { useT, useTheme } from '../theme';
import { ActionButton, CircleButton, MenuPill, ModeBar, PlaceRow, RoundAction, SectionTitle, StatsRow, tap, Material } from './ui';

export type CatKey = 'help' | PlaceCategory;
export interface Sel { id: string; name: string; address: string; lat: number; lng: number; phone?: string | null; url?: string | null; category?: string | null; openingHours?: string | null; source: ProviderId | 'verified'; verified?: boolean; staffed24x7?: boolean; distanceM?: number | null;
  /** Google only (never invented): venue rating and count, open now, weekly hours, Google Maps link, photos and reviews with authors */
  rating?: number | null; ratingCount?: number | null; openNow?: boolean | null; hours?: string[] | null; googleMapsUri?: string | null; photos?: PlacePhoto[]; reviews?: PlaceReview[] }
export const CATS: { k: CatKey; icon: SFSymbol; tint: string; en: string; te: string; hi: string }[] = [
  { k: 'help', icon: 'cross.case.fill', tint: '#c2185b', en: '24×7 help', te: '24×7 సహాయం', hi: '24×7 मदद' },
  { k: 'police', icon: 'shield.fill', tint: '#2f7bff', en: 'Police', te: 'పోలీస్', hi: 'पुलिस' },
  { k: 'hospital', icon: 'stethoscope', tint: '#12a06a', en: 'Hospitals', te: 'ఆసుపత్రులు', hi: 'अस्पताल' },
  { k: 'pharmacy', icon: 'pills.fill', tint: '#0fa3a3', en: 'Pharmacies', te: 'ఫార్మసీలు', hi: 'फ़ार्मेसी' },
  { k: 'cafe', icon: 'cup.and.saucer.fill', tint: '#b86b2b', en: 'Cafés', te: 'కేఫ్‌లు', hi: 'कैफ़े' },
  { k: 'restaurant', icon: 'fork.knife', tint: '#f08c00', en: 'Restaurants', te: 'రెస్టారెంట్లు', hi: 'रेस्टोरेंट' },
  { k: 'cinema', icon: 'film', tint: '#8e44ad', en: 'Cinemas', te: 'సినిమా', hi: 'सिनेमा' },
  { k: 'transit', icon: 'bus.fill', tint: '#1d6fd8', en: 'Transit', te: 'రవాణా', hi: 'परिवहन' },
  { k: 'park', icon: 'leaf.fill', tint: '#2e9e44', en: 'Parks', te: 'పార్కులు', hi: 'पार्क' },
];
export const catOf = (k: CatKey) => CATS.find((c) => c.k === k)!;
export const SOURCE_NAME: Record<Sel['source'], string> = { apple: 'Apple Maps', google: 'Google Maps', mappls: 'Mappls', tomtom: 'TomTom', osm: 'OpenStreetMap', verified: 'MOTHER:001 list' };
export const MODE_UI: Record<TravelMode, { icon: SFSymbol; en: string; te: string; hi: string }> = {
  drive: { icon: 'car.fill', en: 'Drive / cab / auto', te: 'కారు / క్యాబ్ / ఆటో', hi: 'कार / कैब / ऑटो' },
  walk: { icon: 'figure.walk', en: 'Walk', te: 'నడక', hi: 'पैदल' },
  cycle: { icon: 'bicycle', en: 'Cycle', te: 'సైకిల్', hi: 'साइकिल' },
  two_wheeler: { icon: 'scooter', en: 'Two-wheeler', te: 'బైక్', hi: 'दोपहिया' },
  transit: { icon: 'tram.fill', en: 'Public transport', te: 'ప్రజా రవాణా', hi: 'सार्वजनिक परिवहन' },
};

/* ───────── browse ───────── */
export function BrowsePanel(p: {
  query: string; setQuery: (s: string) => void; onSubmit: () => void; focused: boolean; onFocus: () => void;
  cat: CatKey | null; onCat: (k: CatKey) => void;
  results: Sel[] | null; resultsNote: string | null; busy: boolean; onPick: (s: Sel) => void;
  home: Sel | null; work: Sel | null; recents: Sel[]; onRemoveRecent: (id: string) => void; help: Sel[];
  attribution: string | null;
  suggestions?: { id: string; main: string; secondary: string }[]; onSuggestion?: (id: string) => void;
}) {
  const { tr, L } = useT();
  const { c } = useTheme();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }} style={{ marginHorizontal: -14 }} contentInset={{ left: 14, right: 14 }} contentOffset={{ x: -14, y: 0 }}>
        {Platform.OS === 'android' ? <View style={{ width: 6 }} /> : null}
        {CATS.map((x) => {
          const on = p.cat === x.k;
          return (
            <Pressable key={x.k} onPress={() => { tap(); p.onCat(x.k); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={L({ en: x.en, te: x.te, hi: x.hi })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: on ? x.tint : c.surface2 }}>
              <Icon name={x.icon} size={14} color={on ? '#fff' : x.tint} />
              <T v="small" w="semi" color={on ? '#fff' : c.ink}>{L({ en: x.en, te: x.te, hi: x.hi })}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      {p.busy ? <View style={{ paddingVertical: 18 }}><ActivityIndicator /></View> : null}
      {p.suggestions?.length && !p.results ? (
        <View>
          {p.suggestions.map((x) => <PlaceRow key={x.id} icon="magnifyingglass" tint="#5f6368" title={x.main} sub={x.secondary} onPress={() => p.onSuggestion?.(x.id)} />)}
          <T v="caption" muted style={{ marginTop: 8 }}>{tr('Suggestions: Google Maps', 'సూచనలు: Google Maps', 'सुझाव: Google Maps')}</T>
        </View>
      ) : p.results ? (
        <View>
          <SectionTitle>{p.cat ? L(catOf(p.cat)) : tr('Results', 'ఫలితాలు', 'परिणाम')}</SectionTitle>
          {p.results.length ? p.results.map((r) => (
            <PlaceRow key={r.id} icon={p.cat ? catOf(p.cat).icon : 'mappin'} tint={p.cat ? catOf(p.cat).tint : '#ff7a1a'} title={r.name}
              sub={[r.address, r.source === 'verified' ? (r.verified ? tr('Verified', 'ధృవీకరించారు', 'सत्यापित') : tr('Not yet verified', 'ఇంకా ధృవీకరించలేదు', 'अभी असत्यापित')) : null].filter(Boolean).join(' · ')}
              right={r.distanceM != null ? formatDistance(r.distanceM) : undefined} onPress={() => p.onPick(r)} />
          )) : !p.busy ? <T muted style={{ paddingVertical: 10 }}>{tr('Nothing found here.', 'ఇక్కడ ఏమీ దొరకలేదు.', 'यहाँ कुछ नहीं मिला।')}</T> : null}
          {p.resultsNote ? <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><Icon name="info.circle" size={14} color={c.muted} /><T v="small" muted style={{ flex: 1 }}>{p.resultsNote}</T></View> : null}
          {p.attribution ? <T v="caption" muted style={{ marginTop: 8 }}>{tr('Source', 'మూలం', 'स्रोत')}: {p.attribution}</T> : null}
        </View>
      ) : (
        <View>
          <SectionTitle>{tr('Places', 'ప్రదేశాలు', 'जगहें')}</SectionTitle>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <RoundAction icon="house.fill" label={tr('Home', 'ఇల్లు', 'घर')} sub={p.home ? undefined : tr('Not set', 'లేదు', 'नहीं')} disabled={!p.home} onPress={() => p.home && p.onPick(p.home)} />
            <RoundAction icon="briefcase.fill" tint="#8e5b2c" label={tr('Work', 'ఆఫీస్', 'काम')} sub={p.work ? undefined : tr('Not set', 'లేదు', 'नहीं')} disabled={!p.work} onPress={() => p.work && p.onPick(p.work)} />
            <RoundAction icon="cross.case.fill" tint="#e5254f" label={tr('24×7 help', '24×7 సహాయం', '24×7 मदद')} sub={p.help[0]?.distanceM != null ? formatDistance(p.help[0].distanceM!) : undefined} disabled={!p.help.length} onPress={() => p.help[0] && p.onPick(p.help[0])} />
          </View>
          {p.recents.length ? (
            <>
              <SectionTitle>{tr('Recents', 'ఇటీవలివి', 'हाल के')}</SectionTitle>
              <View style={{ backgroundColor: c.surface2, borderRadius: 16, paddingHorizontal: 12 }}>
                {p.recents.map((r) => <PlaceRow key={r.id} icon="mappin" tint="#ff7a1a" title={r.name} sub={r.address} onPress={() => p.onPick(r)} onMore={() => p.onRemoveRecent(r.id)} />)}
              </View>
            </>
          ) : null}
          <SectionTitle>{tr('Help nearby', 'దగ్గరి సహాయం', 'पास की मदद')}</SectionTitle>
          <View style={{ backgroundColor: c.surface2, borderRadius: 16, paddingHorizontal: 12 }}>
            {p.help.slice(0, 4).map((h) => <PlaceRow key={h.id} icon="cross.case.fill" tint="#e5254f" title={h.name} sub={`${h.staffed24x7 ? '24×7 · ' : ''}${h.verified ? tr('Verified', 'ధృవీకరించారు', 'सत्यापित') : tr('Not yet verified', 'ఇంకా ధృవీకరించలేదు', 'अभी असत्यापित')}`} right={h.distanceM != null ? formatDistance(h.distanceM) : undefined} onPress={() => p.onPick(h)} />)}
          </View>
          <T v="caption" muted style={{ marginTop: 8 }}>{tr('Help points come from the MOTHER:001 list and work offline.', 'సహాయ కేంద్రాలు MOTHER:001 జాబితా నుండి, ఆఫ్‌లైన్‌లో పనిచేస్తాయి.', 'सहायता केंद्र MOTHER:001 सूची से हैं और ऑफ़लाइन चलते हैं।')}</T>
        </View>
      )}
    </ScrollView>
  );
}

export function SearchField({ value, onChange, onSubmit, onFocus, onCancel, placeholder, autoFocus }: { value: string; onChange: (s: string) => void; onSubmit: () => void; onFocus: () => void; onCancel?: () => void; placeholder: string; autoFocus?: boolean }) {
  const { c } = useTheme();
  const { tr } = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 14, backgroundColor: c.surface2 }}>
        <Icon name="magnifyingglass" size={17} color={c.muted} />
        <TextInput value={value} onChangeText={onChange} onSubmitEditing={onSubmit} onFocus={onFocus} placeholder={placeholder} placeholderTextColor={c.muted} returnKeyType="search" autoFocus={autoFocus}
          style={{ flex: 1, fontFamily: fonts.ui, fontSize: 17, color: c.ink, paddingVertical: 0 }} accessibilityLabel={placeholder} />
        {value ? <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel={tr('Clear', 'తొలగించు', 'साफ़ करें')}><Icon name="xmark.circle.fill" size={16} color={c.muted} /></Pressable> : null}
      </View>
      {onCancel ? <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button"><T w="semi" color="#1a73e8">{tr('Cancel', 'రద్దు', 'रद्द')}</T></Pressable> : null}
    </View>
  );
}

/* ───────── place card ───────── */
export function PlaceHeader({ sel, onClose, onShare }: { sel: Sel; onClose: () => void; onShare: () => void }) {
  const { tr } = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <CircleButton icon="square.and.arrow.up" label={tr('Share place', 'ప్రదేశాన్ని పంచుకోండి', 'जगह साझा करें')} onPress={onShare} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ fontFamily: fonts.uiXBold, fontSize: 20, letterSpacing: -0.3 }} numberOfLines={1}>{sel.name}</Text>
        <T v="small" muted numberOfLines={1}>{sel.category ? prettyCategory(sel.category) : SOURCE_NAME[sel.source]}</T>
      </View>
      <CircleButton icon="xmark" label={tr('Close', 'మూసివేయి', 'बंद करें')} onPress={onClose} />
    </View>
  );
}
export const prettyCategory = (s: string) => s.replace(/[_:]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

export function PlacePanel(p: { sel: Sel; eta: string | null; etaBusy: boolean; safety: { score: number; band: 'green' | 'amber' | 'red'; reasons: string[] } | null; nearestHelp: { name: string; dist: number } | null;
  onDirections: () => void; onCall: (() => void) | null; onWebsite: (() => void) | null; onLookAround: (() => void) | null; onProtect: () => void; onSave: () => void; saved: boolean }) {
  const { tr } = useT();
  const { c } = useTheme();
  const tone = p.safety ? (p.safety.band === 'green' ? c.success : p.safety.band === 'amber' ? c.warning : c.accent) : undefined;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40, gap: 14 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <ActionButton filled icon="car.fill" title={tr('Directions', 'దారి', 'रास्ता')} sub={p.etaBusy ? '…' : p.eta ?? tr('Directions', 'దారి', 'रास्ता')} onPress={p.onDirections} />
        <ActionButton icon="phone.fill" title={tr('Call', 'కాల్', 'कॉल')} onPress={p.onCall ?? undefined} disabled={!p.onCall} />
        {p.onWebsite ? <ActionButton icon="safari" title={tr('Website', 'వెబ్‌సైట్', 'वेबसाइट')} onPress={p.onWebsite} /> : p.onLookAround ? <ActionButton icon="binoculars.fill" title="Look Around" onPress={p.onLookAround} /> : <ActionButton icon="bookmark" title={p.saved ? tr('Saved', 'సేవ్ అయింది', 'सेव है') : tr('Save', 'సేవ్', 'सेव')} onPress={p.onSave} />}
      </View>
      <StatsRow items={[
        { label: tr('Hours', 'సమయాలు', 'समय'), value: p.sel.staffed24x7 ? '24×7' : p.sel.openNow === true ? tr('Open now', 'ఇప్పుడు తెరిచి', 'अभी खुला') : p.sel.openNow === false ? tr('Closed now', 'ఇప్పుడు మూసి', 'अभी बंद') : p.sel.openingHours ? p.sel.openingHours : tr('Not listed', 'లేదు', 'नहीं दिया'), tone: p.sel.openNow === true ? c.success : p.sel.openNow === false ? c.accent : undefined },
        ...(p.sel.rating != null ? [{ label: tr('Rating', 'రేటింగ్', 'रेटिंग'), value: `★ ${p.sel.rating.toFixed(1)}${p.sel.ratingCount ? ` (${p.sel.ratingCount})` : ''}` }] : []),
        { label: tr('Distance', 'దూరం', 'दूरी'), value: p.sel.distanceM != null ? formatDistance(p.sel.distanceM) : '–' },
        { label: tr('Safety check', 'భద్రత', 'सुरक्षा जाँच'), value: p.safety ? `${p.safety.score}/100` : '–', tone },
        { label: tr('Source', 'మూలం', 'स्रोत'), value: SOURCE_NAME[p.sel.source] },
      ]} />
      {p.sel.source === 'google' ? <GoogleExtras sel={p.sel} /> : null}
      {p.sel.address ? <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}><T v="caption" muted>{tr('Address', 'చిరునామా', 'पता')}</T><T>{p.sel.address}</T>{p.sel.phone ? <T v="small" muted style={{ marginTop: 4 }}>{p.sel.phone}</T> : null}</View> : null}
      {p.safety ? (
        <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tone }} />
            <T w="bold" style={{ flex: 1 }}>{tr('MOTHER:001 safety check here', 'ఇక్కడ MOTHER:001 భద్రత చెక్', 'यहाँ MOTHER:001 सुरक्षा जाँच')}</T>
            <T w="bold" color={tone}>{p.safety.band === 'green' ? tr('Looks okay', 'సరే', 'ठीक') : p.safety.band === 'amber' ? tr('Be careful', 'జాగ్రత్త', 'सावधान') : tr('Take care', 'జాగ్రత్తగా', 'ध्यान रखें')}</T>
          </View>
          {p.safety.reasons.slice(0, 3).map((r) => <T key={r} v="small" muted>• {r}</T>)}
          {p.nearestHelp ? <T v="small" muted>• {tr('Nearest 24×7 help', 'దగ్గరి 24×7 సహాయం', 'नज़दीकी 24×7 मदद')}: {p.nearestHelp.name}, {formatDistance(p.nearestHelp.dist)}</T> : null}
          <T v="caption" muted>{tr('From time of day, moderated reports and help points the app knows. Not a guarantee, and separate from any venue rating.', 'సమయం, నివేదికలు, సహాయ కేంద్రాల ఆధారంగా. హామీ కాదు; వ్యాపార రేటింగ్ కాదు.', 'समय, रिपोर्ट और सहायता केंद्रों पर आधारित। गारंटी नहीं, और किसी जगह की रेटिंग से अलग।')}</T>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => { tap(); p.onProtect(); }} accessibilityRole="button" style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="shield.lefthalf.filled" size={17} color={c.bg} /><T w="bold" color={c.bg}>{tr('Protected journey', 'రక్షిత ప్రయాణం', 'सुरक्षित यात्रा')}</T>
        </Pressable>
        {p.onWebsite || p.onLookAround ? (
          <Pressable onPress={() => { tap(); p.onSave(); }} accessibilityRole="button" accessibilityLabel={p.saved ? 'Saved' : 'Save place'} style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={p.saved ? 'bookmark.fill' : 'bookmark'} size={18} color="#1a73e8" />
          </Pressable>
        ) : null}
      </View>
      <T v="caption" muted>{p.sel.source === 'verified' ? tr('From the MOTHER:001 help list. Pins marked “Not yet verified” are approximate.', 'MOTHER:001 జాబితా నుండి. “ఇంకా ధృవీకరించలేదు” పిన్‌లు అంచనా.', 'MOTHER:001 सूची से। “अभी असत्यापित” पिन अनुमानित हैं।') : p.sel.source === 'google' ? tr('Place details, ratings, reviews and photos: Google Maps. The safety check is MOTHER:001\'s own and separate from the rating.', 'వివరాలు, రేటింగ్‌లు, ఫోటోలు: Google Maps. భద్రత చెక్ MOTHER:001ది, రేటింగ్ కాదు.', 'जानकारी, रेटिंग, समीक्षा और फ़ोटो: Google Maps। सुरक्षा जाँच MOTHER:001 की अपनी है, रेटिंग से अलग।') : tr(`Place details from ${SOURCE_NAME[p.sel.source]}. Ratings, reviews and photos are not shown because this source does not give them to apps.`, `${SOURCE_NAME[p.sel.source]} నుండి వివరాలు. రేటింగ్‌లు, ఫోటోలు ఈ మూలం ఇవ్వదు.`, `${SOURCE_NAME[p.sel.source]} से जानकारी। रेटिंग, समीक्षा और फ़ोटो यह स्रोत ऐप्स को नहीं देता।`)}</T>
    </ScrollView>
  );
}


/** Google place card extras. Every photo and review shows its author (Places policy); a link opens the place on Google Maps. */
function GoogleExtras({ sel }: { sel: Sel }) {
  const { tr } = useT();
  const { c } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {sel.photos?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {sel.photos.map((ph) => (
            <View key={ph.uri} style={{ width: 220 }}>
              <Image source={{ uri: ph.uri }} style={{ width: 220, height: 140, borderRadius: 14, backgroundColor: c.surface2 }} contentFit="cover" accessibilityLabel={tr(`Photo of ${sel.name}`, `${sel.name} ఫోటో`, `${sel.name} की फ़ोटो`)} />
              {ph.author ? <Pressable onPress={() => ph.authorUri && Linking.openURL(ph.authorUri)} accessibilityRole="link"><T v="caption" muted numberOfLines={1}>{tr('Photo', 'ఫోటో', 'फ़ोटो')}: {ph.author}</T></Pressable> : null}
            </View>
          ))}
        </ScrollView>
      ) : null}
      {sel.hours?.length ? <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12, gap: 2 }}><T v="caption" muted>{tr('Opening hours', 'సమయాలు', 'खुलने का समय')}</T>{sel.hours.map((h) => <T key={h} v="small">{h}</T>)}</View> : null}
      {sel.reviews?.length ? (
        <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12, gap: 10 }}>
          <T v="caption" muted>{tr('Reviews on Google Maps', 'Google Maps సమీక్షలు', 'Google Maps पर समीक्षाएँ')}</T>
          {sel.reviews.map((r, i) => (
            <View key={i} style={{ gap: 2 }}>
              <Pressable onPress={() => r.authorUri && Linking.openURL(r.authorUri)} accessibilityRole="link"><T v="small" w="bold">{r.author}{r.rating != null ? ` · ★ ${r.rating}` : ''}{r.when ? ` · ${r.when}` : ''}</T></Pressable>
              {r.text ? <T v="small" numberOfLines={4}>{r.text}</T> : null}
            </View>
          ))}
        </View>
      ) : null}
      {sel.googleMapsUri ? (
        <Pressable onPress={() => Linking.openURL(sel.googleMapsUri!)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="safari" size={14} color="#1a73e8" /><T v="small" w="semi" color="#1a73e8">{tr('View on Google Maps', 'Google Maps‌లో చూడండి', 'Google Maps पर देखें')}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ───────── directions ───────── */
export type When = { kind: 'now' } | { kind: 'depart'; at: number } | { kind: 'arrive'; at: number };
export interface Stop { key: string; label: string; lat: number; lng: number; me?: boolean }

export function DirectionsPanel(p: {
  modes: TravelMode[]; mode: TravelMode; setMode: (m: TravelMode) => void;
  stops: Stop[]; onAddStop: () => void; onRemoveStop: (key: string) => void; onMoveUp: (key: string) => void; onSwap: () => void; canAddStop: boolean;
  when: When; whenOptions: { depart: boolean; arrive: boolean }; onWhen: () => void;
  avoid: Avoid[]; avoidOptions: Avoid[]; onAvoid: () => void;
  result: RouteResult | null; busy: boolean; chosen: number; onChoose: (i: number) => void; safety: (RouteSafety | null)[];
  onGo: (i: number) => void; protect: boolean; setProtect: (b: boolean) => void; answerMin: number; onAnswerMin: () => void; stagingOnly: boolean;
  /** open the platform's own maps app for spoken turn-by-turn (navigation hand-off) */
  handoff?: { label: string; onPress: () => void } | null; goLabel?: string;
}) {
  const { tr, L, lang } = useT();
  const { c } = useTheme();
  const whenLabel = p.when.kind === 'now' ? tr('Now', 'ఇప్పుడు', 'अभी') : `${p.when.kind === 'depart' ? tr('Leave', 'బయలుదేరు', 'निकलें') : tr('Arrive', 'చేరు', 'पहुँचें')} ${arrivalClock((p.when.at - Date.now()) / 1000)}`;
  const avoidLabel = p.avoid.length ? `${tr('Avoid', 'నివారించు', 'बचें')} · ${p.avoid.length}` : tr('Avoid', 'నివారించు', 'बचें');
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 48, gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <ModeBar modes={p.modes.map((m) => ({ k: m, icon: MODE_UI[m].icon, label: L(MODE_UI[m]) }))} value={p.mode} onChange={p.setMode} />
      <View style={{ backgroundColor: c.surface2, borderRadius: 18, paddingHorizontal: 12 }}>
        {p.stops.map((s, i) => {
          const first = i === 0, last = i === p.stops.length - 1;
          return (
            <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, borderBottomWidth: 0.5, borderBottomColor: c.line2 }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: s.me ? '#1a73e8' : last ? '#c2185b' : '#8e8e93', alignItems: 'center', justifyContent: 'center' }}>
                {s.me ? <Icon name="location.fill" size={12} color="#fff" /> : last ? <Icon name="mappin" size={12} color="#fff" /> : <T v="caption" w="bold" color="#fff">{String(i)}</T>}
              </View>
              <T style={{ flex: 1 }} numberOfLines={1}>{s.label}</T>
              {!first && !last ? <Pressable onPress={() => p.onRemoveStop(s.key)} hitSlop={8} accessibilityLabel={tr(`Remove stop ${s.label}`, 'ఆపు తొలగించు', 'स्टॉप हटाएँ')}><Icon name="minus.circle.fill" size={18} color="#e5254f" /></Pressable> : null}
              {!first ? <Pressable onPress={() => p.onMoveUp(s.key)} hitSlop={8} accessibilityLabel={tr(`Move ${s.label} up`, 'పైకి జరుపు', 'ऊपर करें')}><Icon name="line.3.horizontal" size={17} color={c.muted} /></Pressable> : null}
            </View>
          );
        })}
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 52 }}>
          <Pressable onPress={p.onAddStop} disabled={!p.canAddStop} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: p.canAddStop ? 1 : 0.4 }} accessibilityRole="button">
            <Icon name="plus.circle.fill" size={26} color="#1a73e8" />
            <T color="#1a73e8" w="semi">{tr('Add Stop', 'ఆపు జోడించు', 'स्टॉप जोड़ें')}</T>
          </Pressable>
          <Pressable onPress={p.onSwap} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Swap start and destination', 'మొదలు, గమ్యం మార్చు', 'शुरुआत और मंज़िल बदलें')}><Icon name="arrow.up.arrow.down" size={18} color={c.muted} /></Pressable>
        </View>
      </View>
      {p.whenOptions.depart || p.whenOptions.arrive || p.avoidOptions.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {p.whenOptions.depart || p.whenOptions.arrive ? <MenuPill label={whenLabel} onPress={p.onWhen} active={p.when.kind !== 'now'} /> : null}
          {p.avoidOptions.length ? <MenuPill label={avoidLabel} onPress={p.onAvoid} active={p.avoid.length > 0} /> : null}
        </View>
      ) : null}
      {p.busy ? <View style={{ paddingVertical: 20 }}><ActivityIndicator /><T v="small" muted style={{ textAlign: 'center', marginTop: 8 }}>{tr('Finding routes…', 'మార్గాలు వెతుకుతున్నాం…', 'रास्ते खोज रहे हैं…')}</T></View> : null}
      {!p.busy && p.result && !p.result.ok ? (
        <View style={{ flexDirection: 'row', gap: 8, backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}><Icon name="exclamationmark.triangle" size={16} color={c.warning} /><T v="small" style={{ flex: 1 }}>{mapsFailureText(p.result.reason as FailReason, lang)}</T></View>
      ) : null}
      {!p.busy && p.result?.ok && p.result.routes.length > 1 ? (() => {
        // fastest vs better safety indicators, with the reasons (zones.ts compareRoutes); never "safe"
        const cmp = compareRoutes(p.result.routes, p.safety);
        if (!cmp) return null;
        return (
          <View style={{ gap: 4, backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}>
            <T v="small" w="semi">{tr(`Fastest: route ${cmp.fastest + 1}`, `వేగమైనది: మార్గం ${cmp.fastest + 1}`, `सबसे तेज़: रास्ता ${cmp.fastest + 1}`)}{cmp.safer !== null ? tr(` · Better safety indicators: route ${cmp.safer + 1}`, ` · మెరుగైన భద్రతా సూచికలు: మార్గం ${cmp.safer + 1}`, ` · बेहतर सुरक्षा संकेत: रास्ता ${cmp.safer + 1}`) : ''}</T>
            {cmp.why.map((w) => <T key={w} v="caption" muted>{`• ${w}`}</T>)}
            {cmp.safer !== null && p.chosen !== cmp.safer ? <Pressable onPress={() => { tap(); p.onChoose(cmp.safer!); }} accessibilityRole="button" hitSlop={8}><T v="small" w="semi" color={c.accent}>{tr(`Choose route ${cmp.safer + 1}`, `మార్గం ${cmp.safer + 1} ఎంచుకో`, `रास्ता ${cmp.safer + 1} चुनें`)}</T></Pressable> : null}
          </View>
        );
      })() : null}
      {!p.busy && p.result?.ok ? p.result.routes.map((r, i) => <RouteCard key={i} r={r} i={i} chosen={p.chosen === i} result={p.result as RouteResult & { ok: true }} safety={p.safety[i]} onPress={() => p.onChoose(i)} onGo={() => p.onGo(i)} mode={p.mode} />) : null}
      {!p.busy && p.result?.ok ? (
        <>
          <Pressable onPress={() => { tap(); p.setProtect(!p.protect); }} accessibilityRole="switch" accessibilityState={{ checked: p.protect }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}>
            <Icon name="shield.lefthalf.filled" size={20} color={p.protect ? c.success : c.muted} />
            <View style={{ flex: 1 }}>
              <T w="semi">{tr('Protect this journey', 'ఈ ప్రయాణాన్ని రక్షించు', 'इस यात्रा को सुरक्षित करें')}</T>
              <T v="small" muted>{tr('If you move well away from the route, MOTHER:001 asks if you are safe. It never starts an SOS by itself.', 'మీరు మార్గం నుండి దూరమైతే, మీరు సురక్షితమా అని అడుగుతుంది. SOS తనంతట తాను మొదలుపెట్టదు.', 'रास्ते से काफ़ी हटने पर पूछेगा कि आप सुरक्षित हैं या नहीं। SOS अपने आप शुरू नहीं करता।')}</T>
            </View>
            <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: p.protect ? c.success : c.line2, justifyContent: 'center', paddingHorizontal: 3 }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', alignSelf: p.protect ? 'flex-end' : 'flex-start' }} /></View>
          </Pressable>
          {p.protect ? <MenuPill label={`${tr('Wait for my answer', 'నా జవాబు కోసం', 'मेरे जवाब का इंतज़ार')}: ${p.answerMin} min`} onPress={p.onAnswerMin} /> : null}
          {p.goLabel ? <T v="caption" muted>{p.goLabel}</T> : null}
          {p.handoff ? (
            <Pressable onPress={() => { tap(); p.handoff!.onPress(); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}>
              <Icon name="arrow.triangle.turn.up.right.diamond.fill" size={18} color="#1a73e8" />
              <T w="semi" color="#1a73e8" style={{ flex: 1 }}>{p.handoff.label}</T>
              <Icon name="chevron.right" size={13} color={c.muted} />
            </Pressable>
          ) : null}
          <T v="caption" muted>{`${tr('Routes', 'మార్గాలు', 'रास्ते')}: ${p.result.attribution ?? SOURCE_NAME[p.result.provider]} · ${tr('fetched', 'పొందినది', 'लिया')} ${arrivalClock((p.result.fetchedAt - Date.now()) / 1000)}`}{p.stagingOnly ? ` · ${tr('public OSM servers, staging/demo only', 'పబ్లిక్ OSM సర్వర్లు, స్టేజింగ్/డెమో మాత్రమే', 'सार्वजनिक OSM सर्वर, सिर्फ़ स्टेजिंग/डेमो')}` : ''}</T>
          <T v="caption" muted>{tr('Safety checks are an indication from the data the app has, never a guarantee that a route is safe.', 'భద్రత చెక్‌లు యాప్ డేటా ఆధారంగా సూచన మాత్రమే; మార్గం సురక్షితమని హామీ కాదు.', 'सुरक्षा जाँच ऐप के डेटा से सिर्फ़ संकेत है, सुरक्षित होने की गारंटी नहीं।')}</T>
        </>
      ) : null}
    </ScrollView>
  );
}

function RouteCard({ r, i, chosen, result, safety, onPress, onGo, mode }: { r: Route; i: number; chosen: boolean; result: RouteResult & { ok: true }; safety: RouteSafety | null; onPress: () => void; onGo: () => void; mode: TravelMode }) {
  const { tr, lang } = useT();
  const { c } = useTheme();
  const tone = safety ? (safety.band === 'green' ? c.success : safety.band === 'amber' ? c.warning : c.accent) : c.muted;
  const canGo = !r.etaOnly && r.geometry.length > 1;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: chosen }}
      accessibilityLabel={`${formatDuration(r.durationS)}, ${formatDistance(r.distanceM)}${chosen ? ', selected' : ''}`}
      style={{ backgroundColor: c.surface, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderColor: chosen ? '#1a73e8' : 'transparent', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontFamily: fonts.uiXBold, fontSize: 26, letterSpacing: -0.6, color: c.ink }}>{formatDuration(r.durationS)}</Text>
        <T muted>{`${arrivalClock(r.durationS)} ETA · ${formatDistance(r.distanceM)}`}{r.trafficDelayS ? ` · +${formatDuration(r.trafficDelayS)} ${tr('traffic', 'ట్రాఫిక్', 'ट्रैफ़िक')}` : ''}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={result.traffic === 'live' ? 'car.rear.road.lane' : 'info.circle'} size={13} color={c.muted} />
          <T v="small" muted numberOfLines={1} style={{ flex: 1 }}>{r.etaOnly ? tr('Time only: Apple gives no step-by-step route here', 'సమయం మాత్రమే: దారి వివరాలు లేవు', 'सिर्फ़ समय: क़दम-दर-क़दम रास्ता नहीं') : [r.summary || (i === 0 ? tr('Suggested route', 'సూచించిన మార్గం', 'सुझाया रास्ता') : tr(`Alternative ${i}`, `ప్రత్యామ్నాయం ${i}`, `विकल्प ${i}`)), trafficLabel(result.provider, result.traffic, lang)].join(' · ')}</T>
        </View>
        {safety ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
            <T v="small" muted numberOfLines={2} style={{ flex: 1 }}>{`${tr('Safety check', 'భద్రత', 'सुरक्षा')} ${safety.lowest}/100 ${tr('lowest on the way', 'దారిలో తక్కువ', 'रास्ते में सबसे कम')} · ${safety.helpNear} ${tr('24×7 help near', '24×7 సహాయం దగ్గర', '24×7 मदद पास')}${safety.limitedData ? ` · ${tr('limited data', 'తక్కువ డేటా', 'कम डेटा')}` : ''}`}</T>
          </View>
        ) : null}
        {r.hasTolls ? <T v="caption" muted>{tr('Has tolls', 'టోల్ ఉంది', 'टोल है')}</T> : null}
        {r.advisories?.length ? <T v="caption" muted numberOfLines={2}>{r.advisories[0]}</T> : null}
      </View>
      <Pressable onPress={() => { tap(); onGo(); }} disabled={!canGo} accessibilityRole="button" accessibilityLabel={tr(`Start navigation, ${formatDuration(r.durationS)}`, 'నావిగేషన్ మొదలు', 'नेविगेशन शुरू')}
        style={{ width: 78, height: 64, borderRadius: 14, backgroundColor: canGo ? '#30b94d' : c.line2, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.uiXBold, fontSize: 22, color: '#fff' }}>GO</Text>
      </Pressable>
    </Pressable>
  );
}

/* ───────── navigation ───────── */
export function maneuverIcon(text: string): SFSymbol {
  const s = text.toLowerCase();
  if (/arriv|destination/.test(s)) return 'flag.checkered';
  if (/u-?turn/.test(s)) return 'arrow.uturn.left';
  if (/roundabout/.test(s)) return 'arrow.triangle.2.circlepath';
  if (/slight left|keep left|bear left/.test(s)) return 'arrow.up.left';
  if (/slight right|keep right|bear right/.test(s)) return 'arrow.up.right';
  if (/left/.test(s)) return 'arrow.turn.up.left';
  if (/right/.test(s)) return 'arrow.turn.up.right';
  return 'arrow.up';
}
export function NavBanner({ progress, rerouting, top }: { progress: NavProgress; rerouting: boolean; top: number }) {
  const { tr } = useT();
  return (
    <View style={{ position: 'absolute', top, left: 10, right: 10 }} accessibilityLiveRegion="polite">
      <View style={{ backgroundColor: '#1f6f43', borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, elevation: 10 }}>
        <Icon name={rerouting ? 'arrow.triangle.2.circlepath' : maneuverIcon(progress.nextInstruction)} size={34} color="#fff" />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.uiXBold, fontSize: 30, color: '#fff', letterSpacing: -0.5 }}>{rerouting ? tr('Re-routing…', 'మళ్లీ దారి…', 'नया रास्ता…') : formatDistance(progress.toNextM)}</Text>
          <Text style={{ fontFamily: fonts.uiBold, fontSize: 18, color: 'rgba(255,255,255,0.92)' }} numberOfLines={2}>{progress.nextInstruction || tr('Follow the route', 'మార్గాన్ని అనుసరించండి', 'रास्ते पर चलें')}</Text>
        </View>
      </View>
    </View>
  );
}
export function NavFooter({ progress, onEnd, protect, simulated, onWrongTurn, attribution, bottom }: { progress: NavProgress; onEnd: () => void; protect: boolean; simulated: boolean; onWrongTurn: (() => void) | null; attribution: string; bottom: number }) {
  const { tr } = useT();
  const { c } = useTheme();
  return (
    <View style={{ position: 'absolute', left: 8, right: 8, bottom }}>
      <Material radius={28} style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontFamily: fonts.numBold, fontSize: 24, color: c.ink }}>{arrivalClock(progress.leftS)}</Text><T v="caption" muted>{tr('arrival', 'చేరిక', 'पहुँच')}</T></View>
          <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontFamily: fonts.numBold, fontSize: 24, color: c.ink }}>{formatDuration(progress.leftS)}</Text><T v="caption" muted>{tr('left', 'మిగిలింది', 'बाकी')}</T></View>
          <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontFamily: fonts.numBold, fontSize: 24, color: c.ink }}>{formatDistance(progress.leftM)}</Text><T v="caption" muted>{tr('to go', 'దూరం', 'दूरी')}</T></View>
          <Pressable onPress={() => { tap(); onEnd(); }} accessibilityRole="button" style={{ height: 48, paddingHorizontal: 20, borderRadius: 24, backgroundColor: '#c2185b', alignItems: 'center', justifyContent: 'center' }}><T w="bold" color="#fff">{tr('End', 'ముగించు', 'ख़त्म')}</T></Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {protect ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="shield.lefthalf.filled" size={12} color={c.success} /><T v="caption" color={c.success} w="bold">{tr('Protected journey on', 'రక్షిత ప్రయాణం ఆన్', 'सुरक्षित यात्रा चालू')}</T></View> : null}
          {simulated ? <T v="caption" color={c.warning} w="bold">{tr('Demo: simulated movement', 'డెమో: కల్పిత కదలిక', 'डेमो: नकली हलचल')}</T> : null}
          <T v="caption" muted>{attribution}</T>
        </View>
        {onWrongTurn ? <Pressable onPress={onWrongTurn} accessibilityRole="button"><T v="small" color="#1a73e8" w="semi">{tr('Demo: take a wrong turn', 'డెమో: తప్పు మలుపు', 'डेमो: ग़लत मोड़')}</T></Pressable> : null}
      </Material>
    </View>
  );
}

/** "Your vehicle appears to have moved away from the planned route. Are you safe?" */
export function DeviationPrompt({ mode, reason, secondsLeft, onSafe, onDetour, onHelp, onContact, contactName }: { mode: TravelMode; reason: string; secondsLeft: number; onSafe: () => void; onDetour: () => void; onHelp: () => void; onContact: (() => void) | null; contactName: string | null }) {
  const { tr } = useT();
  const { c } = useTheme();
  const q = mode === 'walk' || mode === 'cycle'
    ? tr('You appear to have moved away from the planned route. Are you safe?', 'మీరు అనుకున్న మార్గం నుండి దూరమైనట్లుంది. మీరు సురక్షితంగా ఉన్నారా?', 'लगता है आप तय रास्ते से हट गई हैं। क्या आप सुरक्षित हैं?')
    : tr('Your vehicle appears to have moved away from the planned route. Are you safe?', 'మీ వాహనం అనుకున్న మార్గం నుండి దూరమైనట్లుంది. మీరు సురక్షితంగా ఉన్నారా?', 'लगता है आपकी गाड़ी तय रास्ते से हट गई है। क्या आप सुरक्षित हैं?');
  const Btn = ({ title, onPress, tone, focusable }: { title: string; onPress: () => void; tone: string; focusable?: boolean }) => (
    <Pressable focusable={focusable} onPress={() => { tap(); onPress(); }} accessibilityRole="button" style={{ height: 52, borderRadius: 26, backgroundColor: tone, alignItems: 'center', justifyContent: 'center' }}><T w="bold" color="#fff">{title}</T></Pressable>
  );
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 18 }} accessibilityViewIsModal>
      <View style={{ backgroundColor: c.surface, borderRadius: 28, padding: 20, gap: 10 }}>
        <Icon name="exclamationmark.triangle.fill" size={30} color={c.warning} />
        <Text style={{ fontFamily: fonts.uiXBold, fontSize: 22, color: c.ink }} accessibilityRole="header">{q}</Text>
        <T v="small" muted>{reason}</T>
        <T v="small" muted>{tr(`If you don't answer in ${Math.max(0, secondsLeft)} s, MOTHER:001 starts its usual check-in (you can still cancel it).`, `${Math.max(0, secondsLeft)} సె.లో జవాబు లేకపోతే చెక్-ఇన్ మొదలవుతుంది (రద్దు చేయవచ్చు).`, `${Math.max(0, secondsLeft)} सेकंड में जवाब न मिला तो चेक-इन शुरू होगा (रद्द कर सकती हैं)।`)}</T>
        <Btn title={tr("I'm safe", 'నేను సురక్షితం', 'मैं सुरक्षित हूँ')} onPress={onSafe} tone={c.success} />
        <Btn title={tr('This is an expected detour', 'ఇది అనుకున్న మలుపు', 'यह तय मोड़ है')} onPress={onDetour} tone="#1a73e8" />
        {onContact ? <Btn title={tr(`Contact ${contactName ?? 'my trusted person'}`, `${contactName ?? 'నా నమ్మకమైన వ్యక్తి'}ని సంప్రదించు`, `${contactName ?? 'भरोसेमंद व्यक्ति'} से संपर्क`)} onPress={onContact} tone="#6e56cf" /> : null}
        <Btn title={tr('I need help', 'నాకు సహాయం కావాలి', 'मुझे मदद चाहिए')} focusable={false} onPress={onHelp} tone="#e5254f" />
      </View>
    </View>
  );
}
