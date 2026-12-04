// Default map canvas (type resolution, and any platform without its own file): MapLibre + OpenStreetMap.
// iPhone: canvas.ios.tsx (Apple Maps). Android: canvas.android.tsx (Google Maps when a key is built in, else MapLibre).
export { MapCanvas } from './canvas.maplibre';
