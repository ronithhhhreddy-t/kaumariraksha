import type { ReactNode } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { display, sans, serif } from './fonts';
import { C, tint } from './theme';
import type { Scene } from './timeline';

// One line of text: rises in with a soft blur, eases out at the end of the scene.
export const Rise = ({ delay, frames, children, out = 12 }: { delay: number; frames: number; children: ReactNode; out?: number }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - delay, fps, config: { damping: 200, mass: 0.9 }, durationInFrames: 26 });
  const o = interpolate(f, [frames - out, frames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        opacity: s * o,
        transform: `translateY(${(1 - s) * 30 - (1 - o) * 14}px)`,
        filter: `blur(${(1 - s) * 7 + (1 - o) * 4}px)`,
      }}
    >
      {children}
    </div>
  );
};

// Titles use the app's headline style: bold Plus Jakarta Sans, with *starred* words in Instrument Serif italic.
export const RichTitle = ({ text }: { text: string }) => (
  <>
    {text.split(/(\*[^*]+\*)/).map((part, i) =>
      part.startsWith('*') ? (
        <span key={i} style={{ fontFamily: serif, fontStyle: 'italic', fontWeight: 400, letterSpacing: '-0.01em', color: C.accentLight, fontSize: '1.08em' }}>
          {part.slice(1, -1)}
        </span>
      ) : (
        <span key={i}>{part}</span>
      ),
    )}
  </>
);

export const Chip = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      fontFamily: sans,
      fontWeight: 500,
      fontSize: 20,
      color: tint('text', 88),
      padding: '10px 20px',
      borderRadius: 999,
      border: `1px solid ${tint('accent-light', 42)}`,
      background: tint('accent-light', 8),
      whiteSpace: 'nowrap',
    }}
  >
    {children}
  </div>
);

// Left-hand panel of a phone or browser scene: kicker, title, subtitle, chips.
export const TextPanel = ({ scene, width }: { scene: Scene; width: number }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = scene.frames;
  const line = spring({ frame: f - 4, fps, config: { damping: 200 }, durationInFrames: 22 });
  return (
    <div style={{ position: 'absolute', left: 140, top: 0, height: 1080, width, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      {scene.kicker && (
        <Rise delay={4} frames={n}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 44 * line, height: 2, background: C.accentLight, borderRadius: 2 }} />
            <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 19, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.accentLight }}>
              {scene.kicker}
            </div>
          </div>
        </Rise>
      )}
      <Rise delay={9} frames={n}>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 70, lineHeight: 1.08, letterSpacing: '-0.025em', color: C.text, marginTop: 26 }}>
          <RichTitle text={scene.title} />
        </div>
      </Rise>
      {scene.subtitle && (
        <Rise delay={15} frames={n}>
          <div style={{ fontFamily: sans, fontWeight: 400, fontSize: 26, lineHeight: 1.5, color: tint('text', 74), marginTop: 26, maxWidth: width - 60 }}>
            {scene.subtitle}
          </div>
        </Rise>
      )}
      {scene.chips && (
        <div style={{ display: 'flex', gap: 12, marginTop: 36, flexWrap: 'wrap' }}>
          {scene.chips.map((c, i) => (
            <Rise key={c} delay={22 + i * 5} frames={n}>
              <Chip>{c}</Chip>
            </Rise>
          ))}
        </div>
      )}
    </div>
  );
};
