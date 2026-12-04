// Android (and any non-iOS) map: MapLibre with the OpenFreeMap / OpenStreetMap style already used offline. Apple Maps
// is not available on Android, so this draws the same pins, route lines, time labels and zone circles with the same
// props as canvas.ios.tsx. There is no traffic layer here: none of our Android sources supplies traffic tiles.
import { forwardRef, useEffect, useMemo, useRef } from 'react';
import { View, Pressable } from 'react-native';
import { Map, Camera, GeoJSONSource, Layer, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { T, Icon } from '../ui';
import { STYLES } from '../platform/mappacks';
import { installMapLogFilter } from '../platform/maplog';
import type { MapCanvasHandle, MapCanvasProps } from './types';

installMapLogFilter();

function circlePolygon(lat: number, lng: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    out.push([lng + ((r / 111_320) * Math.sin(a)) / Math.cos((lat * Math.PI) / 180), lat + (r / 110_540) * Math.cos(a)]);
  }
  return out;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(p, _ref) {
  const cam = useRef<CameraRef>(null);
  useEffect(() => {
    if (!p.camera) return;
    if (p.camera.bounds && p.camera.padding) cam.current?.fitBounds(p.camera.bounds, { padding: p.camera.padding, duration: 900 } as never);
    else cam.current?.flyTo({ center: [p.camera.lng, p.camera.lat], zoom: p.camera.zoom, pitch: p.threeD ? 50 : 0, duration: 900 } as never);
  }, [p.camera?.key]);
  useEffect(() => { cam.current?.easeTo({ pitch: p.threeD ? 50 : 0, duration: 500 } as never); }, [p.threeD]);
  const lines = useMemo(() => ({ type: 'FeatureCollection' as const, features: p.lines.map((l, i) => ({ type: 'Feature' as const, id: i, properties: { color: l.color, width: l.width, z: i }, geometry: { type: 'LineString' as const, coordinates: l.points.map((q) => [q.lng, q.lat]) } })) }), [p.lines]);
  const circles = useMemo(() => ({ type: 'FeatureCollection' as const, features: p.circles.map((c, i) => ({ type: 'Feature' as const, id: i, properties: { fill: c.fill, stroke: c.stroke }, geometry: { type: 'Polygon' as const, coordinates: [circlePolygon(c.lat, c.lng, c.radiusM)] } })) }), [p.circles]);
  return (
    <Map style={{ flex: 1 }} mapStyle={p.dark ? STYLES.dark : STYLES.light} compass={false} attribution attributionPosition={{ bottom: p.bottomInset + 6, left: 10 }} logo={false}
      onPress={() => p.onMapPress?.()}
      onLongPress={(e) => { const ll = (e.nativeEvent as unknown as { lngLat?: [number, number] }).lngLat; if (ll) p.onLongPress?.({ lat: ll[1], lng: ll[0] }); }}>
      <Camera ref={cam} initialViewState={{ center: p.camera ? [p.camera.lng, p.camera.lat] : [83.2185, 17.6868], zoom: p.camera?.zoom ?? 14, pitch: p.threeD ? 50 : 0 } as never} />
      {p.circles.length ? (
        <GeoJSONSource id="zones" data={circles}>
          <Layer id="zone-fill" type="fill" paint={{ 'fill-color': ['get', 'fill'] }} />
          <Layer id="zone-line" type="line" paint={{ 'line-color': ['get', 'stroke'], 'line-width': 1 }} />
        </GeoJSONSource>
      ) : null}
      {p.lines.length ? (
        <GeoJSONSource id="routes" data={lines}>
          <Layer id="route-casing" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'z'] }} paint={{ 'line-color': '#ffffff', 'line-width': ['+', ['get', 'width'], 3] }} />
          <Layer id="route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'z'] }} paint={{ 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] }} />
        </GeoJSONSource>
      ) : null}
      {p.bubbles.map((b) => (
        <Marker key={b.id} id={b.id} lngLat={[b.lng, b.lat]} anchor="bottom">
          <Pressable onPress={() => p.onBubblePress?.(b.id)} accessibilityRole="button" accessibilityLabel={b.text}>
            <View style={{ backgroundColor: b.selected ? '#1a73e8' : '#fff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, elevation: 4 }}>
              <T v="small" w="bold" color={b.selected ? '#fff' : '#1a73e8'}>{b.text}</T>
            </View>
          </Pressable>
        </Marker>
      ))}
      {p.pins.map((x) => (
        <Marker key={x.id} id={x.id} lngLat={[x.lng, x.lat]} anchor="bottom">
          <Pressable onPress={() => p.onPinPress?.(x.id)} accessibilityRole="button" accessibilityLabel={x.title} style={{ alignItems: 'center' }}>
            <View style={{ width: x.selected ? 44 : 34, height: x.selected ? 44 : 34, borderRadius: 22, backgroundColor: x.tint, borderWidth: 2.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 5 }}>
              <Icon name={x.symbol} size={x.selected ? 20 : 15} color="#fff" />
            </View>
            {x.selected ? <T v="caption" w="bold" style={{ marginTop: 2, textShadowColor: '#fff', textShadowRadius: 4 }}>{x.title}</T> : null}
          </Pressable>
        </Marker>
      ))}
      {p.me ? (
        <Marker id="me" lngLat={[p.me.lng, p.me.lat]} anchor="center">
          <View accessibilityLabel={p.me.demo ? 'You, demo location' : 'Your location'} style={{ alignItems: 'center' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#1a73e8', borderWidth: 3, borderColor: '#fff', elevation: 6 }} />
            {p.me.demo ? <View style={{ marginTop: 3, backgroundColor: '#1a73e8', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}><T v="caption" w="bold" color="#fff">Demo</T></View> : null}
          </View>
        </Marker>
      ) : null}
    </Map>
  );
});
