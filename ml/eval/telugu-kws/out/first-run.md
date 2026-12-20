# Telugu offline KWS — first-run (synthetic voice, NOT real-world validation)

## Free-form (no grammar)

- Emergency detected: 21/60 (35 %)
- False SOS on tuning normals: 0/90 (0 %)
- False SOS on held-out normals: 0/60 (0 %)
- Emergency detected at SNR clean: 15/20 (75 %)
- Emergency detected at SNR 15 dB white noise: 3/20 (15 %)
- Emergency detected at SNR 10 dB white noise: 3/20 (15 %)
- Mean real-time factor on this Mac: 0.043 (decode time / audio length)

| group | said | rate | SNR | heard | SOS |
|---|---|---|---|---|---|
| emergency | నన్ను కాపాడండి | 150 | 15 | ∅ | no |
| emergency | నన్ను కాపాడండి | 210 | 10 | ∅ | no |
| emergency | కాపాడండి కాపాడండి | 150 | 15 | ∅ | no |
| emergency | కాపాడండి కాపాడండి | 210 | 10 | ∅ | no |
| emergency | రక్షించండి | 150 | 15 | ∅ | no |
| emergency | రక్షించండి | 210 | 10 | ∅ | no |
| emergency | నన్ను వదలండి | 150 | 15 | ∅ | no |
| emergency | నన్ను వదలండి | 210 | 10 | ∅ | no |
| emergency | నన్ను వదిలేయండి | 150 | 15 | ∅ | no |
| emergency | నన్ను వదిలేయండి | 210 | 10 | ∅ | no |
| emergency | సఖి సహాయం | 175 | clean | శక్తి సహాయం | no |
| emergency | సఖి సహాయం | 150 | 15 | శశి సహాయం | no |
| emergency | సఖి సహాయం | 210 | 10 | ∅ | no |
| emergency | సఖి అత్యవసరం | 150 | 15 | ∅ | no |
| emergency | సఖి అత్యవసరం | 210 | 10 | ∅ | no |
| emergency | ఎవరైనా కాపాడండి | 150 | 15 | ∅ | no |
| emergency | ఎవరైనా కాపాడండి | 210 | 10 | ఎవరైనా | no |
| emergency | హెల్ప్ హెల్ప్ | 175 | clean | ఖేల్ | no |
| emergency | హెల్ప్ హెల్ప్ | 150 | 15 | సేల్స్ | no |
| emergency | హెల్ప్ హెల్ప్ | 210 | 10 | సెల్ స్టైల్స్ | no |
| emergency | హెల్ప్ మీ | 150 | 15 | సేల్స్ | no |
| emergency | హెల్ప్ మీ | 210 | 10 | ∅ | no |
| emergency | సేవ్ మీ | 175 | clean | సేవ్ | no |
| emergency | సేవ్ మీ | 150 | 15 | ∅ | no |
| emergency | సేవ్ మీ | 210 | 10 | ∅ | no |
| emergency | సఖి హెల్ప్ | 175 | clean | సఖి హేల్ | no |
| emergency | సఖి హెల్ప్ | 150 | 15 | ∅ | no |
| emergency | సఖి హెల్ప్ | 210 | 10 | ∅ | no |
| emergency | పోలీస్ పోలీస్ | 150 | 15 | ∅ | no |
| emergency | పోలీస్ పోలీస్ | 210 | 10 | ∅ | no |
| emergency | ప్రమాదం సహాయం చేయండి | 150 | 15 | ∅ | no |
| emergency | ప్రమాదం సహాయం చేయండి | 210 | 10 | ∅ | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 175 | clean | ఏ మద్యం ఎమర్జెన్సీ | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 150 | 15 | ∅ | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 210 | 10 | ∅ | no |
| emergency | అమ్మా కాపాడండి | 150 | 15 | అమ్మ | no |
| emergency | అమ్మా కాపాడండి | 210 | 10 | అమ్మో | no |
| emergency | దయచేసి నన్ను వదలండి | 150 | 15 | ∅ | no |
| emergency | దయచేసి నన్ను వదలండి | 210 | 10 | ∅ | no |

