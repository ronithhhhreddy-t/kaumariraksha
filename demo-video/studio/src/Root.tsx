import { Composition } from 'remotion';
import { Demo } from './Demo';
import { FPS, TOTAL_FRAMES } from './timeline';

export const Root = () => (
  <Composition id="Demo" component={Demo} width={1920} height={1080} fps={FPS} durationInFrames={TOTAL_FRAMES} />
);
