import type { ReactNode } from 'react';
import { Easing, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { BRAND } from './brand';
import { sans } from './fonts';
import { tint } from './theme';
import type { Device, PhoneClip } from './timeline';

// Screen size on the canvas. Recordings already contain the status bar and Dynamic Island.
export const SCREEN_W = 384;
export const SCREEN_H = Math.round(SCREEN_W * BRAND.screenAspect);
const BAND = 5; // metal band
const BEZEL = 9; // black glass border
const RADIUS = 58;
export const PHONE_CX = 1360;

// Apple Watch Series 12 46 mm: 416 x 496 px screen.
const WATCH_W = 330;
const WATCH_H = Math.round((WATCH_W * 496) / 416);
const W_BEZEL = 20;
const W_METAL = 7;
const W_RADIUS = 74;

const FINISHES: Record<string, string> = {
  graphite: 'linear-gradient(145deg, #55617a 0%, #2a3346 38%, #1b2232 62%, #4a5670 100%)',
  gold: 'linear-gradient(145deg, #e8d6ae 0%, #b99d66 40%, #8f7646 64%, #d9c294 100%)',
  silver: 'linear-gradient(145deg, #f4eef2 0%, #c4bcc3 40%, #958c96 64%, #e8e1e6 100%)',
  blue: 'linear-gradient(145deg, #6f8fbf 0%, #2e4a78 40%, #1d3157 64%, #5b7bb0 100%)',
  rose: 'linear-gradient(145deg, #f6d3dd 0%, #d49aac 40%, #a86c80 64%, #efc4d1 100%)',
  plum: 'linear-gradient(145deg, #8a5a8f 0%, #4a2552 38%, #2e1436 62%, #74467c 100%)',
};

const Button = ({ side, top, h, metal }: { side: 'left' | 'right'; top: number; h: number; metal: string }) => (
  <div style={{ position: 'absolute', [side]: -3, top, width: 4, height: h, borderRadius: 3, background: metal }} />
);

const Label = ({ text, top = 22 }: { text: string; top?: number }) => (
  <div
    style={{
      marginTop: top,
      textAlign: 'center',
      fontFamily: sans,
      fontWeight: 600,
      fontSize: 15,
      letterSpacing: '0.16em',
      textTransform: 'uppercase',
      color: tint('text', 58),
      whiteSpace: 'nowrap',
    }}
  >
    {text}
  </div>
);

const kindOf = (device: Device) => (BRAND.devices[device] as { kind?: string }).kind ?? 'phone';
const screenOf = (device: Device) => (kindOf(device) === 'watch' ? { w: WATCH_W, h: WATCH_H, r: W_RADIUS - 14 } : { w: SCREEN_W, h: SCREEN_H, r: RADIUS });
const outerOf = (device: Device) => {
  if (kindOf(device) === 'watch') return { w: WATCH_W + 2 * (W_BEZEL + W_METAL), h: WATCH_H + 2 * (W_BEZEL + W_METAL), inset: W_BEZEL + W_METAL };
  return { w: SCREEN_W + 2 * (BAND + BEZEL), h: SCREEN_H + 2 * (BAND + BEZEL), inset: BAND + BEZEL };
};

export const PhoneShell = ({ device, children }: { device: Device; children: ReactNode }) => {
  const spec = BRAND.devices[device];
  const metal = FINISHES[spec.finish] ?? FINISHES.graphite;
  const outerW = SCREEN_W + 2 * (BAND + BEZEL);
  const outerH = SCREEN_H + 2 * (BAND + BEZEL);
  return (
    <div style={{ position: 'relative', width: outerW }}>
      <div
        style={{
          position: 'relative',
          width: outerW,
          height: outerH,
          borderRadius: RADIUS + BAND + BEZEL,
          background: metal,
          padding: BAND,
          boxShadow: '0 50px 90px rgba(10,0,14,0.6), 0 12px 30px rgba(10,0,14,0.4)',
        }}
      >
        <Button side="left" top={150} h={34} metal={metal} />
        <Button side="left" top={210} h={60} metal={metal} />
        <Button side="left" top={284} h={60} metal={metal} />
        <Button side="right" top={226} h={92} metal={metal} />
        <div style={{ width: '100%', height: '100%', borderRadius: RADIUS + BEZEL, background: '#050608', padding: BEZEL }}>
          <div style={{ width: SCREEN_W, height: SCREEN_H, borderRadius: RADIUS, overflow: 'hidden', position: 'relative', background: '#ffffff' }}>
            {children}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: RADIUS,
                background: 'linear-gradient(125deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 28%)',
                pointerEvents: 'none',
              }}
            />
          </div>
        </div>
      </div>
      <Label text={spec.label} />
    </div>
  );
};

