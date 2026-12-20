// SMS provider adapter (functions/_shared/messaging.ts) against a FAKE HTTP layer — no real provider, no real
// numbers. These prove the adapter's rules; they are not evidence that any SMS reached a phone.
import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  E164, TWILIO_MAGIC, idempotencyKey, isSyntheticNumber, mapTwilioStatus, nextAttemptAt, nextState, segments, sendSms, smsProvider,
  twilioConfig, twilioSend, twilioSignature, validateMessage, verifyTwilio, EXPIRY_MS, MAX_ATTEMPTS, type TwilioConfig,
} from '../functions/_shared/messaging.ts';
import { serverSmsText } from '../functions/_shared/logic.ts';

type Call = { url: string; init: RequestInit };
function fakeFetch(...replies: (Response | Error)[]) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (r instanceof Error) throw r;
    return r.clone();
  }) as unknown as typeof fetch;
  return { f, calls };
}
const ok = (body: unknown, status = 201) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const env = (o: Record<string, string>) => (k: string) => o[k];
const CFG: TwilioConfig = { accountSid: 'ACtest0000000000000000000000000000', user: 'ACtest0000000000000000000000000000', secret: 'test-token', from: '+15005550006', statusCallback: 'https://example.test/functions/v1/sms-status', testOnly: true };
const MAGIC_OK = '+15005550006';

describe('SMS adapter: validation', () => {
  it('valid / invalid / empty recipient', () => {
    expect(validateMessage({ to: '+919876500000', body: 'hi' })).toBeNull();
    expect(validateMessage({ to: '', body: 'hi' })).toBe('empty recipient');
    expect(validateMessage({ to: '  ', body: 'hi' })).toBe('empty recipient');
    expect(validateMessage({ to: '9876500000', body: 'hi' })).toBe('invalid recipient');
    expect(validateMessage({ to: '+0123', body: 'hi' })).toBe('invalid recipient');
    expect(E164.test('+15005550006')).toBe(true);
  });
  it('empty and too-long messages are refused', () => {
    expect(validateMessage({ to: MAGIC_OK, body: '' })).toBe('empty message');
    expect(validateMessage({ to: MAGIC_OK, body: '   ' })).toBe('empty message');
    expect(validateMessage({ to: MAGIC_OK, body: 'x'.repeat(1601) })).toBe('message too long');
    expect(validateMessage({ to: MAGIC_OK, body: 'x'.repeat(1600) })).toBeNull();
  });
  it('segments: English GSM-7, Telugu and Hindi UCS-2, long messages split', () => {
    expect(segments('Help me. My location: https://x.test/#/track/abc')).toMatchObject({ encoding: 'GSM-7', count: 1 });
    expect(segments('x'.repeat(161))).toMatchObject({ encoding: 'GSM-7', count: 2 });
    expect(segments('€'.repeat(80))).toMatchObject({ encoding: 'GSM-7', units: 160, count: 1 }); // extension chars cost 2
    expect(segments('నాకు సహాయం కావాలి')).toMatchObject({ encoding: 'UCS-2', count: 1 });
    expect(segments('मुझे मदद चाहिए '.repeat(5))).toMatchObject({ encoding: 'UCS-2', count: 2 });
  });
  it('the emergency text carries the location link and stays one or two segments', () => {
    const t = serverSmsText('Demo Woman', 'https://mother001.test/#/track/AbCdEfGhIjKlMnOpQrStUvWx', false);
    expect(t).toContain('https://mother001.test/#/track/AbCdEfGhIjKlMnOpQrStUvWx');
    expect(segments(t).count).toBeLessThanOrEqual(2);
  });
});

