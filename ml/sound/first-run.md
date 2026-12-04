# Sound decision evaluation — FIRST RUN (26 Nov 2026, before any tuning; never overwritten)

> **Simulated classifier outputs, not microphone audio.** This checks the decision logic (stages 3–6) on 20 scene types with seeded noise. It says nothing about how well the on-device classifiers hear real screams; that needs the licensed dataset in `DATASET_PLAN.md`.

Held-out seeds (200 runs per scene, not used while choosing thresholds):

| Logic | Any alert (sensitivity) | Countdown (sensitivity) | Missed events | Countdown precision | False countdowns | False check-ins |
|---|---|---|---|---|---|---|
| v4 pipeline | 97.4 % | 12.5 % | 41 | 100.0 % | 0.0 % | 15.1 % |
| v3 fusion only | 74.9 % | 62.4 % | 402 | 72.0 % | 16.2 % | 0.0 % |

Simulated noisy evening (98 non-distress sound events in one hour): **v4 0 countdowns + 16 check-ins** vs v3 9 countdowns + 0 check-ins.

## Per scene (held-out): ignore / check-in / countdown

| Scene | Gold | v4 | v3 |
|---|---|---|---|
| scream_struggle_night — close scream + phone jolted, at night | distress | 0 / 0 / 200 | 0 / 0 / 200 |
| scream_far_quiet_room — distant scream, phone on a table, evening | distress | 0 / 200 / 0 | 0 / 0 / 200 |
| scream_plus_keyword — "Bachao!" + scream, daytime | distress | 5 / 195 / 0 | 200 / 0 / 0 |
| dv_glass_shout_home — shouting + glass breaking at home | distress | 0 / 200 / 0 | 0 / 200 / 0 |
| gunshot_like_night — single loud bang at night, no festival | distress | 36 / 164 / 0 | 200 / 0 / 0 |
| struggle_impacts_shout — thuds + shouting, phone moving | distress | 0 / 200 / 0 | 2 / 0 / 198 |
| fall_scream — scream then fall and no movement | distress | 0 / 200 / 0 | 0 / 0 / 200 |
| scream_crowd_market — scream in a noisy market, running | distress | 0 / 200 / 0 | 0 / 0 / 200 |
| tv_scream_room — TV in the room plays a scream | not | 126 / 74 / 0 | 200 / 0 / 0 |
| phone_video_scream — she watches a video on this phone | not | 200 / 0 / 0 | 200 / 0 / 0 |
| laptop_speaker_scream — laptop speaker, horror trailer | not | 141 / 59 / 0 | 129 / 0 / 71 |
| movie_repeated — film with many similar screams | not | 45 / 155 / 0 | 200 / 0 / 0 |
| comedy_scene — comedy: scream + laughter | not | 185 / 15 / 0 | 82 / 0 / 118 |
| kids_playing — children shouting while playing, daytime | not | 200 / 0 / 0 | 200 / 0 / 0 |
| joking_shout — friend shouts as a joke, transcript says "just kidding" | not | 140 / 60 / 0 | 0 / 0 / 200 |
| crowd_noise — bus stand crowd | not | 200 / 0 / 0 | 200 / 0 / 0 |
| music_loud — loud music at a function | not | 200 / 0 / 0 | 200 / 0 / 0 |
| festival_crackers — Diwali crackers, festival mode on | not | 200 / 0 / 0 | 200 / 0 / 0 |
| siren_passing — ambulance siren passing | not | 200 / 0 / 0 | 200 / 0 / 0 |
| pressure_cooker — cooker whistle misread as a scream | not | 200 / 0 / 0 | 200 / 0 / 0 |

A check-in that gets no answer becomes the countdown, so a "check-in" on a real distress scene is slower, not lost.