// Apple Watch: aluminium case, black bezel, digital crown and side button, a sport band above and below.
export const WatchShell = ({ device, children }: { device: Device; children: ReactNode }) => {
  const spec = BRAND.devices[device];
  const metal = FINISHES[spec.finish] ?? FINISHES.graphite;
  const { w: outerW, h: outerH } = outerOf(device);
  const bandW = Math.round(outerW * 0.74);
  const band = (top: boolean) => (
    <div
      style={{
        position: 'absolute',
        left: (outerW - bandW) / 2,
        [top ? 'bottom' : 'top']: outerH - 40,
        width: bandW,
        height: 250,
        borderRadius: top ? '40px 40px 18px 18px' : '18px 18px 40px 40px',
        background: 'linear-gradient(90deg, #2a1230 0%, #4b2253 30%, #5a2a63 50%, #4b2253 70%, #2a1230 100%)',
        WebkitMaskImage: `linear-gradient(${top ? '0deg' : '180deg'}, #000 55%, transparent 100%)`,
        maskImage: `linear-gradient(${top ? '0deg' : '180deg'}, #000 55%, transparent 100%)`,
      }}
    />
  );
  return (
    <div style={{ position: 'relative', width: outerW }}>
      {band(true)}
      {band(false)}
      <div
        style={{
          position: 'relative',
          width: outerW,
          height: outerH,
          borderRadius: W_RADIUS + W_BEZEL,
          background: metal,
          padding: W_METAL,
          boxShadow: '0 50px 90px rgba(10,0,14,0.6), 0 12px 30px rgba(10,0,14,0.4)',
        }}
      >
        {/* digital crown + side button */}
        <div style={{ position: 'absolute', right: -14, top: outerH * 0.26, width: 18, height: 58, borderRadius: 8, background: metal, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.25)' }}>
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} style={{ position: 'absolute', left: 4, right: 4, top: 5 + i * 5.6, height: 1.4, background: 'rgba(0,0,0,0.28)' }} />
          ))}
        </div>
        <div style={{ position: 'absolute', right: -6, top: outerH * 0.55, width: 8, height: 64, borderRadius: 4, background: metal }} />
        <div style={{ width: '100%', height: '100%', borderRadius: W_RADIUS + W_BEZEL - W_METAL, background: '#020203', padding: W_BEZEL }}>
          <div style={{ width: WATCH_W, height: WATCH_H, borderRadius: W_RADIUS - 14, overflow: 'hidden', position: 'relative', background: '#000' }}>
            {children}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(125deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0) 30%)',
                pointerEvents: 'none',
              }}
            />
          </div>
        </div>
      </div>
      <div style={{ height: 210 }} />
      <Label text={spec.label} top={0} />
    </div>
  );
};

// One clip on the device. Lives inside a Sequence that starts `preroll` frames early.
//  rise:     first clip after a non-device scene, the device slides up.
//  dissolve: same device as the clip before, only the screen cross-dissolves.
//  swap:     another device, it slides in while the old one slides out.
export const PhoneLayer = ({ clip }: { clip: PhoneClip }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const total = clip.to - clip.from + clip.preroll;
  const watch = kindOf(clip.device) === 'watch';

  let opacity = 1;
  let x = 0;
  let y = 0;
  let scale = 1;
  let screenOpacity = 1;

  if (clip.enter === 'rise') {
    const s = spring({ frame: f, fps, config: { damping: 200, mass: 1 }, durationInFrames: 30 });
    opacity = s;
    y = (1 - s) * 130;
    scale = 0.94 + 0.06 * s;
  } else if (clip.enter === 'dissolve') {
    screenOpacity = interpolate(f, [0, clip.preroll], [0, 1], { extrapolateRight: 'clamp' });
  } else {
    const p = interpolate(f, [0, clip.preroll], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
    opacity = p;
    x = (1 - p) * 90;
    scale = 0.95 + 0.05 * p;
  }

  if (clip.exit !== 'none') {
    const q = interpolate(f, [total - clip.exitFrames, total], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.in(Easing.cubic),
    });
    opacity *= 1 - q;
    if (clip.exit === 'swap') {
      x -= q * 90;
      scale *= 1 - 0.05 * q;
    } else {
      y += q * 70;
    }
  }

  const screen = screenOf(clip.device);
  const outer = outerOf(clip.device);
  const top = (1080 - outer.h) / 2 - (watch ? 30 : 14);
  const left = PHONE_CX - outer.w / 2;
  const video = (
    <OffthreadVideo
      src={staticFile(`clips/${clip.clip}.mp4`)}
      muted
      trimBefore={clip.trimBefore}
      playbackRate={clip.playbackRate}
      style={{ width: screen.w, height: screen.h, display: 'block', objectFit: 'cover' }}
    />
  );

  if (clip.enter === 'dissolve' && f < clip.preroll) {
    // While the previous clip is still underneath, draw only the screen, exactly over the
    // screen of that device, so the frame and its shadow are not drawn twice.
    return (
      <div style={{ position: 'absolute', left: left + outer.inset, top: top + outer.inset, opacity: screenOpacity }}>
        <div style={{ width: screen.w, height: screen.h, borderRadius: screen.r, overflow: 'hidden' }}>{video}</div>
      </div>
    );
  }

  return (
    <div style={{ position: 'absolute', left, top, opacity, transform: `translate(${x}px, ${y}px) scale(${scale})` }}>
      {watch ? <WatchShell device={clip.device}>{video}</WatchShell> : <PhoneShell device={clip.device}>{video}</PhoneShell>}
    </div>
  );
};
