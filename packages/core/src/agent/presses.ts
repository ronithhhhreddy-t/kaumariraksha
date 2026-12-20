// "Press 5 times" SOS. Counts quick presses; a pause starts the count again, so five taps spread over a minute are nothing.
export const PRESSES_FOR_SOS = 5;
/** longest pause between two presses */
export const PRESS_GAP_MS = 1_200;

/** Returns a function to call on every press; true on the fifth quick one. */
export function pressCounter(needed = PRESSES_FOR_SOS, gapMs = PRESS_GAP_MS) {
  let n = 0;
  let last = -Infinity;
  return (at: number): boolean => {
    n = at - last <= gapMs && at >= last ? n + 1 : 1;
    last = at;
    if (n < needed) return false;
    n = 0; last = -Infinity;
    return true;
  };
}
