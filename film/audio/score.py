"""MOTHER:001 film score. Original sound design synthesised with audio/synth.py; no samples.
Each scene in config/film.json has a mood; the score lays music for that mood under the scene, adds a whoosh at every
cut and an accent at every hit time. Writes build/score.wav.

    python audio/score.py
"""
import json
from pathlib import Path

import numpy as np

from synth import (SR, Mix, bass, bell, blip, clap, drone, hat, impact, kick, lp, note, pad, pluck, riser, rng,
                   shimmer, swish, thud, tt, whoosh)

ROOT = Path(__file__).resolve().parents[1]
CFG = json.loads((ROOT / "config/film.json").read_text())
DUR = CFG["duration"]
mix = Mix(DUR)

BPM = 110
BEAT = 60 / BPM
CHORDS = {"Dm": ["D3", "F3", "A3"], "Bb": ["A#2", "D3", "F3"], "F": ["F3", "A3", "C4"], "C": ["C3", "E3", "G3"], "D": ["D3", "F#3", "A3"], "G": ["G2", "B2", "D3"], "Am": ["A2", "C3", "E3"]}
ROOTS = {"Dm": "D2", "Bb": "A#1", "F": "F2", "C": "C2", "D": "D2", "G": "G1", "Am": "A1"}
ARP = {"F": ["F4", "A4", "C5", "A4"], "C": ["E4", "G4", "C5", "G4"], "Dm": ["D4", "F4", "A4", "F4"], "Bb": ["D4", "F4", "A#4", "F4"], "G": ["D4", "G4", "B4", "G4"], "D": ["D4", "F#4", "A4", "F#4"], "Am": ["C4", "E4", "A4", "E4"]}


def chords(a, b, prog, beats=4, gain=0.2, bright=1500, with_bass=True, arp=0.0):
    t, i = a, 0
    while t < b - 0.05:
        c = prog[i % len(prog)]
        d = min(beats * BEAT, b - t)
        mix.place(pad([note(x) for x in CHORDS[c]], d, attack=0.25, release=0.6, bright=bright), t, gain, 0, 0.35)
        if with_bass:
            mix.place(bass(note(ROOTS[c]), d * 0.95), t, 0.4, 0, 0.05)
        if arp:
            for j in range(int(d / (BEAT / 2))):
                mix.place(pluck(note(ARP[c][j % 4]), 0.3), t + j * BEAT / 2, arp, 0.35 * (-1) ** j, 0.3)
        t += beats * BEAT
        i += 1


def drums(a, b, k=1.0, hats=True, claps=False):
    for i in range(int((b - a) / BEAT)):
        t = a + i * BEAT
        mix.place(kick(1.0), t, 0.7 * k, 0, 0.05)
        if hats:
            mix.place(hat(0.6), t + BEAT / 2, 0.22 * k, 0.3 * (-1) ** i, 0.1)
        if claps and i % 2 == 1:
            mix.place(clap(1.0), t, 0.3 * k, 0, 0.2)


def wind(a, b, gain=0.12):
    n = int((b - a) * SR)
    w = lp(rng.standard_normal(n), 420, 2) * (0.6 + 0.4 * np.sin(2 * np.pi * tt(n) / 6.0))
    mix.place(w * np.minimum(1, np.minimum(tt(n), (b - a) - tt(n)) / 1.5), a, gain, 0, 0.3)


def night(a, b):
    mix.place(drone(note("D2"), b - a + 0.5), a, 0.5, 0, 0.3)
    wind(a, b, 0.2)
    mix.place(pad([note("D3"), note("F3"), note("A3")], b - a, attack=2.0, release=1.2, bright=900), a + 0.2, 0.16, 0, 0.5)
    for i, n in enumerate(["A4", "F4", "D4", "E4", "A4"]):
        if a + 1.6 + i * 1.7 < b - 0.5:
            mix.place(bell(note(n), decay=2.2), a + 1.6 + i * 1.7, 0.07, -0.3 + 0.15 * i, 0.6)


