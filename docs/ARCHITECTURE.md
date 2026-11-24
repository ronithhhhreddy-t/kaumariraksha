# MOTHER:001 — Architecture (v3)

```
apps/
  web/       Vite PWA (47 routes) — live-tracking page, lost-child finder, full demo. Uses packages/core.
  mobile/    Expo SDK 58 + React Native 0.88 + Expo Router (TypeScript)
    app/                 routes: onboarding, disguise, countdown, checkin, sos (form sheet), settings,
                         (tabs)/shield|map|mother|yojana|sakhi — each tab a native stack
    src/                 ui kit, theme, state (encrypted store), sos (engine, safe mode), platform (location)
    modules/mother-native  local Expo module (Swift): WatchConnectivity, SoundAnalysis + MotherKWS +
                         Speech (Safe Mode), CommonCrypto PBKDF2
    targets/watch        SwiftUI watchOS app (+ WatchCore), targets/watch-widget complications
  admin/     React + TS + Vite admin portal (demo data layer, Supabase-ready)
packages/
  core/      pure TS: fusion, safety score, scam rules, voice match, PINs, crypto (noble), SMS, ladder,
             arrival, reminders, agent (planner + coordinator), Sakhi (RAG), models (runtime + weights),
             content packs (Ed25519), i18n, data packs. 126 unit tests. test-vectors/ for Swift.
  ui-tokens/ colours, gradients, type, radii, springs — CSS, React Native and generated Theme.swift
ml/          kws/ (Create ML, synthetic TTS data), text/ (scam, danger, intent), sakhi-llm/ (LoRA, not run)
server/      supabase/ migrations + RLS + pgTAP tests + edge functions; routing/ (OSRM notes)
docs/        this file, LIMITATIONS, TEST_REPORT, RUN_IOS_AND_WATCH, MODEL_CARDS, DATA_CARDS, WATCH_*, SECURITY
```

## The SOS path (one decision point)
```
trigger (hold · voice · code word · sound fusion · shake · fall · watch · duress PIN · arrival timer)
   │  sensors and models only produce SIGNALS
   ▼
packages/core/agent  ── createIncident → countdown (automatic) or active (manual)
   │  buildPlan(env): location interval, recording, backend, SMS / composer, call, BLE relay, compass,
   │  watch, voice — each step with a reason; deterministic, unit tested
   ▼
reduce(incident, event) → { incident, effects }        ← TICK · TOOL_RESULT · ENV · ACK · CANCEL · RESUME
   │  the LLM may only send LLM_TEXT (summary wording); every other event from origin "llm" is rejected
   ▼
apps/mobile/src/sos/engine.ts performs effects with iOS APIs and reports TOOL_RESULT
   │  state persisted after every step → survives app kill (RESUME)
   ▼
watch (sos.status) · server (optional) · contacts
```

## Phone ↔ watch
See WATCH_PROTOCOL.md. Live `sendMessage` with ack, `transferUserInfo` as guaranteed backup, application
context for settings / PIN hash records. The phone de-duplicates by message id (one incident only).

## Data at rest
iPhone: one AES-256-GCM document (`mother-state.enc`), 32-byte device key in the Keychain
(`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). Vault notes: key derived from the normal PIN (PBKDF2-SHA-256, 250,000
rounds, CommonCrypto natively, byte-identical to the JS/WebCrypto versions — tested). Evidence chunks: separate
key, SHA-256 per chunk. Watch: JSON with complete file protection; only PIN hash records, never PINs.

## Content packs
Admin builds JSON per type + manifest with item hashes → automated checks → Ed25519 signature (Edge Function,
key ceremony). Apps verify signature + hashes, refuse downgrades unless it's a signed rollback.

## Why these choices
- Pure-TS core with tests: one implementation for web, iPhone and admin; Swift port checked by shared vectors.
- noble crypto in JS + native PBKDF2: portable, audited, same bytes everywhere.
- Linear text models with a shared featurizer: tiny (≈ 450 KB total), no native ML runtime, no train/serve skew.
- Apple SoundAnalysis + Create ML for audio on iOS / watchOS: on-device, no extra runtime.
