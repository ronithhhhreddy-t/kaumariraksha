# MOTHER:001 — demo film (3:15 full version)

A 1920 × 1080, 60 fps film built entirely in code: a stylised 3D world (three.js) for the story, a 2D layer for
headlines, captions and app screens, and an original synthesised score. No video editor and no downloaded models.

- **Full film (all 49 features, 3:15):** `out/MOTHER001_full_film.mp4`
- **Short cut (90 s):** `out/MOTHER001_film_90s.mp4` (made before the full version; re-rendering it needs the earlier 90-second scene list)
- **Story:** Sravani walks home at night. The film shows voice SOS, the false-alarm filter, Walk With Me, the safety
  score, the escalation ladder with the AI incident summary, zero-signal mode and the everyday features, then ends at home.

## Files

| File | What it does |
|---|---|
| `config/film.json` | Scene list with start and end times, and music hit points |
| `composition/world.js` | The 3D world: Sravani, the follower, Amma, the ghat road, city street, living room and home, plus every camera shot |
| `composition/film.js` | The 2D layer and the timeline. `FILM.renderAt(t)` draws one full frame |
| `audio/score.py` | The music, synthesised with `audio/synth.py`: one mood per scene (from `moods` in the config). Writes `build/score.wav` |
| `capture/capture.mjs` | Takes phone-size screenshots of the real app pages into `assets/ui/` |
| `render/` | Headless Chrome driver, H.264/AAC encoder and MP4 muxer (reused from the EDITH film) |
| `lib/` | three.js r185 (MIT licence) |

## Commands (run from `film/`)

```bash
python audio/score.py                         # 1. music  -> build/score.wav
node render/render.mjs stills 5,26,52         # 2. check a few frames -> build/stills/
node render/render.mjs video --out out/MOTHER001_full_film.mp4   # 3. full film
```

Needs Node 22+, Google Chrome, and Python with numpy and scipy.

## Changing things

- **Texts and captions:** each scene is a function in `composition/film.js` (`S.voice`, `S.walk`, ...).
- **Timing:** change the scene times in `config/film.json`, then re-run the score and the render.
- **Voice-over:** record narration over the finished MP4, or send it to Claude to mix under the music.

All names, places and numbers on screen (Sravani K., the incident summary, the safety score) are demo data.
