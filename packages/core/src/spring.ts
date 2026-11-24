// Apple's spring model (damping ratio + response) as plain math, shared by the web (rAF), React Native
// (Reanimated: withSpring(stiffness, damping)) and SwiftUI (.spring(response:dampingFraction:)).
//   stiffness = (2π / response)²,  damping = 4π·ζ / response,  mass = 1

export interface SpringParams { response: number; dampingRatio: number }
export const SPRINGS = {
  /** default UI: critically damped, no bounce */
  ui: { response: 0.4, dampingRatio: 1 },
  /** sheets and cards following a drag */
  sheet: { response: 0.35, dampingRatio: 0.9 },
  /** small press feedback */
  press: { response: 0.22, dampingRatio: 1 },
  /** the SOS ring fill release */
  ring: { response: 0.5, dampingRatio: 0.85 },
} as const satisfies Record<string, SpringParams>;

export function toStiffnessDamping({ response, dampingRatio }: SpringParams): { stiffness: number; damping: number; mass: 1 } {
  return { stiffness: (2 * Math.PI / response) ** 2, damping: (4 * Math.PI * dampingRatio) / response, mass: 1 };
}
/** Where a flick comes to rest (exponential deceleration, UIScrollView normal rate). */
export const project = (velocityPxPerS: number, decelerationRate = 0.998): number => ((velocityPxPerS / 1000) * decelerationRate) / (1 - decelerationRate);
/** Progressive resistance past a boundary. */
export const rubberband = (overshoot: number, dimension: number, constant = 0.55): number => (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