describe('SMS adapter: safety guards', () => {
  it('no provider configured → unavailable (the phone keeps its own SMS fallback), nothing sent', async () => {
    expect(smsProvider(env({}))).toBeNull();
    expect(await sendSms(null, MAGIC_OK, 'hi')).toMatchObject({ state: 'unavailable', attempts: 0 });
  });
  it('fictional demo numbers never reach a provider', async () => {
    const { f, calls } = fakeFetch(ok({ sid: 'SM1', status: 'queued' }));
    expect(isSyntheticNumber('+915555501001')).toBe(true);
    const p = smsProvider(env({ TWILIO_ACCOUNT_SID: CFG.accountSid, TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: MAGIC_OK, SMS_TEST_ONLY: 'false' }))!;
    expect(await sendSms(p, '+915555501001', 'hi', f)).toMatchObject({ state: 'unavailable' });
    expect(calls).toHaveLength(0);
  });
  it('test mode is the default and blocks every real number; Twilio magic numbers pass', async () => {
    expect(twilioConfig(env({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: MAGIC_OK }))!.testOnly).toBe(true);
    const { f, calls } = fakeFetch(ok({ sid: 'SM1', status: 'queued' }));
    expect(await twilioSend(CFG, '+919876500000', 'hi', f)).toMatchObject({ state: 'unavailable', error: 'test mode: real numbers are blocked' });
    expect(calls).toHaveLength(0);
    expect(TWILIO_MAGIC.has(MAGIC_OK)).toBe(true);
  });
  it('config needs a sender (From or Messaging Service) and a secret', () => {
    expect(twilioConfig(env({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' }))).toBeNull();
    expect(twilioConfig(env({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_FROM: MAGIC_OK }))).toBeNull();
    expect(twilioConfig(env({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_API_KEY_SID: 'SK1', TWILIO_API_KEY_SECRET: 's', TWILIO_MESSAGING_SERVICE_SID: 'MG1' }))).toMatchObject({ user: 'SK1', messagingServiceSid: 'MG1' });
  });
});

describe('SMS adapter: Twilio REST (fake HTTP)', () => {
  it('accepted: correct endpoint, form body, Basic auth, status callback; state is NOT delivered', async () => {
    const { f, calls } = fakeFetch(ok({ sid: 'SM123', status: 'queued' }));
    const out = await twilioSend(CFG, MAGIC_OK, 'నాకు సహాయం కావాలి', f);
    expect(out).toMatchObject({ state: 'accepted_by_provider', ref: 'SM123', httpStatus: 201, retry: false });
    expect(calls[0].url).toBe(`https://api.twilio.com/2010-04-01/Accounts/${CFG.accountSid}/Messages.json`);
    const form = new URLSearchParams(String(calls[0].init.body));
    expect(form.get('To')).toBe(MAGIC_OK);
    expect(form.get('Body')).toBe('నాకు సహాయం కావాలి');
    expect(form.get('StatusCallback')).toBe(CFG.statusCallback);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from(`${CFG.user}:${CFG.secret}`).toString('base64')}`);
  });
  it('provider rejection (invalid number, 400) → failed, not retried', async () => {
    const { f, calls } = fakeFetch(ok({ code: 21211, message: "The 'To' number is not a valid phone number." }, 400));
    const out = await sendSms({ name: 'twilio', send: (to, b, ff) => twilioSend(CFG, to, b, ff) }, MAGIC_OK, 'hi', f);
    expect(out).toMatchObject({ state: 'failed', error: 'twilio 21211', retry: false, attempts: 1 });
    expect(calls).toHaveLength(1);
  });
  it('bad credentials (401) → failed, not retried', async () => {
    const { f } = fakeFetch(ok({ code: 20003, message: 'Authenticate' }, 401));
    expect(await twilioSend(CFG, MAGIC_OK, 'hi', f)).toMatchObject({ state: 'failed', retry: false });
  });
  it('503 then 201 → one quick retry inside the call, then accepted', async () => {
    const { f, calls } = fakeFetch(ok({}, 503), ok({ sid: 'SM9', status: 'queued' }));
    const out = await sendSms({ name: 'twilio', send: (to, b, ff) => twilioSend(CFG, to, b, ff) }, MAGIC_OK, 'hi', f);
    expect(out).toMatchObject({ state: 'accepted_by_provider', ref: 'SM9', attempts: 2 });
    expect(calls).toHaveLength(2);
  });
  it('429 twice → queued_server (retryable), never "sent"', async () => {
    const { f } = fakeFetch(ok({}, 429), ok({}, 429));
    const out = await sendSms({ name: 'twilio', send: (to, b, ff) => twilioSend(CFG, to, b, ff) }, MAGIC_OK, 'hi', f);
    expect(out).toMatchObject({ state: 'queued_server', retry: true, attempts: 2 });
  });
  it('timeout → "submitted" (outcome unknown) and NOT re-posted in the same call', async () => {
    const e = new Error('timed out'); e.name = 'TimeoutError';
    const { f, calls } = fakeFetch(e);
    const out = await sendSms({ name: 'twilio', send: (to, b, ff) => twilioSend(CFG, to, b, ff) }, MAGIC_OK, 'hi', f);
    expect(out).toMatchObject({ state: 'submitted', error: 'provider timeout', attempts: 1 });
    expect(calls).toHaveLength(1);
  });
  it('status mapping: only "delivered" is delivered', () => {
    for (const s of ['queued', 'accepted', 'sending', 'sent', 'scheduled']) expect(mapTwilioStatus(s)).toBe('accepted_by_provider');
    for (const s of ['failed', 'undelivered', 'canceled']) expect(mapTwilioStatus(s)).toBe('failed');
    expect(mapTwilioStatus('delivered')).toBe('delivered');
    expect(mapTwilioStatus(undefined)).toBe('submitted');
  });
});

describe('SMS adapter: callbacks, duplicates, retries, expiry', () => {
  it('X-Twilio-Signature matches an independent HMAC-SHA1; tampering or a wrong token fails', async () => {
    const url = 'https://example.test/functions/v1/sms-status';
    const params = { MessageSid: 'SM123', MessageStatus: 'delivered', AccountSid: CFG.accountSid, To: MAGIC_OK };
    const expected = createHmac('sha1', 'tok').update(url + Object.keys(params).sort().map((k) => k + params[k as keyof typeof params]).join('')).digest('base64');
    expect(await twilioSignature('tok', url, params)).toBe(expected);
    expect(await verifyTwilio('tok', url, params, expected)).toBe(true);
    expect(await verifyTwilio('tok', url, { ...params, MessageStatus: 'failed' }, expected)).toBe(false);
    expect(await verifyTwilio('other', url, params, expected)).toBe(false);
    expect(await verifyTwilio('tok', url, params, null)).toBe(false);
  });
  it('late / duplicate / out-of-order callbacks never move a message backwards or out of a final state', () => {
    expect(nextState('accepted_by_provider', 'delivered')).toBe('delivered');
    expect(nextState('delivered', 'accepted_by_provider')).toBe('delivered'); // late "sent" after "delivered"
    expect(nextState('delivered', 'failed')).toBe('delivered');
    expect(nextState('failed', 'delivered')).toBe('failed');
    expect(nextState('submitted', 'submitted')).toBe('submitted');
    expect(nextState('queued_server', 'accepted_by_provider')).toBe('accepted_by_provider');
  });
  it('duplicate prevention: same SOS + recipient = same key; another contact or another SOS = another key', async () => {
    const a = await idempotencyKey({ channel: 'sms', purpose: 'emergency', scope: 'inc-1', to: MAGIC_OK });
    expect(await idempotencyKey({ channel: 'sms', purpose: 'emergency', scope: 'inc-1', to: MAGIC_OK })).toBe(a);
    expect(await idempotencyKey({ channel: 'sms', purpose: 'emergency', scope: 'inc-1', to: '+15005550009' })).not.toBe(a);
    expect(await idempotencyKey({ channel: 'sms', purpose: 'emergency', scope: 'inc-2', to: MAGIC_OK })).not.toBe(a);
    expect(await idempotencyKey({ channel: 'whatsapp', purpose: 'emergency', scope: 'inc-1', to: MAGIC_OK })).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
  it('retry budget and expiry: no attempt after the limit or after the message is stale', () => {
    const now = 1_000_000;
    expect(nextAttemptAt(1, now, now + EXPIRY_MS.emergency)).toBe(now + 1_500);
    expect(nextAttemptAt(MAX_ATTEMPTS, now, now + EXPIRY_MS.emergency)).toBeNull();
    expect(nextAttemptAt(2, now, now + 10_000)).toBeNull(); // 30 s backoff would land after expiry
    expect(EXPIRY_MS.otp).toBeLessThan(EXPIRY_MS.emergency);
  });
});
