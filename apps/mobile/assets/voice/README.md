# App voice lines

Studio recordings of the app's fixed spoken lines, made once with ElevenLabs (`eleven_v4`, one take per line)
and bundled in the app. Nothing is generated or sent anywhere at runtime. Played by `src/audio/prompts.ts`.
Sakhi's live answers are not recordings: she speaks them with the most natural iPhone voice installed
(`src/sakhi/voice.ts`).

ElevenLabs flow: `kHhAKCAAvs4S0dUNvEbM` ("Kaumari Raksha – in-app voice (iPhone)"), made 7 Dec 2026.

## Voices

| Role | English | Telugu | Hindi |
|---|---|---|---|
| App (SOS, check-in, setup) | Phalguni – Indian Female Narrator `L3byiSo8keRhAPMA93vd` | Rajeswari `AqBNQX7ItW5ju3GJKjEX` | Usha – Composed and Reassuring `0ZjDCKQAZkSKq2ixUh7h` |
| Fake caller ("Amma") | Devika – Warm Hindi Narrator `MaJjkQJkKTqVB1XVQopL` | Sudha-Devarakonda `AfGQOwNTk8JotVVaad3o` | Devika `MaJjkQJkKTqVB1XVQopL` |

Phalguni is also the narrator of the demo video.

## Lines

Words in square brackets are delivery tags for the model; they are not spoken.

