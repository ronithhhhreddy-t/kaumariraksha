import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { BRAND } from './brand';
import { display, sans, serif } from './fonts';
import { Chip, RichTitle, Rise } from './TextPanel';
import { C, tint } from './theme';
import type { Scene } from './timeline';

// Drawn when BRAND.logo is empty: a diamond between two lines that draw outwards.
const Ornament = ({ progress }: { progress: number }) => (
  <svg width={160} height={40} viewBox="-80 -20 160 40">
    <line x1={-14} y1={0} x2={-14 - 60 * progress} y2={0} stroke={C.accentLight} strokeWidth={1.6} strokeLinecap="round" />
    <line x1={14} y1={0} x2={14 + 60 * progress} y2={0} stroke={C.accentLight} strokeWidth={1.6} strokeLinecap="round" />
    <rect x={-8} y={-8} width={16} height={16} transform={`rotate(45) scale(${progress})`} fill="none" stroke={C.accentLight} strokeWidth={1.8} />
  </svg>
);

// Intro and outro. `beats` are scene-relative seconds at which the subtitle and then each
// chip appear, so they land with the voiceover.
export const TitleCard = ({ scene, outro }: { scene: Scene; outro?: boolean }) => {
  const f = useCurrentFrame();
  const n = scene.frames;
  const beats = scene.beats ?? (outro ? [2.6, 4.2] : [3.5, 4.8, 6.0, 7.2]);
  const draw = interpolate(f, [2, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const drift = interpolate(f, [0, n], [1, 1.035]);
  const lineIn = interpolate(f, [22, 46], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const fadeOut = outro ? interpolate(f, [n - 26, n], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  const at = (s: number) => Math.round(s * 30);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${drift})` }}>
        <Rise delay={0} frames={n} out={16}>
          {BRAND.logo ? <Img src={staticFile(BRAND.logo)} style={{ height: 104, width: 104, borderRadius: 26, boxShadow: '0 18px 50px rgba(194,24,91,0.45)' }} /> : <Ornament progress={draw} />}
        </Rise>
        {scene.kicker && (
          <Rise delay={8} frames={n} out={16}>
            <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 19, letterSpacing: '0.34em', textTransform: 'uppercase', color: C.accentLight, marginTop: 26 }}>
              {scene.kicker}
            </div>
          </Rise>
        )}
        <Rise delay={12} frames={n} out={16}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 124, lineHeight: 1.04, letterSpacing: '-0.035em', color: C.text, marginTop: 18, textAlign: 'center' }}>
            <RichTitle text={scene.title} />
          </div>
        </Rise>
        {scene.accentLine && (
          <Rise delay={20} frames={n} out={16}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 26, marginTop: 14 }}>
              <div style={{ width: 110 * lineIn, height: 1.5, background: `linear-gradient(90deg, transparent, ${C.accentLight})` }} />
              <div style={{ fontFamily: display, fontWeight: 600, fontSize: 34, letterSpacing: '0.42em', color: C.accentLight, paddingLeft: '0.42em' }}>
                {scene.accentLine}
              </div>
              <div style={{ width: 110 * lineIn, height: 1.5, background: `linear-gradient(90deg, ${C.accentLight}, transparent)` }} />
            </div>
          </Rise>
        )}
        {scene.subtitle && (
          <Rise delay={at(beats[0])} frames={n} out={16}>
            <div
              style={{
                fontFamily: outro ? serif : sans,
                fontStyle: outro ? 'italic' : 'normal',
                fontWeight: 400,
                fontSize: outro ? 54 : 29,
                lineHeight: 1.45,
                color: outro ? C.text : tint('text', 76),
                textAlign: 'center',
                maxWidth: 1040,
                marginTop: 40,
                ...({ textWrap: 'balance' } as React.CSSProperties), // no lone last word
              }}
            >
              {scene.subtitle}
            </div>
          </Rise>
        )}
        {scene.chips && (
          <div style={{ display: 'flex', gap: 14, marginTop: 40 }}>
            {scene.chips.map((c, i) => (
              <Rise key={c} delay={at(beats[i + 1] ?? beats[beats.length - 1])} frames={n} out={16}>
                <Chip>{c}</Chip>
              </Rise>
            ))}
          </div>
        )}
      </div>
      {outro && <AbsoluteFill style={{ background: C.bgDeep, opacity: fadeOut }} />}
    </AbsoluteFill>
  );
};
