// Scans build outputs (APK, IPA/.app, JS bundles, web dist) for secrets. Prints file names and WHICH secret matched,
// never a value. Two checks:
//   1. every value of a secret-named key in the local env files (service role, secret key, demo password, relay
//      inbox secret, provider tokens…), searched as UTF-8 and UTF-16LE (Hermes stores non-ASCII strings that way);
//   2. token shapes that must never ship: sb_secret_, a JWT whose role is service_role, Twilio auth/SID, Meta EAA…
//      tokens, private key blocks, and the Quick Login marker when --production is given.
//   node --experimental-strip-types scripts/scan-secrets.ts [--production] <file-or-dir>...
// APK/IPA/zip files are unpacked to a temp folder first. Exit 1 if anything is found.
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILES = ['server/supabase/.env.local', 'apps/mobile/.env.local', 'apps/web/.env.local', 'apps/web/.env.staging.local', 'apps/admin/.env.local'];
const SECRET_KEY = /(SECRET|SERVICE_ROLE|PASSWORD|TOKEN|AUTH_TOKEN|PRIVATE|APP_SECRET|API_KEY_SECRET)/; // not *_PUBLISHABLE_*/PUBLIC_*

export function secretValues(): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  for (const f of ENV_FILES) {
    const p = join(root, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (!m || !SECRET_KEY.test(m[1]) || /PUBLIC|PUBLISHABLE/.test(m[1])) continue;
      const v = m[2].replace(/^["']|["']$/g, '');
      if (v.length >= 8) out.push({ name: `${f}:${m[1]}`, value: v });
    }
  }
  return out;
}

export const PATTERNS: [string, RegExp][] = [
  ['Supabase secret key (sb_secret_)', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['Twilio auth token / API secret', /\bTWILIO_(AUTH_TOKEN|API_SECRET)\s*[=:]\s*["']?[0-9a-f]{32}/],
  ['Twilio account SID', /\bAC[0-9a-f]{32}\b/],
  ['Meta / WhatsApp access token', /(?<![A-Za-z0-9+/])EAA[A-Za-z0-9]{60,}(?![A-Za-z0-9+/=])/], // not inside a base64 blob
  ['private key block', /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];

function serviceRoleJwt(text: string): boolean {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try { if (/"role"\s*:\s*"service_role"/.test(Buffer.from(m[1], 'base64url').toString())) return true; } catch { /* not a JWT */ }
  }
  return false;
}

export function scanBuffer(buf: Buffer, secrets: { name: string; value: string }[], production: boolean): string[] {
  const hits: string[] = [];
  const latin = buf.toString('latin1');
  for (const s of secrets) {
    if (buf.includes(Buffer.from(s.value, 'utf8')) || buf.includes(Buffer.from(s.value, 'utf16le'))) hits.push(`value of ${s.name}`);
  }
  for (const [name, re] of PATTERNS) if (re.test(latin)) hits.push(name);
  if (serviceRoleJwt(latin)) hits.push('JWT with role service_role');
  if (production && /"quickLogin"\s*:\s*\{|MOTHER_DEMO_PASSWORD|demo\.owner@mother001\.test/.test(latin)) hits.push('Quick Login / test account marker in a production build');
  return hits;
}

function files(p: string): string[] {
  const st = statSync(p);
  if (st.isFile()) return [p];
  return readdirSync(p).flatMap((n) => files(join(p, n)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const production = args.includes('--production');
  const targets = args.filter((a) => !a.startsWith('--'));
  const secrets = secretValues();
  let found = 0, scanned = 0;
  for (const t of targets) {
    let dir = t, tmp: string | null = null;
    if (/\.(apk|ipa|aab|zip)$/.test(t)) { tmp = mkdtempSync(join(tmpdir(), 'scan-')); execFileSync('unzip', ['-qq', '-o', t, '-d', tmp]); dir = tmp; }
    for (const f of files(dir)) {
      if (statSync(f).size > 200 * 1048576) continue;
      scanned++;
      const hits = scanBuffer(readFileSync(f), secrets, production);
      if (hits.length) { found += hits.length; console.log(`FOUND in ${tmp ? `${t} → ${f.slice(tmp.length + 1)}` : f}: ${hits.join('; ')}`); }
    }
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`${scanned} files scanned, ${secrets.length} local secret values checked, ${found} finding(s)${production ? ', production rules on' : ''}`);
  process.exit(found ? 1 : 0);
}
