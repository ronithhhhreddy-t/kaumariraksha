// Quick Login must not exist in a store build: the test password and staging ref reach the app only through
// app.config.ts when the build is made with MOTHER_BUILD=staging.
import { describe, it, expect, afterEach } from 'vitest';
import appConfig from '../app.config';

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });
const build = () => appConfig({ config: {} } as never).extra as { quickLogin: unknown };

describe('Quick Login build gate', () => {
  it('a normal (store) build carries no test credentials, even if the env file has them', () => {
    process.env.MOTHER_DEMO_PASSWORD = 'a-test-password-1234';
    process.env.MOTHER_STAGING_PROJECT_REF = 'abcdefghijklmnopqrst';
    delete process.env.MOTHER_BUILD;
    expect(build().quickLogin).toBeNull();
    process.env.MOTHER_BUILD = 'production';
    expect(build().quickLogin).toBeNull();
  });
  it('a staging build carries them', () => {
    process.env.MOTHER_BUILD = 'staging';
    process.env.MOTHER_DEMO_PASSWORD = 'a-test-password-1234';
    process.env.MOTHER_STAGING_PROJECT_REF = 'abcdefghijklmnopqrst';
    const q = build().quickLogin as { personas: { staff?: boolean }[] };
    expect(q).toMatchObject({ password: 'a-test-password-1234', stagingRef: 'abcdefghijklmnopqrst' });
    expect(q.personas.length).toBeGreaterThan(0); // the persona list ships only here, never in the shared bundle
    expect(q.personas.some((p: { staff?: boolean }) => p.staff)).toBe(false);
  });
});
