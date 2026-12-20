// The app's own type: Plus Jakarta Sans (UI, bold display titles) and Instrument Serif italic (editorial accent).
import { loadFont as loadSerif } from '@remotion/google-fonts/InstrumentSerif';
import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';

export const display = loadJakarta('normal', { weights: ['500', '600', '700', '800'], subsets: ['latin'] }).fontFamily;
export const sans = display;
export const serif = loadSerif('italic', { weights: ['400'], subsets: ['latin'] }).fontFamily;
loadSerif('normal', { weights: ['400'], subsets: ['latin'] });
