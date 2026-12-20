import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { BRAND } from './brand';
import { sans } from './fonts';
import { tint } from './theme';

// A web screenshot (public/<image>, 16:10, e.g. 1600 x 1000) in a minimal browser window,
// with a slow push-in. Scaling the whole window, not the image, keeps the page's edges intact.
const W = 1040;
const BAR = 44;
const H = Math.round((W * 10) / 16);

// `images` cross-fade one after another across the scene (each gets an equal share).
export const BrowserFrame = ({ frames, images }: { frames: number; images: string[] }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 2, fps, config: { damping: 200 }, durationInFrames: 30 });
  const out = interpolate(f, [frames - 14, frames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const push = interpolate(f, [0, frames], [1, 1.035]);
  const top = (1080 - (H + BAR)) / 2 - 10;
  return (
    <div
      style={{
        position: 'absolute',
        left: 1330 - W / 2,
        top,
        width: W,
        opacity: s * out,
        transform: `translateY(${(1 - s) * 110 + (1 - out) * 50}px) scale(${(0.95 + 0.05 * s) * push})`,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: `0 50px 100px rgba(0,0,0,0.55), 0 0 0 1px ${tint('accent-light', 18)}`,
        background: '#1c0c22',
      }}
    >
      <div style={{ height: BAR, display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px', background: '#24112b' }}>
        {['#ec6a5e', '#f4bf4f', '#61c554'].map((c) => (
          <div key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c, opacity: 0.85 }} />
        ))}
        <div
          style={{
            marginLeft: 18,
            flex: 1,
            maxWidth: 520,
            height: 26,
            borderRadius: 8,
            background: 'rgba(255,255,255,0.06)',
            display: 'flex',
            alignItems: 'center',
            paddingLeft: 14,
            fontFamily: sans,
            fontSize: 14,
            color: 'rgba(251,241,246,0.62)',
          }}
        >
          {BRAND.consoleLabel}
        </div>
      </div>
      <div style={{ width: W, height: H, overflow: 'hidden', position: 'relative', background: '#f6f4f1' }}>
        {images.map((img, i) => {
          const share = frames / images.length;
          const start = i * share;
          const o = i === 0 ? 1 : interpolate(f, [start - 7, start + 7], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const z = interpolate(f, [start - 7, start + share + 7], [1.0, 1.03], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <Img
              key={img}
              src={staticFile(img)}
              style={{ position: 'absolute', inset: 0, width: W, height: H, display: 'block', objectFit: 'cover', objectPosition: 'top left', opacity: o, transform: `scale(${z})`, transformOrigin: '30% 20%' }}
            />
          );
        })}
      </div>
    </div>
  );
};
