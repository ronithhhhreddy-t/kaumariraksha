import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { Background } from './Background';
import { BRAND } from './brand';
import { BrowserFrame } from './BrowserFrame';
import { sans } from './fonts';
import { PhoneLayer } from './Phone';
import { TextPanel } from './TextPanel';
import { C, cssVars, tint } from './theme';
import { STEPS, phoneClips, scenes } from './timeline';
import { TitleCard } from './TitleCard';

const content = scenes.filter((s) => s.type !== 'title');
const firstContent = content[0]?.from ?? 0;
const lastContent = content.length ? content[content.length - 1].from + content[content.length - 1].frames : 0;

// Wordmark top-left and step dashes bottom-left, shown between the intro and the outro.
const Chrome = () => {
  const f = useCurrentFrame();
  if (!content.length) return null;
  const o = interpolate(f, [firstContent + 6, firstContent + 26, lastContent - 16, lastContent], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const current = content.findLast((s) => f >= s.from) ?? content[0];
  const within = Math.min(1, (f - current.from) / current.frames);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: 'absolute', left: 140, top: 78, fontFamily: sans, fontWeight: 600, fontSize: 15, letterSpacing: '0.32em', color: tint('text', 55) }}>
        {BRAND.wordmark} <span style={{ color: C.accentLight }}>{BRAND.wordmarkAccent}</span>
      </div>
      <div style={{ position: 'absolute', left: 140, bottom: 84, display: 'flex', gap: 8 }}>
        {Array.from({ length: STEPS }, (_, i) => {
          const fill = i + 1 < current.step ? 1 : i + 1 === current.step ? within : 0;
          return (
            <div key={i} style={{ width: 30, height: 3, borderRadius: 2, background: tint('text', 14), overflow: 'hidden' }}>
              <div style={{ width: `${fill * 100}%`, height: '100%', background: C.accentLight }} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const Demo = () => (
  <AbsoluteFill style={{ background: C.bg, ...cssVars }}>
    <Background />
    {phoneClips.map((c) => (
      <Sequence key={c.key} from={c.from - c.preroll} durationInFrames={c.to - c.from + c.preroll} layout="none">
        <PhoneLayer clip={c} />
      </Sequence>
    ))}
    {scenes.map((s) => (
      <Sequence key={s.id} from={s.from} durationInFrames={s.frames} layout="none">
        {s.type === 'title' ? (
          <TitleCard scene={s} outro={s.index === scenes.length - 1} />
        ) : (
          <>
            {s.type === 'browser' && <BrowserFrame frames={s.frames} images={s.images ?? [s.image ?? 'console.png']} />}
            <TextPanel scene={s} width={s.type === 'browser' ? 620 : 720} />
          </>
        )}
      </Sequence>
    ))}
    <Chrome />
  </AbsoluteFill>
);
