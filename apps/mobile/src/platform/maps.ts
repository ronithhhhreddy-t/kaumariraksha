// Kept for older imports: road routes and nearby places now go through src/map/service.ts, which picks Apple MapKit
// on the iPhone or our `maps` Edge Function (Mappls / TomTom / public OSM on staging). No provider key ships in the app.
export { route as roadRoute, nearby as nearbyPlaces, search as searchPlaces } from '../map/service';
