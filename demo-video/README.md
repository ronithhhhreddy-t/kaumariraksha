# Kaumari Raksha demo video

`kaumari-raksha-demo.mp4` — 1920×1080, 30 fps, H.264 + AAC, −16 LUFS. The iOS app (iPhone 18 Pro Max + Apple Watch
Series 12) in full, the on-device AI, and the admin portal. Script and voiceover lines: [SCRIPT.md](SCRIPT.md).
Report from the recording session: [REPORT.md](REPORT.md).

```
demo-video/
  raw/        simulator recordings (c01_onboarding.mp4 … w01_watch.mp4) — not committed
  capture/    admin.mjs (sharp admin-portal stills) · contact-link.mjs (local-API demo link, unused in the final cut)
              rec.sh (start/stop a simulator recording) · fresh.sh (reinstall the Release app with the demo profile)
  studio/     Remotion project (copied from the app-demo-video skill template, restyled)
    src/brand.ts      wordmark, devices (iPhone + Apple Watch shells), logo
    src/theme.ts      Mulberry & Blush colours from packages/ui-tokens
    src/fonts.ts      Plus Jakarta Sans + Instrument Serif italic (the app's fonts)
    scripts/build-edit.mjs  THE EDIT: every cut, its length on screen, blur boxes, scene text
    src/segments.json the cuts taken from raw/ (written by build-edit.mjs)
    src/timeline.json scenes, clip timings, voiceover offsets, chimes (phone scenes written by build-edit.mjs)
    public/clips/     600-px proxies cut by scripts/proxies.mjs
    public/vo/        ElevenLabs voiceover lines v00–v16
    public/console-*.png  admin portal stills (3200×2000)
  work/       bundle, renders, contact sheets, audio stems — scratch
```

## Rebuild

Needs Node 22 (`export PATH="$HOME/.local/node/bin:$PATH"`), Xcode 27 simulators and Google Chrome.

1. Run the apps (only if re-recording). Build the Release app once, then `fresh.sh` reinstalls it with the demo
   profile (demo PINs 1234 / 9999) and grants permissions; extra arguments are passed to the app, e.g.
   `-motherOpen "/(tabs)/protect/walk"` or `-motherDisguise calc` (the disguise needs a second launch after the seed):

   ```bash
   cd <repo>/apps/mobile/ios && xcodebuild -workspace MOTHER001.xcworkspace -scheme MOTHER001 -configuration Release -destination 'platform=iOS Simulator,name=iPhone 18 Pro Max' -derivedDataPath build/dd build
   ```

   ```bash
   cd <repo>/demo-video && zsh capture/fresh.sh && zsh capture/rec.sh start 5DC9F695-E0E1-4633-8B14-649E13AB9521 c05_walk
   ```

   ```bash
   cd <repo> && VITE_ENV=demo VITE_SUPABASE_URL= npm run dev -w @mother/admin -- --port=5176
   ```

2. Admin stills (admin portal must be running on :5176):

   ```bash
   cd <repo> && node demo-video/capture/admin.mjs http://127.0.0.1:5176
   ```

3. Cut proxies and measure clips and voiceover:

   ```bash
   cd <repo>/demo-video/studio && npm install && node scripts/build-edit.mjs && node scripts/proxies.mjs && node scripts/durations.mjs
   ```

4. Preview and check stills:

   ```bash
   cd <repo>/demo-video/studio && npx remotion studio
   ```

5. Render and mix (about 4 + 1 minutes):

   ```bash
   cd <repo>/demo-video/studio && npx remotion render src/index.ts Demo ../work/video.mp4 --muted --codec=h264 --crf=17 && node scripts/mix.mjs ../work/video.mp4 ../kaumari-raksha-demo.mp4
   ```

6. Check loudness:

   ```bash
   cd <repo>/demo-video/studio && node_modules/ffmpeg-static/ffmpeg -i ../kaumari-raksha-demo.mp4 -af ebur128=peak=true -f null - 2>&1 | tail -12
   ```

## Voiceover

ElevenLabs flow `JindcEVrlj9mV9Z1Ni3G`, voice **Phalguni – Indian Female Narrator** (`L3byiSo8keRhAPMA93vd`), model
`eleven_v4`, one take per line (generation ids in `work/vo-ids.json`). To change a line, generate only that line again
and replace `studio/public/vo/vNN.mp3`, then re-run `scripts/durations.mjs` and adjust that scene's `dur`.

## Voices inside the app

The app's fixed spoken lines (SOS started, "Are you okay?", setup, the fake caller) are bundled ElevenLabs
recordings in `apps/mobile/assets/voice/` — see the README there for every line, voice and generation id. Sakhi's live
answers are spoken on the phone by the best installed iPhone voice. The demo video's soundtrack does not include the
app's own audio (simulator recordings are silent).

## Sound

Everything except the voice is synthesised in `scripts/mix.mjs` (nothing to license): a soft whoosh at each cut, a
bell on the title cards and success moments, a quiet pad that ducks under the voice, then a limiter and two-pass
loudnorm to −16 LUFS / −1.5 dBTP.
