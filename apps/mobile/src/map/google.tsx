// Google Maps / Navigation SDK hooks for Android (google.android.tsx). On iPhone (Apple MapKit) and anywhere else
// these are inert: no Google SDK is linked there, and no Google content is ever shown on a non-Google map.
import type React from 'react';
import type { LatLng, TravelMode, Avoid } from '@mother/core';
import type { MapCanvasProps, MapCanvasHandle } from './types';

export const googleMapsReady = false;
export function GoogleShell({ children }: { children: React.ReactNode }) { return children as React.ReactElement; }
export const GoogleMapCanvas: React.ForwardRefExoticComponent<MapCanvasProps & React.RefAttributes<MapCanvasHandle>> | null = null;

export interface GoogleNavProps {
  from: LatLng; dest: LatLng & { label: string }; via: LatLng[]; mode: TravelMode; avoid: Avoid[]; routeToken: string | null;
  /** demo: Google's own location simulator drives along the route (labelled on screen) */
  simulate: boolean; wrongTurn: boolean; bottom: number; protect: boolean;
  onLocation: (f: LatLng & { acc?: number }) => void; onProgress: (p: { leftS: number; leftM: number }) => void;
  onRoute: (line: LatLng[]) => void; onArrive: () => void; onEnd: () => void; onError: (message: string) => void;
}
export const GoogleNavigation: React.ComponentType<GoogleNavProps> | null = null;
