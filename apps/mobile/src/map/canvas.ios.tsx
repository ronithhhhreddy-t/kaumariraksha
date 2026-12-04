// iPhone map: Apple Maps itself (MapKit through Expo's official expo-maps). The basemap, 3D elevation, Apple's points
// of interest, the traffic layer and Look Around are Apple's; our markers, route lines, time labels and zone circles
// are drawn on top. Her real position is Apple's blue dot; a demo position is drawn as a labelled marker instead.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { AppleMaps } from 'expo-maps';
import type { MapCanvasHandle, MapCanvasProps } from './types';

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(p, ref) {
  const map = useRef<AppleMaps.MapView>(null);
  useImperativeHandle(ref, () => ({ lookAround: (q) => map.current?.openLookAroundAsync({ latitude: q.lat, longitude: q.lng }) ?? Promise.resolve() }), []);
  // The initial camera rides on the cameraPosition prop below; moving it imperatively before MapKit has attached the
  // native view (first render, or while the tab is still preloading off-screen) rejects with "unable to find the view".
  const attached = useRef(false);
  useEffect(() => {
    if (!attached.current) return void (attached.current = true);
    if (p.camera) void map.current?.setCameraPosition({ coordinates: { latitude: p.camera.lat, longitude: p.camera.lng }, zoom: p.camera.zoom })?.catch(() => {});
  }, [p.camera?.key]);
  const markers = [
    ...p.pins.map((x) => ({ id: x.id, coordinates: { latitude: x.lat, longitude: x.lng }, title: x.title, systemImage: x.symbol, tintColor: x.tint })),
    ...(p.me?.demo ? [{ id: 'me', coordinates: { latitude: p.me.lat, longitude: p.me.lng }, title: 'You · demo location', systemImage: 'figure.stand', tintColor: '#2f7bff' }] : []),
  ];
  return (
    <AppleMaps.View
      ref={map}
      style={{ flex: 1 }}
      colorScheme={p.dark ? AppleMaps.MapColorScheme.DARK : AppleMaps.MapColorScheme.LIGHT}
      cameraPosition={p.camera ? { coordinates: { latitude: p.camera.lat, longitude: p.camera.lng }, zoom: p.camera.zoom } : undefined}
      markers={markers}
      annotations={p.bubbles.map((b) => ({ id: b.id, coordinates: { latitude: b.lat, longitude: b.lng }, text: b.text, backgroundColor: b.selected ? '#1a73e8' : '#ffffff', textColor: b.selected ? '#ffffff' : '#1a73e8' }))}
      polylines={p.lines.map((l) => ({ id: l.id, coordinates: l.points.map((q) => ({ latitude: q.lat, longitude: q.lng })), color: l.color, width: l.width }))}
      circles={p.circles.map((c) => ({ id: c.id, center: { latitude: c.lat, longitude: c.lng }, radius: c.radiusM, color: c.fill, lineColor: c.stroke, lineWidth: 1 }))}
      uiSettings={{ compassEnabled: true, myLocationButtonEnabled: false, scaleBarEnabled: true, togglePitchEnabled: true }}
      properties={{
        isMyLocationEnabled: !!p.me && !p.me.demo,
        isTrafficEnabled: p.traffic,
        elevation: p.threeD ? AppleMaps.MapStyleElevation.REALISTIC : AppleMaps.MapStyleElevation.FLAT,
        selectionEnabled: false,
      }}
      onMarkerClick={(e) => e.id && e.id !== 'me' && p.onPinPress?.(e.id)}
      onAnnotationClick={(e) => e.id && p.onBubblePress?.(e.id)}
      onPolylineClick={(e) => e.id && p.onBubblePress?.(e.id.replace(/^line:/, 'bubble:'))}
      onMapClick={() => p.onMapPress?.()}
    />
  );
});
