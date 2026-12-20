import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { C, tint } from './theme';
import { glowX, scenes } from './timeline';

// Keyframes for the glow: hold each scene's position, glide over 24 frames at the cut.
const keys: number[] = [];
const xs: number[] = [];
scenes.forEach((s, i) => {
  const x = glowX(s.type);
  if (i === 0) {
    keys.push(0);
    xs.push(x);
    return;
  }
  keys.push(s.from - 12, s.from + 12);
  xs.push(glowX(scenes[i - 1].type), x);
});

const wave = (base: number, amp: number, k: number, phase: number) => {
  let d = '';
  for (let x = -40; x <= 1960; x += 40) {
    const y = base + amp * Math.sin(x * k + phase) + amp * 0.35 * Math.sin(x * k * 2.3 + phase * 1.7);
    d += `${x === -40 ? 'M' : 'L'}${x},${y.toFixed(1)} `;
  }
  return d;
};

// Theme gradient, a soft accent glow that follows the device, a slow second glow,
// faint moving wave lines along the bottom, and a vignette.
export const Background = () => {
  const f = useCurrentFrame();
  const gx = interpolate(f, keys, xs, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const t = f / 30;
  const g2x = 320 + 60 * Math.sin(t * 0.18);
  const g2y = 180 + 40 * Math.cos(t * 0.15);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${C.bg} 0%, ${C.bgMid} 55%, ${C.bgDeep} 100%)` }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle 640px at ${gx}px 540px, ${tint('accent', 20)}, ${tint('accent', 6)} 55%, transparent 75%)`,
        }}
      />
      <AbsoluteFill style={{ background: `radial-gradient(circle 760px at ${g2x}px ${g2y}px, ${tint('accent-light', 7)}, transparent 70%)` }} />
      {/* the app's orchid gradient as a slow bloom, top-right and bottom-left */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 900px 620px at ${1720 - 40 * Math.sin(t * 0.12)}px ${-60 + 30 * Math.cos(t * 0.1)}px, ${tint('orchid', 34)}, transparent 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 820px 520px at ${120 + 30 * Math.cos(t * 0.09)}px 1120px, ${tint('accent', 16)}, transparent 70%)` }} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d={wave(820 + i * 46, 14 + i * 3, 0.0032 + i * 0.0004, t * (0.35 + i * 0.07) + i * 1.3)}
            fill="none"
            stroke={C.accentLight}
            strokeOpacity={0.05 + i * 0.012}
            strokeWidth={1.4}
          />
        ))}
      </svg>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%)' }} />
    </AbsoluteFill>
  );
};
