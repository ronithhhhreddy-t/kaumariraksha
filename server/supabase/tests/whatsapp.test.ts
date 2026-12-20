// WhatsApp Cloud API adapter (functions/_shared/whatsapp.ts) against a FAKE Graph API — no Meta account, no
// token, no real numbers. These prove the adapter's rules, not that any WhatsApp message reached anyone.
import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { mapWaStatus, parseWaStatuses, verifyWaSignature, waConfig, waSend, waSignature, waVerifyHandshake, type WaConfig, type WaMessage } from '../functions/_shared/whatsapp.ts';

const TEST_TO = '+15550001234'; // fictional, only ever sent to the fake API below
const CFG: WaConfig = { token: 'test-token', phoneNumberId: '100000000000001', version: 'v99.0', templates: { emergency: 'sos_alert', invitation: 'contact_invite' }, testRecipients: new Set([TEST_TO]) };
const MSG: WaMessage = { to: TEST_TO, purpose: 'emergency', lang: 'te', params: ['Demo Woman', 'https://mother001.test/#/track/abc'], optedIn: true };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function fake(r: Response | Error) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); if (r instanceof Error) throw r; return r.clone(); }) as unknown as typeof fetch;
  return { f, calls };
}
const metaError = (code: number, status = 400) => reply({ error: { message: 'x', type: 'OAuthException', code, fbtrace_id: 'T' } }, status);

