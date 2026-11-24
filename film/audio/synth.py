"""Shared synthesis toolkit for the film scores: a stereo mixer with a reverb send, and instruments built from sines,
filtered noise, FM and sawtooth voices. No samples are used anywhere.

Used by audio/score60.py. (audio/score.py keeps its own inline copy so the full film's score stays bit-identical.)
"""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
rng = np.random.default_rng(60)


def db(x: float) -> float:
    return 10 ** (x / 20)


def note(name: str) -> float:
    names = {"C": -9, "C#": -8, "D": -7, "D#": -6, "E": -5, "F": -4, "F#": -3, "G": -2, "G#": -1, "A": 0, "A#": 1, "B": 2}
    pitch, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[pitch] + 12 * (octave - 4)) / 12)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, min(hi, SR / 2 - 200)], "band", fs=SR, output="sos"), x)


def tt(n):
    return np.arange(n) / SR


def env(n, a=0.005, d=None, r=0.05):
    """Attack then exponential decay (percussive), or attack / sustain / release when d is None."""
    t = tt(n)
    e = np.minimum(1.0, t / max(a, 1e-4))
    if d is not None:
        e *= np.exp(-t / d)
    else:
        rel = max(1, int(r * SR))
        e[-rel:] *= np.linspace(1, 0, rel) ** 2
    return e


def autopan(sig, p0, p1, curve=1.0):
    """Mono -> stereo with a pan that moves from p0 to p1 (-1 left .. 1 right) across the sound."""
    k = np.linspace(0, 1, sig.size) ** curve
    a = (p0 + (p1 - p0) * k + 1) * np.pi / 4
    return np.vstack([sig * np.cos(a), sig * np.sin(a)])


class Mix:
    def __init__(self, seconds: float):
        self.n = int(round(seconds * SR))
        self.dry = np.zeros((2, self.n))
        self.wet = np.zeros((2, self.n))

    def place(self, sig, t, gain=1.0, pan=0.0, send=0.25):
        """Add a mono or stereo signal at time t (s). pan -1..1 (constant power), send = reverb amount."""
        i = int(round(t * SR))
        if i >= self.n or gain == 0:
            return
        if sig.ndim == 1:
            a = (pan + 1) * np.pi / 4
            sig = np.vstack([sig * np.cos(a), sig * np.sin(a)])
        if i < 0:
            sig, i = sig[:, -i:], 0
        n = min(sig.shape[1], self.n - i)
        self.dry[:, i:i + n] += sig[:, :n] * gain
        self.wet[:, i:i + n] += sig[:, :n] * gain * send

    def place_end(self, sig, t_end, gain=1.0, pan=0.0, send=0.25):
        """Place a sound so that it ends (peaks, for swells) exactly at t_end."""
        self.place(sig, t_end - sig.shape[-1] / SR, gain, pan, send)

    def render(self, path: Path, fade_out=1.2, rms_target_db=None):
        ir = reverb_ir()
        rev = np.vstack([fftconvolve(self.wet[c], ir[c])[: self.n] for c in range(2)]) * 0.5
        mix = hp(self.dry + rev, 38, 2)
        fo = int(fade_out * SR)
        mix[:, -fo:] *= np.linspace(1, 0, fo) ** 1.5
        mix /= np.abs(mix).max()
        mix = compress(mix)
        mix = np.tanh(mix * 1.3) / 1.3
        mix *= db(-1.0) / np.abs(mix).max()
        rms = float(np.sqrt((mix ** 2).mean()))
        path.parent.mkdir(parents=True, exist_ok=True)
        pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
        with wave.open(str(path), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        return 20 * np.log10(rms)


def reverb_ir(seconds=2.2, predelay=0.02):
    n = int(seconds * SR)
    t = tt(n)
    ir = np.zeros((2, n + int(predelay * SR)))
    for c in range(2):
        tail = rng.standard_normal(n) * np.exp(-t / (seconds / 6.9))
        ir[c, int(predelay * SR):] = lp(tail, 6800 - 1800 * c)
    return ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True))


def compress(x, thresh_db=-20.0, ratio=2.4, makeup_db=5.0):
    """Stereo-linked compression so quiet passages still read at a normal level."""
    e = lp(np.abs(x).max(axis=0), 8.0, 1)
    lvl = 20 * np.log10(np.maximum(e, 1e-6))
    gain_db = -np.maximum(0.0, lvl - thresh_db) * (1 - 1 / ratio) + makeup_db
    return x * 10 ** (gain_db / 20)


