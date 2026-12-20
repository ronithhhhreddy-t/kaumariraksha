# Supabase encrypted evidence storage report

_16 Dec 2026 · uncommitted · migration `0014_evidence_storage.sql` **applied to staging** · no real recording was
uploaded (the live test uses a synthetic 2.5 MB random file and deletes it)._

## Design

- Recordings are encrypted **on the phone** before upload. Format `aes-256-gcm/chunked-v1`: a key per file (derived
  from her secret and the file hash, so a restarted upload reuses it), 1 MB chunks, nonce = 8 zero bytes plus the chunk
  index, AAD = `id|index|count`. The manifest is a SHA-256 over the chunk hashes.
- The file key is wrapped to a device public key: X25519 → HKDF-SHA256 (info `mother001 evidence wrap v1`) → AES-GCM.
  Her own wrap has no expiry. A share to a trusted contact requires an **active** contact as recipient and an expiry of
  at most 30 days, and can be revoked.
- Bucket `sos-evidence`: **private**, 9 MB per object, `application/octet-stream` only. Path
  `<owner>/<evidence id>/c000001`. Upload refuses overwrite (no update policy) and refuses more chunks after `complete`.
- **No staff or admin read path.** Database administrators with service-role access can see ciphertext and metadata,
  but not the content, because the keys are only on her devices. A private bucket alone would not protect against
  privileged backend access; the encryption is what does.
- Audit: database triggers write `upload_started`, `upload_completed`, `download`, `share` and `revoke`. Apps cannot write or
  forge audit rows.
- The phone (Vault → recording → "Back up encrypted copy") decrypts the local vault file, re-encrypts with the format
  above, resumes from the chunks the server already has, and shows progress or failure in en/te/hi.

## Status

| Feature | Category |
|---|---|
| Encryption format, key wrap, dedupe HMAC, resumable chunk upload (core) | **Implemented and tested** (7 unit tests) |
| Bucket, tables, RLS, storage policies, audit, `evidence_open` | **Implemented and tested** (24 local checks) and **live on staging** (7 live tests) |
| Phone backup UI and upload | **Implemented but not fully verified**: compiles; the iOS staging build with it is in the build matrix; no recording was backed up from the simulator UI |
| Contact downloads and decrypts a shared file in the app | **Not implemented** (database and core support it; no viewer screen yet) |
| Police receiving evidence | **Not implemented**. Nothing claims it. |

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node / vitest | Mac | encrypt → decrypt round trip; tampered, reordered or truncated chunks, another evidence id, wrong key; key wrap; dedupe value; same id + key on resume | exact bytes; every bad case fails to decrypt | as expected | Pass | `packages/core/tests/evidence.test.ts` |
| 16 Dec 2026 | same | Mac | upload with progress, then a second run; flaky network; dead network then resume | second run uploads nothing; flaky retried; dead stops, then resumes with only missing chunks | as expected | Pass | same |
| 16 Dec 2026 | PGlite | Mac | private bucket; owner-only folder; odd names; no overwrite after complete; dedupe; foreign incident refused | as named | 24/24 | Pass | `server/supabase/tests/rls_06_evidence_storage.sql` |
| 16 Dec 2026 | PGlite | Mac | share without expiry / to a stranger refused; contact sees nothing before a share; revoke; super admin sees no content path | as named | pass | Pass | same |
| 16 Dec 2026 | Staging | — | bucket is private; plain-text MIME refused | as named | as expected | Pass | `server/supabase/live/evidence.test.ts` |
| 16 Dec 2026 | Staging | — | synthetic 2.5 MB file: interrupted upload, resume, complete | all chunks once | as expected | Pass | same |
| 16 Dec 2026 | Staging | — | dedupe; no overwrite; owner downloads + decrypts | as named | as expected | Pass | same |
| 16 Dec 2026 | Staging | — | share to active contact → contact opens; revoke → refused; stranger → nothing | as named | as expected | Pass | same |
| 16 Dec 2026 | Staging | — | audit trail written by the database | 5 actions in order | as expected | Pass | same |

Re-run on 16 Dec 2026 at the end of this pass: live suite **68/68** (including evidence 7/7), DB suite 177/177.

## Notes

- Live-test cleanup marks the synthetic item `deleted` and removes its objects using the service-role key in a local
  test (the same disclosure as in `QUICK_LOGIN_E2E_TEST_REPORT.md`).
- Retention and automatic deletion of evidence are not configured. Set a policy before production.
