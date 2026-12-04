// Android map: Google Maps (Navigation SDK map view) when a real Android key was built in, otherwise MapLibre /
// OpenStreetMap. Same props either way, so the screens don't change.
import { forwardRef } from 'react';
import { MapCanvas as MapLibreCanvas } from './canvas.maplibre';
import { GoogleMapCanvas, googleMapsReady } from './google';
import type { MapCanvasHandle, MapCanvasProps } from './types';

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(p, ref) {
  return googleMapsReady && GoogleMapCanvas ? <GoogleMapCanvas ref={ref} {...p} /> : <MapLibreCanvas ref={ref} {...p} />;
});