describe('WhatsApp adapter: send (fake Graph API)', () => {
  it('accepted: template message to the right endpoint with Bearer token; state is accepted, not delivered', async () => {
    const { f, calls } = fake(reply({ messaging_product: 'whatsapp', contacts: [{ input: '15550001234', wa_id: '15550001234' }], messages: [{ id: 'wamid.TEST1', message_status: 'accepted' }] }));
    const out = await waSend(CFG, MSG, f);
    expect(out).toMatchObject({ state: 'accepted_by_provider', ref: 'wamid.TEST1', retry: false });
    expect(calls[0].url).toBe('https://graph.facebook.com/v99.0/100000000000001/messages');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer test-token');
    const b = JSON.parse(String(calls[0].init.body));
    expect(b).toMatchObject({ messaging_product: 'whatsapp', to: '15550001234', type: 'template', template: { name: 'sos_alert', language: { code: 'te' } } });
    expect(b.template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual(MSG.params);
  });
  it('invalid / empty recipient → failed before any request', async () => {
    const { f, calls } = fake(reply({}));
    expect(await waSend(CFG, { ...MSG, to: '12345' }, f)).toMatchObject({ state: 'failed', error: 'invalid recipient' });
    expect(await waSend(CFG, { ...MSG, to: '' }, f)).toMatchObject({ state: 'failed', error: 'empty recipient' });
    expect(calls).toHaveLength(0);
  });
  it('missing opt-in → unavailable, nothing sent', async () => {
    const { f, calls } = fake(reply({}));
    expect(await waSend(CFG, { ...MSG, optedIn: false }, f)).toMatchObject({ state: 'unavailable', error: 'recipient has not opted in to WhatsApp alerts' });
    expect(calls).toHaveLength(0);
  });
  it('template unavailable: none configured → unavailable; Meta says 132001 → failed (permanent)', async () => {
    const { f, calls } = fake(metaError(132001));
    expect(await waSend(CFG, { ...MSG, purpose: 'journey_checkin' }, f)).toMatchObject({ state: 'unavailable', error: 'no approved template configured for journey_checkin' });
    expect(calls).toHaveLength(0);
    expect(await waSend(CFG, MSG, f)).toMatchObject({ state: 'failed', retry: false, error: 'whatsapp 132001: template does not exist in this language' });
  });
  it('invalid token (190, HTTP 401) → failed, not retried', async () => {
    const { f } = fake(metaError(190, 401));
    expect(await waSend(CFG, MSG, f)).toMatchObject({ state: 'failed', retry: false, error: 'whatsapp 190: access token invalid or expired' });
  });
  it('rate limited (130429) or 5xx → queued_server, retryable', async () => {
    expect(await waSend(CFG, MSG, fake(metaError(130429)).f)).toMatchObject({ state: 'queued_server', retry: true });
    expect(await waSend(CFG, MSG, fake(reply({}, 502)).f)).toMatchObject({ state: 'queued_server', retry: true });
  });
  it('undeliverable recipient (131026) → failed with the reason', async () => {
    expect(await waSend(CFG, MSG, fake(metaError(131026)).f)).toMatchObject({ state: 'failed', error: 'whatsapp 131026: recipient cannot receive WhatsApp messages' });
  });
  it('timeout → submitted (outcome unknown)', async () => {
    const e = new Error('t'); e.name = 'TimeoutError';
    expect(await waSend(CFG, MSG, fake(e).f)).toMatchObject({ state: 'submitted', retry: true, error: 'provider timeout' });
  });
  it('test mode by default: only listed numbers; fictional demo numbers never; "*" lifts the limit', async () => {
    const env = (o: Record<string, string>) => (k: string) => o[k];
    const base = { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_GRAPH_VERSION: 'v99.0' };
    expect(waConfig(env(base))!.testRecipients!.size).toBe(0);
    expect(waConfig(env({ ...base, WHATSAPP_TEST_RECIPIENTS: '*' }))!.testRecipients).toBeNull();
    expect(waConfig(env({ ...base, WHATSAPP_GRAPH_VERSION: 'latest' }))).toBeNull(); // version must be explicit
    expect(waConfig(env({ WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_GRAPH_VERSION: 'v99.0' }))).toBeNull();
    const { f, calls } = fake(reply({ messages: [{ id: 'w' }] }));
    expect(await waSend(CFG, { ...MSG, to: '+15550009999' }, f)).toMatchObject({ state: 'unavailable', error: 'test mode: recipient not on the test list' });
    expect(await waSend({ ...CFG, testRecipients: null }, { ...MSG, to: '+915555501001' }, f)).toMatchObject({ state: 'unavailable', error: 'fictional test number: not sent' });
    expect(await waSend(null, MSG, f)).toMatchObject({ state: 'unavailable', error: 'WhatsApp not configured' });
    expect(calls).toHaveLength(0);
  });
});

describe('WhatsApp webhook', () => {
  const payload = (statuses: unknown[]) => ({ object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', statuses } }] }] });
  it('signature: matches an independent HMAC-SHA256 of the raw body; tampering, wrong secret or missing header fail', async () => {
    const raw = JSON.stringify(payload([{ id: 'wamid.TEST1', status: 'delivered', timestamp: '1', recipient_id: '15550001234' }]));
    const expected = 'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
    expect(await waSignature('app-secret', raw)).toBe(expected);
    expect(await verifyWaSignature('app-secret', raw, expected)).toBe(true);
    expect(await verifyWaSignature('app-secret', raw.replace('delivered', 'failed'), expected)).toBe(false);
    expect(await verifyWaSignature('other', raw, expected)).toBe(false);
    expect(await verifyWaSignature('app-secret', raw, null)).toBe(false);
    expect(await verifyWaSignature('app-secret', raw, expected.slice(7))).toBe(false); // no "sha256=" prefix
  });
  it('handshake echoes the challenge only for the right verify token', () => {
    const q = (t: string) => new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '1158201444' });
    expect(waVerifyHandshake(q('vt-123'), 'vt-123')).toBe('1158201444');
    expect(waVerifyHandshake(q('wrong!'), 'vt-123')).toBeNull();
    expect(waVerifyHandshake(q('vt-123'), undefined)).toBeNull();
  });
  it('statuses: sent → accepted, delivered/read → delivered, failed carries the error code; user messages ignored', () => {
    const s = parseWaStatuses({ entry: [{ changes: [{ value: { messages: [{ from: '1', text: { body: 'private' } }], statuses: [
      { id: 'wamid.A', status: 'sent', timestamp: '10' }, { id: 'wamid.A', status: 'delivered', timestamp: '11' },
      { id: 'wamid.A', status: 'read', timestamp: '12' }, { id: 'wamid.B', status: 'failed', timestamp: '13', errors: [{ code: 131026 }] }] } }] }] });
    expect(s.map((x) => x.state)).toEqual(['accepted_by_provider', 'delivered', 'delivered', 'failed']);
    expect(s[3].error).toBe('131026');
    expect(mapWaStatus('deleted')).toBe('submitted');
    expect(JSON.stringify(s)).not.toContain('private');
  });
  it('a duplicate webhook yields the same event ids (the database ignores the repeat)', () => {
    const body = payload([{ id: 'wamid.A', status: 'delivered', timestamp: '11' }]);
    expect(parseWaStatuses(body)[0].eventId).toBe(parseWaStatuses(JSON.parse(JSON.stringify(body)))[0].eventId);
    expect(parseWaStatuses({})).toEqual([]);
    expect(parseWaStatuses(null)).toEqual([]);
  });
});
