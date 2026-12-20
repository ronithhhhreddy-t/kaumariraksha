// Cab Safety ride record, kept encrypted on the phone with the rest of the app state.
export interface RideShare { key: string; name: string; phone: string; status: 'queued' | 'sent_to_carrier' | 'delivered' | 'failed' | 'skipped' | 'not_sent'; detail: string; at: number }
export interface Ride {
  id: string;
  plate: string;
  plateSource: 'typed' | 'ocr_confirmed' | 'ocr_corrected';
  ocrConfidence: number | null;
  model: string; colour: string; driverName: string; destination: string; notes: string;
  /** vault id of the encrypted vehicle photo (never stored in plain form) */
  photoVaultId: string | null;
  boarding: { lat: number; lng: number; acc: number | null; demo?: boolean } | null;
  startedAt: number;
  expectedArrivalAt: number | null;
  endedAt: number | null;
  status: 'active' | 'arrived' | 'cancelled' | 'sos';
  incidentId: string | null;
  shares: RideShare[];
  /** she ticked "share with the support team" (server sync only when signed in) */
  shareWithSupport: boolean;
  overdueWarnedAt: number | null;
}
