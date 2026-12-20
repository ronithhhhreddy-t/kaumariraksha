// Maternal & child care records kept (encrypted) on her phone. Dates are YYYY-MM-DD.
export interface PregnancyProfile {
  lmp: string | null;
  /** due date she typed (from an old card), used only when there is no LMP or doctor date */
  edd: string | null;
  /** due date from her doctor / ultrasound: wins over the LMP estimate */
  clinicianEdd: string | null;
  ancDone: Record<string, string>;
  tdDone: Record<string, string>;
  /** a visit moved by the health worker: id → new date */
  rescheduled: Record<string, string>;
  updatedAt: number;
}
export interface ChildCare {
  /** `${childId}:${visitId}` → the date the health worker gave her instead */
  rescheduled: Record<string, string>;
}
export const EMPTY_PREGNANCY: PregnancyProfile = { lmp: null, edd: null, clinicianEdd: null, ancDone: {}, tdDone: {}, rescheduled: {}, updatedAt: 0 };