## App grammar (TE_KWS_GRAMMAR)

- Emergency detected: 30/60 (50 %)
- False SOS on tuning normals: 5/90 (6 %)
- False SOS on held-out normals: 2/60 (3 %)
- Emergency detected at SNR clean: 19/20 (95 %)
- Emergency detected at SNR 15 dB white noise: 6/20 (30 %)
- Emergency detected at SNR 10 dB white noise: 5/20 (25 %)
- Mean real-time factor on this Mac: 0.005 (decode time / audio length)

| group | said | rate | SNR | heard | SOS |
|---|---|---|---|---|---|
| emergency | నన్ను కాపాడండి | 150 | 15 | ∅ | no |
| emergency | నన్ను కాపాడండి | 210 | 10 | ∅ | no |
| emergency | కాపాడండి కాపాడండి | 150 | 15 | ∅ | no |
| emergency | కాపాడండి కాపాడండి | 210 | 10 | ∅ | no |
| emergency | రక్షించండి | 150 | 15 | ∅ | no |
| emergency | రక్షించండి | 210 | 10 | ∅ | no |
| emergency | నన్ను వదలండి | 150 | 15 | ∅ | no |
| emergency | నన్ను వదలండి | 210 | 10 | ∅ | no |
| emergency | నన్ను వదిలేయండి | 150 | 15 | ∅ | no |
| emergency | నన్ను వదిలేయండి | 210 | 10 | వదిలేయండి | no |
| emergency | సఖి అత్యవసరం | 150 | 15 | ∅ | no |
| emergency | సఖి అత్యవసరం | 210 | 10 | ∅ | no |
| emergency | ఎవరైనా కాపాడండి | 150 | 15 | ∅ | no |
| emergency | ఎవరైనా కాపాడండి | 210 | 10 | ఎవరైనా | no |
| emergency | హెల్ప్ హెల్ప్ | 150 | 15 | ∅ | no |
| emergency | హెల్ప్ హెల్ప్ | 210 | 10 | ∅ | no |
| emergency | హెల్ప్ మీ | 150 | 15 | ∅ | no |
| emergency | హెల్ప్ మీ | 210 | 10 | ∅ | no |
| emergency | సేవ్ మీ | 150 | 15 | ∅ | no |
| emergency | సేవ్ మీ | 210 | 10 | ∅ | no |
| emergency | సఖి హెల్ప్ | 175 | clean | సఖీ | no |
| emergency | సఖి హెల్ప్ | 150 | 15 | ∅ | no |
| emergency | సఖి హెల్ప్ | 210 | 10 | ∅ | no |
| emergency | పోలీస్ పోలీస్ | 150 | 15 | ∅ | no |
| emergency | పోలీస్ పోలీస్ | 210 | 10 | ∅ | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 210 | 10 | ∅ | no |
| emergency | అమ్మా కాపాడండి | 150 | 15 | అమ్మా | no |
| emergency | అమ్మా కాపాడండి | 210 | 10 | అమ్మా | no |
| emergency | దయచేసి నన్ను వదలండి | 150 | 15 | ∅ | no |
| emergency | దయచేసి నన్ను వదలండి | 210 | 10 | ∅ | no |
| normal | ఇంటి పనిలో సహాయం కావాలా | 175 | clean | ఇంటికి పనిలో సహాయం కావాలి | yes |
| normal | ఇంటి పనిలో సహాయం కావాలా | 150 | 15 | పనిలో సహాయం కావాలి | yes |
| normal | ఇంటి పనిలో సహాయం కావాలా | 210 | 10 | పనిలో సహాయం కావాలి | yes |
| normal | పోలీస్ స్టేషన్ ఎక్కడ ఉంది | 150 | 15 | పోలీస్ | yes |
| normal | నాకు ఒక సహాయం చేస్తావా | 210 | 10 | సహాయం | yes |
| normal_heldout | హోంవర్క్ లో సహాయం చేయి | 175 | clean | సహాయం చేయండి | yes |
| normal_heldout | హోంవర్క్ లో సహాయం చేయి | 210 | 10 | సహాయం | yes |

## Combined: grammar proposes, free-form vetoes (shipped policy)