def tension(a, b):
    mix.place(pad([note("A#2"), note("D3"), note("F3")], b - a, attack=1.0, bright=1100), a, 0.2, 0, 0.4)
    for i in range(int((b - a - 0.3) / 0.9)):
        mix.place(thud(1.0), a + 0.3 + i * 0.9, 0.45, 0, 0.05)
        mix.place(thud(0.6), a + 0.52 + i * 0.9, 0.3, 0, 0.05)


def title(a, b):
    mix.place_end(riser(1.6, 1.0), a, 0.3)
    mix.place(impact(1.0, 1.2), a, 0.6, 0, 0.4)
    mix.place(shimmer(1.2, note("A5")), a + 0.7, 0.22, 0, 0.5)
    chords(a, b, ["F", "C"], beats=6, gain=0.2)
    for i, n in enumerate(["F4", "A4", "C5", "F5"]):
        mix.place(pluck(note(n), 0.5), a + 1.1 + i * 0.22, 0.2, -0.4 + i * 0.25, 0.4)


def pulse(a, b):
    chords(a, b, ["Dm", "Bb", "F", "C"], gain=0.16)
    drums(a, b, 0.9, hats=True)


def quiet(a, b):
    chords(a, a + 6.0, ["F", "C", "Dm", "Bb"], gain=0.14, bright=1200)
    for i in range(int(6.0 / BEAT)):
        mix.place(hat(0.5), a + i * BEAT + BEAT / 2, 0.14, 0.3, 0.1)
    mix.place(drone(note("D2"), b - a - 5.5), a + 6.0, 0.4, 0, 0.3)


def bright(a, b):
    chords(a, b, ["F", "C", "Dm", "Bb"], gain=0.15, bright=2200, arp=0.1)
    drums(a, b, 0.6, hats=True, claps=True)


def mid(a, b):
    chords(a, b, ["Dm", "Bb", "Dm", "C"], gain=0.15)
    drums(a, b, 0.55, hats=True)


def warm(a, b):
    chords(a, b, ["F", "Am", "Bb", "C"], beats=4, gain=0.17, bright=1700, arp=0.09)
    for i in range(int((b - a) / BEAT)):
        mix.place(hat(0.4), a + i * BEAT + BEAT / 2, 0.12, 0.3 * (-1) ** i, 0.1)


def end(a, b):
    mix.place(pad([note(x) for x in CHORDS["D"]], 3.5, attack=0.8, bright=1600), a, 0.24, 0, 0.5)
    mix.place(bass(note("D2"), 3.5), a, 0.35)
    mix.place(shimmer(1.2, note("F#5")), a + 1.4, 0.18, 0.2, 0.5)
    mix.place(pad([note("G2"), note("B3"), note("D4"), note("F#4")], b - a - 3.0, attack=0.5, bright=1800), a + 3.0, 0.24, 0, 0.6)
    mix.place(bell(note("D5"), decay=3.0), a + 3.6, 0.14, 0, 0.6)
    mix.place(bell(note("A5"), decay=3.0), a + 3.75, 0.1, 0.3, 0.6)


MOODS = {"night": night, "tension": tension, "title": title, "pulse": pulse, "quiet": quiet, "bright": bright, "mid": mid, "warm": warm, "end": end}
for name, a, b in CFG["scenes"]:
    MOODS[CFG["moods"][name]](a, b)
    if a > 0:
        mix.place_end(whoosh(0.45, 300, 5000, (-0.5, 0.5)), a + 0.05, 0.18)
for i, t in enumerate(CFG["hits"]):
    mix.place(impact(1.0, 1.1) if i % 2 == 0 else shimmer(0.9, note("D6")), t, 0.55 if i % 2 == 0 else 0.22, 0, 0.4)

rms = mix.render(ROOT / "build/score.wav", fade_out=1.5)
print(f"build/score.wav  {DUR:.0f} s  RMS {rms:.1f} dBFS")