# ------------------------------------------------------------------------------------------------ tonal instruments
def pad(freqs, dur, attack=0.6, release=1.4, bright=1800.0):
    n = int((dur + release) * SR)
    t = tt(n)
    out = np.zeros(n)
    for f in freqs:  # two detuned sawtooth voices per note, softened by a low-pass
        for det in (-0.003, 0.003):
            out += 2 * ((f * (1 + det) * t + rng.uniform(0, 1)) % 1.0) - 1
    out = lp(lp(out, bright, 2), bright * 1.4, 2) * 1.8
    e = np.minimum(1, t / attack) * np.where(t < dur, 1.0, np.clip(1 - (t - dur) / release, 0, 1) ** 2)
    out *= e / (len(freqs) * 6)
    return np.vstack([out, np.roll(out, int(0.012 * SR))])


def bass(f, dur, cutoff=520.0):
    """Short synth-bass note: sawtooth through a plucked low-pass, with a sine sub underneath."""
    n = int((dur + 0.08) * SR)
    t = tt(n)
    saw = 2 * ((f * t) % 1.0) - 1
    body = lp(saw, cutoff, 2) * 0.55 + np.sin(2 * np.pi * f * t) * 0.7
    e = np.minimum(1, t / 0.004) * np.exp(-t / (dur * 0.9)) * np.where(t < dur, 1, np.clip(1 - (t - dur) / 0.08, 0, 1))
    return body * e


def pluck(f, decay=0.4):
    n = int(decay * 5 * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) * np.exp(-t / (decay * 0.4)) + 0.08 * np.sin(2 * np.pi * 3.98 * f * t) * np.exp(-t / 0.08)
    click = lp(rng.standard_normal(n), 3500) * np.exp(-t / 0.004) * 0.15
    return (s * env(n, 0.002, decay) + click) * 0.6


def bell(f, decay=2.2, ratio=3.5, index=3.0):
    n = int(decay * 4 * SR)
    t = tt(n)
    idx = index * np.exp(-t / (decay * 0.35))
    return np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * ratio * t)) * env(n, 0.003, decay) * 0.5


def drone(f, dur, fade=2.0):
    n = int(dur * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t + 0.3) + 0.12 * np.sin(2 * np.pi * 3.01 * f * t)
    return s * np.minimum(1, t / fade) * np.minimum(1, (dur - t) / fade)


# ------------------------------------------------------------------------------------------------ drums
def kick(gain=1.0, tight=False):
    n = int(0.5 * SR)
    t = tt(n)
    f = 46 + 110 * np.exp(-t / 0.03)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.13 if tight else 0.19))
    s += bp(rng.standard_normal(n), 1500, 6000) * np.exp(-t / 0.003) * 0.35  # beater click
    return np.tanh(s * 1.6) * gain


def clap(gain=1.0):
    n = int(0.35 * SR)
    t = tt(n)
    noise = bp(rng.standard_normal(n), 900, 5200)
    e = np.zeros(n)
    for k, d in enumerate((0.0, 0.009, 0.018)):  # three quick bursts, then the room
        i = int(d * SR)
        e[i:] += np.exp(-(t[: n - i]) / (0.006 if k < 2 else 0.07)) * (0.8 if k < 2 else 1.0)
    return noise * e * 0.5 * gain


def hat(gain=1.0, decay=0.02):
    n = int(0.2 * SR)
    t = tt(n)
    return hp(rng.standard_normal(n), 7500, 2) * np.exp(-t / decay) * gain * 0.32


def tick(gain=1.0):
    n = int(0.03 * SR)
    t = tt(n)
    return bp(rng.standard_normal(n), 2200, 6500) * np.exp(-t / 0.004) * gain * 0.6


def wood(f=1500, gain=1.0):
    n = int(0.12 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * f * t) * 0.6 + bp(rng.standard_normal(n), f * 0.7, f * 1.6) * 0.4) * np.exp(-t / 0.018) * gain


def click(gain=1.0):
    n = int(0.04 * SR)
    t = tt(n)
    return (np.sin(2 * np.pi * 1900 * t) * np.exp(-t / 0.006) + bp(rng.standard_normal(n), 3000, 8000) * np.exp(-t / 0.002) * 0.3) * gain


def blip(f=2600, gain=1.0):  # short digital blip for the scan line
    n = int(0.05 * SR)
    t = tt(n)
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.012) * gain * 0.5


