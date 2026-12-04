// Native stack inside the "sakhi" tab (shared options: src/nav/tab-stack.tsx). Its first screen sets
// headerSearchBarOptions, so on iOS the header carries the "Ask Sakhi or search" field.
import { TabStack, tabStackSettings } from '../../../src/nav/tab-stack';

export const unstable_settings = tabStackSettings;
export default TabStack;
