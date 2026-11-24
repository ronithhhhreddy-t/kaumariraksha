# Security model

- **RLS everywhere** (server/supabase/migrations/0002_rbac.sql): district scope, MFA (aal2) required for admin
  data, analysts see only the k-anonymous view. UI checks are convenience only.
- **Audit log**: insert-only, hash-chained (trigger), `audit_verify()` returns the first broken row. Viewing
  personal data needs a reason; CSV exports are audited and protected against CSV injection.
- **Two-person rule**: helplines / emergency numbers need two approvers besides the requester; other
  safety-critical edits need one; enforced in `approve_change()` and the portal.
- **Content-pack signing — key ceremony**: Ed25519 key generated offline by two key holders, stored as an
  Edge Function secret (`PACK_SIGNING_KEY_B64`) and in two sealed offline backups; the public key ships in the
  apps under a `key_id`. Rotation: add the new public key in an app release, sign with the new key, retire the
  old key one release later. Demo builds use a clearly labelled demo key.
- **Portal headers**: strict CSP in production builds, HSTS, `frame-ancestors 'none'` / X-Frame-Options DENY,
  Referrer-Policy no-referrer (set by the static host).
- **Phone**: AES-256-GCM at rest, Keychain device key, PIN hashes only (PBKDF2-SHA-256 250k), throttling,
  duress PIN never locks out, biometrics never open the vault, auto-lock 60 s, panic close (face-down).
- **Retention**: incident location trails deleted 30 days after an incident closes (`purge_old_trails`, pg_cron).
- Known open items: OWASP ASVS L2 review, dependency audit (vitest / tinypool dev-only advisories), pen test.
