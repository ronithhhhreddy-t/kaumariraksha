// Props shared by the two map canvases: canvas.ios.tsx (Apple Maps via expo-maps) and canvas.tsx (MapLibre + OSM on
// Android). The screens never touch a map SDK directly, so the renderer can change without touching them.
import type { Fix, LatLng } from '@mother/core';
import type { SFSymbol } from '../ui';

export type PinKind = 'help' | 'place' | 'dest' | 'stop' | 'report';
export interface MapPin { id: string; lat: number; lng: number; title: string; kind: PinKind; tint: string; symbol: SFSymbol; selected?: boolean }
export interface MapLine { id: string; points: LatLng[]; color: string; width: number }
/** Small label on the map, e.g. a route's time ("10 min"). */
export interface MapBubble { id: string; lat: number; lng: number; text: string; selected?: boolean }
export interface MapCircle { id: string; lat: number; lng: number; radiusM: number; fill: string; stroke: string }
export interface CameraTarget {
  lat: number; lng: number; zoom: number; key: number;
  /** the content to frame [west, south, east, north] and the screen padding around it (MapLibre uses fitBounds) */
  bounds?: [number, number, number, number]; padding?: { top: number; bottom: number; left: number; right: number };
}
export interface MapCanvasProps {
  pins: MapPin[]; lines: MapLine[]; bubbles: MapBubble[]; circles: MapCircle[];
  me: Fix | null;
  traffic: boolean; threeD: boolean; dark: boolean;
  camera: CameraTarget | null;
  bottomInset: number;
  onPinPress?: (id: string) => void;
  onBubblePress?: (id: string) => void;
  onMapPress?: () => void;
  onLongPress?: (p: LatLng) => void;
}
export interface MapCanvasHandle { lookAround?: (p: LatLng) => Promise<void> }
