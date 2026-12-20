# Performance audit

_16 Dec 2026. Measured on a **laptop** (Apple M5, Node v22.23.5) through vitest, not on a phone. Phone numbers
will be slower; treat these as relative, not as device performance._

## Measured

| What | Result |
|---|---|
| `@mother/core` first import | 605 ms (includes corpus + model weights) |
| Sakhi search index build | 53 ms, 163 chunks |
| Sakhi reply, 100 mixed en/te/hi queries | p50 2.5 ms · p95 6.2 ms · max 24.6 ms |
| Relay: seal SOS packet (X25519 + AES-GCM + Ed25519) | 5.2 ms |
| Relay: relay-side checks (`relayAccept`) | 3.1 ms |
| Relay: server open + verify | 5.9 ms |
| Relay packet size | 424 bytes (limit 512) |
| Web build: Sakhi chunk | 657 kB (359 kB gzip), loaded only when the Sakhi route opens (`routes.js` dynamic import) |

## Not measured

iPhone / Android cold start, memory, battery drain of Safe Mode listening and Walk With Me, frame rate of the
onboarding animations, Watch. These need a physical device with Instruments / Android Profiler.

## Observations

- Sakhi is well inside an interactive budget even with a 10× phone slowdown (~60 ms p95).
- The 605 ms core import is paid once at app start on a laptop; on a low-end Android it may be several seconds.
  Candidate fix: lazy-load the Sakhi corpus and model weights on first use. **Not done** — measure on a device first.
- The web Sakhi chunk is large because the corpus is bundled for offline use. Splitting by language would cut
  about two thirds for a single-language user. Not done.