| File | Where | Text | Generation |
|---|---|---|---|
| help-called-en | SOS starts (not silent SOS) | [firmly] Emergency alert. Help is being called, and your live location is being shared with your trusted contacts. | PJEyx76tTnvPwNhiKH2T |
| help-called-te | 〃 | [firmly] అత్యవసర హెచ్చరిక. సహాయం కోసం కాల్ చేస్తున్నాం, మీ లైవ్ లొకేషన్ మీ నమ్మకమైన వారికి పంపుతున్నాం. | cv4UBQIQQ27BK8wd8EDg |
| help-called-hi | 〃 | [firmly] आपातकालीन अलर्ट। मदद बुलाई जा रही है, और आपकी लाइव लोकेशन आपके भरोसेमंद लोगों को भेजी जा रही है। | ji0rGPXQ0wPGczhAOdXR |
| are-you-ok-en | "Are you okay?" check-in | [warmly] Are you okay? Tap once if you're safe, or tap twice if you need help. | tmrcLAoxVxwdmoXtnwbq |
| are-you-ok-te | 〃 | [warmly] మీరు బాగున్నారా? సురక్షితంగా ఉంటే ఒకసారి నొక్కండి, సహాయం కావాలంటే రెండుసార్లు నొక్కండి. | AboBXJmO2xBHJdCwl70X |
| are-you-ok-hi | 〃 | [warmly] क्या आप ठीक हैं? सुरक्षित हैं तो एक बार टैप करें, मदद चाहिए तो दो बार टैप करें। | JDCoH2DQCIKoVHn1gZeF |
| sending-location-en | agent `speak` effect (spare) | Sending your location now. | Gm50CO2jsSwKSNOAfVaZ |
| sending-location-te | 〃 | మీ లొకేషన్ ఇప్పుడు పంపుతున్నాం. | rpbfp1GpHlDYeFbkqVOp |
| sending-location-hi | 〃 | आपकी लोकेशन अभी भेजी जा रही है। | 9CTodwUyrQFJFolaOejg |
| fake-caller-en | Fake Call, after Accept | [worried] Hello? Where are you? [pause] It's getting really late… [pause] Okay, okay. Just come home now, I'm waiting for you. [softly] Call me when you leave. | DBKNoeMFWo8NPLoF2vdI |
| fake-caller-te | 〃 | [worried] హలో? ఎక్కడున్నావ్? [pause] చాలా లేట్ అయింది… [pause] సరే, సరే. వెంటనే ఇంటికి రా, నేను ఎదురుచూస్తున్నా. [softly] బయలుదేరగానే ఫోన్ చెయ్. | dawxRCVP5ZHAu96nfK4f |
| fake-caller-hi | 〃 | [worried] हैलो? कहाँ हो तुम? [pause] बहुत देर हो गई है… [pause] अच्छा, अच्छा। बस अभी घर आ जाओ, मैं इंतज़ार कर रही हूँ। [softly] निकलते ही फ़ोन करना। | a4O2fACETorr2KswEyTw |
| lang-en | Setup → language, speaker button | [warmly] Hello! I'll speak to you in English. | CZvCxgmWYYRtDabkK6Ah |
| lang-te | 〃 | [warmly] నమస్కారం! నేను మీతో తెలుగులో మాట్లాడతాను. | uLef8f20sr1zW1UM2u9Q |
| lang-hi | 〃 | [warmly] नमस्ते! मैं आपसे हिन्दी में बात करूँगी। | yCb1YGDkImaZbID0uLjr |
| intro-protect-en | **Retired v7, not bundled** (said "works even with no signal", which overclaims; the app now reads the card text with the on-device voice) — was: Setup → intro card "Protect" | Protect. Hold the button for SOS. A second PIN sends a silent SOS, and it works even with no signal. | WUnNg4Fv55s05s6zAK75 |
| intro-protect-te | 〃 | రక్షణ. ఎస్‌ఓఎస్ కోసం బటన్‌ని నొక్కి ఉంచండి. రెండో పిన్‌తో నిశ్శబ్ద ఎస్‌ఓఎస్ పంపవచ్చు, సిగ్నల్ లేకున్నా పనిచేస్తుంది. | gJXbhYn0DUS7O9jncpsx |
| intro-protect-hi | 〃 | सुरक्षा। एसओएस के लिए बटन दबाकर रखें। दूसरे पिन से साइलेंट एसओएस जाता है, और यह बिना सिग्नल के भी काम करता है। | gqMbeCQF9zCYo3ULOjrX |
| intro-travel-en | Setup → intro card "Travel safe" | Travel safe. Walk With Me, safer routes, help nearby, and a fake call when you need a way out. | K04tfzvZcw7csNkLgvAg |
| intro-travel-te | 〃 | సురక్షిత ప్రయాణం. నాతో నడువు, సురక్షిత మార్గాలు, దగ్గరలో సహాయం, బయటపడాలంటే నకిలీ కాల్. | 0wEZksX9xxvwo49tUVCA |
| intro-travel-hi | 〃 | सुरक्षित सफ़र। मेरे साथ चलो, सुरक्षित रास्ते, पास में मदद, और निकलना हो तो नकली कॉल। | jFbJ2jxp2WJGL8Tvk7w1 |
| intro-empower-en | Setup → intro card "Empower" | Empower. Know your legal rights, check for scams, and scan for trackers, with Sakhi right on your phone. | TucVtiAJ3i0Lc6PivmG7 |
| intro-empower-te | 〃 | సాధికారత. మీ చట్టపరమైన హక్కులు, మోసాల తనిఖీ, ట్రాకర్ స్కాన్, మీ ఫోన్‌లోనే సఖి. | V4LvoOnnqtash5RBpoWe |
| intro-empower-hi | 〃 | सशक्तिकरण। अपने कानूनी अधिकार जानें, धोखे की जाँच करें, ट्रैकर स्कैन करें, और सखी आपके फ़ोन पर ही है। | QqNaI80Y3NyOTN0VhNA7 |

`siren.m4a` is not speech and was not changed.

## Changing a line

Change the words here and on screen together. Generate only that line again (same voice, `eleven_v4`, one take),
download the mp3, then convert it the same way as the others: trim silence, two-pass loudnorm to −16 LUFS /
−1.5 dBTP, mono AAC 96 kb/s, 44.1 kHz. The fake-caller lines also get a phone-line band (high-pass 220 Hz,
low-pass 3.8 kHz) so they sound like a call. With ffmpeg:

```bash
ffmpeg -i in.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,areverse,loudnorm=I=-16:TP=-1.5:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 96k -movflags +faststart out.m4a
```

(For exact levels run loudnorm twice: first with `print_format=json`, then with the measured values and
`linear=true`.)
