// Map styles (OpenFreeMap, OpenStreetMap data) and the offline map packs. Shared by the Safe Map and Offline
// Downloads so there is one definition of what can be downloaded.
export const STYLES = { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'https://tiles.openfreemap.org/styles/dark' };

export const PACKS = [
  { id: 'vizag', name: 'Visakhapatnam city', bounds: [83.15, 17.62, 83.42, 17.85] as [number, number, number, number] },
  { id: 'araku', name: 'Araku & Ananthagiri ghats', bounds: [82.78, 18.15, 83.05, 18.4] as [number, number, number, number] },
  { id: 'paderu', name: 'Paderu', bounds: [82.6, 17.98, 82.75, 18.12] as [number, number, number, number] },
  { id: 'anakapalli', name: 'Anakapalli', bounds: [82.95, 17.63, 83.06, 17.73] as [number, number, number, number] },
];