# ------------------------------------------------------------------------------------------------ sound design
def sweep_noise(dur, lo, hi, q=1.4, steps=28):
    """Band-passed noise whose centre moves from lo to hi (log), crossfaded in steps."""
    n, warm = int(dur * SR), 2400
    noise = rng.standard_normal(n + warm)  # output sample i is noise[i + warm]; the extra lead-in settles each filter
    out = np.zeros(n)
    for k in range(steps):
        a, b = k * n // steps, (k + 1) * n // steps
        c = lo * (hi / lo) ** (k / max(1, steps - 1))
        out[a:b] = bp(noise[a:b + warm], c / q, c * q)[-(b - a):]
    return out


def whoosh(dur=0.6, lo=300, hi=5000, pan=(0.0, 0.0), gain=1.0, shape=2.0):
    """Air movement: a sweeping band of noise with a swell that peaks at the middle, optionally travelling in stereo."""
    n = int(dur * SR)
    t = tt(n)
    w = sweep_noise(dur, lo, hi) * np.sin(np.pi * t / dur) ** shape * 0.6 * gain
    return autopan(w, *pan)


def impact(gain=1.0, size=1.0):
    """Layered hit: sub drop, a body thump, a bright crack and a short air tail."""
    n = int(2.4 * size * SR)
    t = tt(n)
    f = 32 + 60 * np.exp(-t / 0.18)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.65 * size))
    body = np.sin(2 * np.pi * np.cumsum(70 + 140 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.09) * 0.6
    crack = bp(rng.standard_normal(n), 1200, 9000) * np.exp(-t / 0.012) * 0.55
    air = hp(rng.standard_normal(n), 2500) * np.exp(-t / 0.35) * 0.08
    return np.tanh((sub + body + crack + air) * 1.3) * gain


def thud(gain=1.0):  # a smaller hit for bars landing
    n = int(0.6 * SR)
    t = tt(n)
    s = np.sin(2 * np.pi * np.cumsum(55 + 90 * np.exp(-t / 0.025)) / SR) * np.exp(-t / 0.12)
    return (s + bp(rng.standard_normal(n), 800, 4000) * np.exp(-t / 0.006) * 0.3) * gain


def reverse_swell(dur=1.0, f=None, gain=1.0):
    """A reversed cymbal-like swell (optionally with a reversed bell) that ends sharply."""
    n = int(dur * SR)
    t = tt(n)
    s = hp(rng.standard_normal(n), 3000) * np.exp(-t / (dur * 0.3)) * 0.5
    if f:
        b = bell(f, dur * 0.6)
        s[: min(n, b.size)] += b[: min(n, b.size)] * 0.8
    return s[::-1] * gain


def riser(dur=2.0, gain=1.0, f0=180.0, octaves=2.0):
    n = int(dur * SR)
    t = tt(n)
    tone = np.sin(2 * np.pi * np.cumsum(f0 * 2 ** (t / dur * octaves)) / SR)
    tone += 0.5 * np.sin(2 * np.pi * np.cumsum(f0 * 1.5 * 2 ** (t / dur * octaves)) / SR)
    noise = sweep_noise(dur, 300, 9000, q=1.6)
    return (noise * 0.9 + tone * 0.18) * (t / dur) ** 2.4 * gain


def zoom_through(dur=0.5, gain=1.0):
    """Doppler-like pass: a band sweeping high to low with a sub thump at the centre."""
    n = int(dur * SR)
    t = tt(n)
    w = sweep_noise(dur, 6000, 250, q=1.5) * np.sin(np.pi * t / dur) ** 1.5 * 0.7
    th = np.zeros(n)
    m = n // 2
    k = thud(0.8)[: n - m]
    th[m:m + k.size] = k
    return (w + th) * gain


def shimmer(dur=0.6, root=note("A5"), gain=1.0):
    """Rising cluster of bell partials for the iris reveal."""
    n = int((dur + 1.2) * SR)
    out = np.zeros(n)
    for k, r in enumerate((1.0, 1.25, 1.5, 2.0, 2.5)):
        b = bell(root * r, 1.0, ratio=2.0, index=1.2)
        i = int(k / 5 * dur * SR)
        out[i:i + b.size] += b[: n - i] * (0.6 - k * 0.06)
    return out * gain


def swish(gain=1.0, f=3500):
    n = int(0.12 * SR)
    t = tt(n)
    return bp(rng.standard_normal(n), f * 0.6, f * 1.8) * np.sin(np.pi * t / t[-1]) ** 2 * gain * 0.5