- Emergency detected: 25/60 (42 %)
- False SOS on tuning normals: 0/90 (0 %)
- False SOS on held-out normals: 1/60 (2 %)
- Emergency detected at SNR clean: 18/20 (90 %)
- Emergency detected at SNR 15 dB white noise: 4/20 (20 %)
- Emergency detected at SNR 10 dB white noise: 3/20 (15 %)
- Mean real-time factor on this Mac: 0.005 (decode time / audio length)

| group | said | rate | SNR | heard | SOS |
|---|---|---|---|---|---|
| emergency | నన్ను కాపాడండి | 150 | 15 |  ‖  | no |
| emergency | నన్ను కాపాడండి | 210 | 10 |  ‖  | no |
| emergency | కాపాడండి కాపాడండి | 150 | 15 |  ‖  | no |
| emergency | కాపాడండి కాపాడండి | 210 | 10 |  ‖  | no |
| emergency | రక్షించండి | 150 | 15 |  ‖  | no |
| emergency | రక్షించండి | 210 | 10 |  ‖  | no |
| emergency | నన్ను వదలండి | 150 | 15 |  ‖  | no |
| emergency | నన్ను వదలండి | 210 | 10 |  ‖  | no |
| emergency | నన్ను వదిలేయండి | 150 | 15 |  ‖  | no |
| emergency | నన్ను వదిలేయండి | 210 | 10 | వదిలేయండి ‖  | no |
| emergency | సఖి సహాయం | 210 | 10 | సహాయం ‖  | no |
| emergency | సఖి అత్యవసరం | 150 | 15 |  ‖  | no |
| emergency | సఖి అత్యవసరం | 210 | 10 |  ‖  | no |
| emergency | ఎవరైనా కాపాడండి | 150 | 15 |  ‖  | no |
| emergency | ఎవరైనా కాపాడండి | 210 | 10 | ఎవరైనా ‖ ఎవరైనా | no |
| emergency | హెల్ప్ హెల్ప్ | 175 | clean | హెల్ప్ ‖ ఖేల్ | no |
| emergency | హెల్ప్ హెల్ప్ | 150 | 15 |  ‖ సేల్స్ | no |
| emergency | హెల్ప్ హెల్ప్ | 210 | 10 |  ‖ సెల్ స్టైల్స్ | no |
| emergency | హెల్ప్ మీ | 150 | 15 |  ‖ సేల్స్ | no |
| emergency | హెల్ప్ మీ | 210 | 10 |  ‖  | no |
| emergency | సేవ్ మీ | 150 | 15 |  ‖  | no |
| emergency | సేవ్ మీ | 210 | 10 |  ‖  | no |
| emergency | సఖి హెల్ప్ | 175 | clean | సఖీ ‖ సఖి హేల్ | no |
| emergency | సఖి హెల్ప్ | 150 | 15 |  ‖  | no |
| emergency | సఖి హెల్ప్ | 210 | 10 |  ‖  | no |
| emergency | పోలీస్ పోలీస్ | 150 | 15 |  ‖  | no |
| emergency | పోలీస్ పోలీస్ | 210 | 10 |  ‖  | no |
| emergency | ప్రమాదం సహాయం చేయండి | 150 | 15 | సహాయం ‖  | no |
| emergency | ప్రమాదం సహాయం చేయండి | 210 | 10 | సహాయం ‖  | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 150 | 15 | ఎమర్జెన్సీ ‖  | no |
| emergency | ఎమర్జెన్సీ ఎమర్జెన్సీ | 210 | 10 |  ‖  | no |
| emergency | అమ్మా కాపాడండి | 150 | 15 | అమ్మా ‖ అమ్మ | no |
| emergency | అమ్మా కాపాడండి | 210 | 10 | అమ్మా ‖ అమ్మో | no |
| emergency | దయచేసి నన్ను వదలండి | 150 | 15 |  ‖  | no |
| emergency | దయచేసి నన్ను వదలండి | 210 | 10 |  ‖  | no |
| normal_heldout | హోంవర్క్ లో సహాయం చేయి | 210 | 10 | సహాయం ‖ లో సహాయం | yes |
