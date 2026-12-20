import { describe, it, expect } from 'vitest';
import { REGISTRY, createToolRunner, validateInput, outcomeText, type AuditEvent, type RunContext } from '../src/sakhi/agentic.ts';
import { voiceReduce, initialVoice, MIN_CONFIDENCE, type VoiceCtx } from '../src/sakhi/voice-turns.ts';
import { decideWake, WAKE_PHRASES, REJECTED_STANDALONE } from '../src/sakhi/wake.ts';
import { assessSilence, DEFAULT_SILENCE_POLICY } from '../src/sakhi/journey-silence.ts';
import { createOrchestrator, parseReminderTime } from '../src/sakhi/orchestrator.ts';
import { createSakhi } from '../src/sakhi/brain.ts';

const NOW = Date.parse('2026-12-18T10:00:00Z');
const ctx = (over: Partial<RunContext> = {}): RunContext => ({ confirmation: 'none', online: true, granted: new Set(['location', 'contacts', 'files', 'notifications', 'account']), now: () => NOW, ...over });

describe('tool registry v7', () => {
  it('every tool declares schemas, class, confirmation, timeout and audit', () => {
    for (const d of Object.values(REGISTRY)) {
      expect(d.audit).toMatch(/^sakhi\.tool\./);
      expect(d.timeoutMs).toBeGreaterThan(0);
      expect(Object.keys(d.output).length).toBeGreaterThan(0);
      if (d.cls === 'irreversible') expect(d.confirmation).toBe('strong');
      if (d.cls === 'sensitive' || d.cls === 'reversible') expect(d.confirmation).not.toBe('none');
      if (d.cls !== 'read_only') expect(d.retries).toBe(0);
    }
    expect(REGISTRY.trigger_sos.executor).toBe('coordinator');
    expect(REGISTRY.submit_official_complaint.executor).toBe('not_connected');
  });
  it('validates phone numbers and rejects unknown arguments', () => {
    expect(validateInput('add_trusted_contact', { name: 'Amma', phone: '98480 22338' }).ok).toBe(true);
    expect(validateInput('add_trusted_contact', { name: 'Amma', phone: '12345' }).ok).toBe(false);
    expect(validateInput('get_trusted_contacts', { sql: 'drop table' }).ok).toBe(false);
    expect(validateInput('rm_rf', {}).ok).toBe(false);
  });
});

describe('tool runner', () => {
  const audit: AuditEvent[] = [];
  const store: { id: string; name: string; phone: string }[] = [];
  const runner = createToolRunner({
    get_trusted_contacts: async () => ({ ok: true, output: { contacts: store.map(({ id, name }) => ({ id, name })) }, verified: true }),
    add_trusted_contact: async (a) => { const id = `c${store.length + 1}`; store.push({ id, name: String(a.name), phone: String(a.phone) }); return { ok: true, output: { id, saved: store.some((c) => c.id === id) }, verified: store.some((c) => c.id === id) }; },
    create_reminder: async () => ({ ok: true, output: { id: 'r1', at: 'x' }, verified: false }),
    get_current_location: () => new Promise(() => {}),
    calculate_safe_route: async () => ({ ok: true, output: { wrong: 1 }, verified: true }),
  }, (e) => audit.push(e));

  it('read-only runs without confirmation; actions wait for it', async () => {
    expect((await runner.run({ id: '1', tool: 'get_trusted_contacts', args: {} }, ctx())).outcome).toBe('completed');
    const r = await runner.run({ id: '2', tool: 'add_trusted_contact', args: { name: 'Amma', phone: '9848022338' } }, ctx());
    expect(r.outcome).toBe('needs_confirmation');
    expect(store).toHaveLength(0);
  });
  it('saves after her yes, verifies by reading back, and does not repeat a duplicate call', async () => {
    const call = { id: '3', tool: 'add_trusted_contact', args: { name: 'Amma', phone: '9848022338' } };
    expect((await runner.run(call, ctx({ confirmation: 'confirm' }))).outcome).toBe('completed');
    const dup = await runner.run({ ...call, id: '4' }, ctx({ confirmation: 'confirm' }));
    expect(dup.outcome).toBe('duplicate');
    expect(store).toHaveLength(1);
  });
  it('never runs emergency tools, and says so', async () => {
    const r = await runner.run({ id: '5', tool: 'trigger_sos', args: { kind: 'safety', reason: 'model says so' } }, ctx({ confirmation: 'strong' }));
    expect(r.outcome).toBe('coordinator_only');
  });
  it('refuses tools with no real integration instead of pretending', async () => {
    const r = await runner.run({ id: '6', tool: 'book_cab', args: { destination: 'RK Beach' } }, ctx({ confirmation: 'strong' }));
    expect(r.outcome).toBe('not_connected');
    expect(outcomeText(r, 'en')).toMatch(/not available/);
    expect((await runner.run({ id: '7', tool: 'submit_official_complaint', args: { draft_id: 'cd1' } }, ctx({ confirmation: 'strong' }))).outcome).toBe('not_connected');
  });
  it('reports unverified results honestly', async () => {
    const r = await runner.run({ id: '8', tool: 'create_reminder', args: { text: 'medicine', at: '2026-12-18T21:00' } }, ctx({ confirmation: 'confirm' }));
    expect(r.outcome).toBe('unverified');
    expect(outcomeText(r, 'en')).toMatch(/could not confirm/);
  });
  it('times out, checks output schemas, permissions and network', async () => {
    const slow = createToolRunner({ get_current_location: () => new Promise(() => {}) });
    const r = await slow.run({ id: '9', tool: 'get_current_location', args: {} }, { ...ctx(), now: Date.now });
    expect(r.outcome).toBe('timeout');
    expect(r.attempts).toBe(2); // read-only: one retry
    expect((await runner.run({ id: '10', tool: 'calculate_safe_route', args: { destination: 'x' } }, ctx())).outcome).toBe('failed');
    expect((await runner.run({ id: '11', tool: 'calculate_safe_route', args: { destination: 'x' } }, ctx({ online: false }))).outcome).toBe('offline');
    expect((await runner.run({ id: '12', tool: 'get_current_location', args: {} }, ctx({ granted: new Set() }))).outcome).toBe('missing_permission');
  }, 30_000);
  it('audit events never contain arguments or results', () => {
    expect(audit.length).toBeGreaterThan(5);
    const s = JSON.stringify(audit);
    expect(s).not.toMatch(/9848022338|Amma|medicine/);
  });
});

describe('voice turns', () => {
  it('barge-in stops speech immediately', () => {
    let c: VoiceCtx = { ...initialVoice('te'), state: 'speaking', speakingId: 'u1' };
    const r = voiceReduce(c, { type: 'VAD_START' });
    expect(r.effects).toContainEqual({ kind: 'tts_stop', id: 'u1' });
    expect(r.ctx.state).toBe('hearing');
    expect(r.ctx.interruptions).toBe(1);
    c = r.ctx;
  });
  it('a low-confidence transcript is confirmed first and marked untrusted', () => {
    let c: VoiceCtx = { ...initialVoice('en'), state: 'transcribing' };
    let r = voiceReduce(c, { type: 'ASR_FINAL', text: 'he is following me', confidence: MIN_CONFIDENCE - 0.2 });
    expect(r.ctx.state).toBe('confirm_transcript');
    expect(r.effects).toEqual([]);
    r = voiceReduce(r.ctx, { type: 'CONFIRM_TRANSCRIPT', text: '' });
    expect(r.effects).toEqual([{ kind: 'send_to_sakhi', text: 'he is following me', lang: 'en', trusted: false }]);
  });
  it('switches reply language with what she spoke; mute keeps listening; no ASR → text', () => {
    const r = voiceReduce({ ...initialVoice('en'), state: 'transcribing' }, { type: 'ASR_FINAL', text: 'నాకు సహాయం కావాలి', confidence: 0.9, lang: 'te' });
    expect(r.ctx.lang).toBe('te');
    const m = voiceReduce({ ...initialVoice('en'), muted: true, state: 'thinking' }, { type: 'REPLY', speech: 'hello', id: 'x', lang: 'en' });
    expect(m.effects).toEqual([{ kind: 'mic_on' }]);
    const t = voiceReduce(initialVoice('hi'), { type: 'ASR_UNAVAILABLE', reason: 'no Hindi speech on this phone' });
    expect(t.ctx.state).toBe('text_only');
    expect(t.effects).toContainEqual({ kind: 'show_text_input', reason: 'no Hindi speech on this phone' });
  });
});

describe('wake phrases', () => {
  const base = { enabled: true, mediaPlaying: false, sensitivity: 0.5, recent: [], sosActive: false };
  it('every phrase is anchored on Sakhi; bare help / call are not wake words', () => {
    for (const p of WAKE_PHRASES) expect(p.text.en).toMatch(/Sakhi/);
    expect(REJECTED_STANDALONE).toEqual(expect.arrayContaining(['help', 'call']));
    expect(decideWake({ phraseId: 'help', score: 0.99, at: NOW }, base).action).toBe('ignore');
  });
  it('emergency phrases only ask for a countdown; TV raises the bar; repeats are limited', () => {
    expect(decideWake({ phraseId: 'sakhi_emergency', score: 0.8, at: NOW }, base).action).toBe('emergency_countdown');
    expect(decideWake({ phraseId: 'sakhi_emergency', score: 0.75, at: NOW }, { ...base, mediaPlaying: true }).action).toBe('ignore');
    expect(decideWake({ phraseId: 'hey_sakhi', score: 0.9, at: NOW }, { ...base, recent: [{ phraseId: 'hey_sakhi', score: 0.9, at: NOW - 3000 }] }).reason).toBe('cooldown');
    const many = Array.from({ length: 4 }, (_, i) => ({ phraseId: 'hey_sakhi', score: 0.9, at: NOW - 60_000 * (i + 1) }));
    expect(decideWake({ phraseId: 'sakhi_help_me', score: 0.9, at: NOW }, { ...base, recent: many }).action).toBe('ignore');
    expect(decideWake({ phraseId: 'hey_sakhi', score: 0.9, at: NOW }, { ...base, enabled: false }).action).toBe('ignore');
    expect(decideWake({ phraseId: 'sakhi_help_me', score: 0.9, at: NOW }, { ...base, sosActive: true }).action).toBe('open_listening');
  });
});

describe('journey silence (scenario E)', () => {
  const m = 60_000;
  it('explains silence without concluding an attack, and follows her policy', () => {
    expect(assessSilence({ now: NOW, lastFixAt: NOW - m, lastHeartbeatAt: NOW - m }).cause).toBe('not_silent');
    const battery = assessSilence({ now: NOW, lastFixAt: NOW - 6 * m, lastHeartbeatAt: NOW - 6 * m, lastBatteryPct: 3 });
    expect(battery).toMatchObject({ cause: 'likely_battery', step: 'ask_her' });
    const later = assessSilence({ now: NOW, lastFixAt: NOW - 20 * m, lastHeartbeatAt: NOW - 20 * m });
    expect(later).toMatchObject({ cause: 'unexplained', step: DEFAULT_SILENCE_POLICY.escalation });
    expect(later.explain).toMatch(/does not mean something happened/);
    expect(assessSilence({ now: NOW, lastFixAt: NOW - 20 * m, lastHeartbeatAt: NOW - 20 * m }, { ...DEFAULT_SILENCE_POLICY, escalation: 'none' }).step).toBe('ask_her');
    expect(assessSilence({ now: NOW, lastFixAt: NOW - 20 * m, lastHeartbeatAt: NOW - 30_000 }).cause).toBe('poor_gps');
    expect(assessSilence({ now: NOW, lastFixAt: NOW - 20 * m, lastHeartbeatAt: null, watchHeartbeatAt: NOW - 30_000 }).step).toBe('ask_her');
    expect(assessSilence({ now: NOW, lastFixAt: NOW - 20 * m, lastHeartbeatAt: null, knownDeadZone: true }).step).toBe('ask_her');
  });
});

describe('orchestrator', () => {
  const now = () => NOW;
  it('danger: identical to the brain decision (the coordinator decides)', () => {
    const msg = 'A man is following me right now, help me please';
    const brainReply = createSakhi({ now }).respond(msg);
    const r = createOrchestrator({ now }).respond(msg);
    expect(r.agent).toBe('emergency');
    expect(r.reply.sos).toEqual(brainReply.sos);
    expect(r.reply.text).toBe(brainReply.text);
  });
  it('uncertain voice transcript: SOS card shown but not auto-sent', () => {
    const r = createOrchestrator({ now }).respond('A man is following me right now, help me please', { trusted: false });
    expect(r.reply.sos?.auto).toBe(false);
    expect(r.stages.at(-1)?.stage).toBe('awaiting_confirmation');
  });
  it('accidental / everyday sentence does not start an SOS', () => {
    for (const m of ['the villain in the serial shouted help me lol', 'I helped my friend move house today']) expect(createOrchestrator({ now }).respond(m).reply.sos?.auto ?? false).toBe(false);
  });
  it('scheme answers carry a citation with the check date; fake schemes abstain', () => {
    const r = createOrchestrator({ now }).respond('How much money do I get under PMMVY?');
    expect(r.agent).toBe('scheme');
    expect(r.reply.citations[0]).toMatchObject({ id: 'scheme:pmmvy', verifiedOn: '2026-11-24' });
    expect(r.stages.map((s) => s.stage)).toContain('searching');
    const f = createOrchestrator({ now }).respond('What is the Mahila Samman Gold Coin Yojana?');
    expect(f.scheme?.status).toBe('abstained');
    expect(f.stages.at(-1)?.stage).toBe('unable');
  });
  it('complaint: asks for missing facts one at a time, then drafts without inventing, and proposes a PDF only', () => {
    const o = createOrchestrator({ now });
    o.respond('Someone keeps messaging me threats on Instagram.');
    const q1 = o.respond('Sakhi, prepare a cyber complaint');
    expect(q1.complaint?.question).toBeTruthy();
    let last = q1;
    for (let i = 0; i < 6 && !last.complaint?.draft; i++) last = o.respond('skip');
    expect(last.complaint?.draft?.submitted).toBe(false);
    expect(last.proposal).toMatchObject({ tool: 'generate_complaint_pdf', confirmation: 'confirm' });
    expect(last.complaint!.draft!.toFill.length).toBeGreaterThan(0);
  });
  it('document attachment: analysed on device, conflicts and fake links reported, never "genuine"', () => {
    const r = createOrchestrator({ now }).respond('Please read this', { attachments: [{ id: 'a1', kind: 'image', ocr: { engine: 'test', text: 'You will get Rs 10,000 under PMMVY. Visit https://pmmvy-claim.in now.' } }] });
    expect(r.agent).toBe('document');
    expect(r.reply.text).toMatch(/cannot tell whether it is genuine/);
    expect(r.reply.text).toMatch(/not on the list of official/);
    expect(r.stages.map((s) => s.stage)).toContain('analysing_image');
  });
  it('a named scheme does not replace the DV response when she describes harm', () => {
    const r = createOrchestrator({ now }).respond('My husband beats me every day, what is the One Stop Centre?');
    expect(r.agent).not.toBe('scheme');
    const info = createOrchestrator({ now }).respond('What is the One Stop Centre?');
    expect(info.agent).toBe('scheme');
    expect(info.reply.text).not.toMatch(/sorry this is happening/i);
  });
  it('a need no record covers is stated before the eligibility questions', () => {
    const r = createOrchestrator({ now }).respond('Which scheme gives money for a sewing machine?');
    expect(r.scheme?.status).toBe('abstained');
    expect(r.reply.text).toMatch(/couldn't find a verified scheme/);
  });
  it('reminders are proposed with a parsed time; translation is refused honestly', () => {
    const r = createOrchestrator({ now }).respond('Remind me to take my iron tablet at 9 pm every day');
    expect(r.proposal).toMatchObject({ tool: 'create_reminder', args: { text: 'take my iron tablet', repeat: 'daily' } });
    // found on the simulator: iOS smart punctuation sends "that’s all" with a curly apostrophe
    const o = createOrchestrator({ now });
    o.respond('Please draft a police complaint, that’s all');
    expect(o.state().complaint).toBeNull();
    // found on the simulator: the library answer's law / scheme citations leaked into the reminder reply
    expect(r.reply).toMatchObject({ citations: [], helplines: [], chips: [], review: null });
    // found on the simulator: the answer to "What time?" went to the library instead of the reminder
    const m = createOrchestrator({ now });
    expect(m.respond('Remind me to take').proposal).toBeUndefined();
    expect(m.respond('take iron tablet at 9 pm').proposal).toMatchObject({ tool: 'create_reminder', args: { text: 'take iron tablet' } });
    m.respond('Remind me to call amma');
    expect(m.respond('at 7 pm').proposal).toMatchObject({ args: { text: 'call amma' } });
    expect(m.respond('at 8 pm').proposal).toBeUndefined(); // only the very next message continues it
    // found on the emulator: "at 7 pm" from the reminder chat became the complaint's "When"
    const leak = createOrchestrator({ now });
    leak.respond('Remind me to call amma'); leak.respond('at 7 pm');
    const d = leak.respond('Please draft a police complaint, that’s all').complaint?.draft;
    expect(JSON.stringify(d)).not.toMatch(/7 pm/);
    // the app rebuilds the orchestrator from state() before every message
    const first = createOrchestrator({ now }); first.respond('Remind me to call amma');
    expect(createOrchestrator({ now }, first.state()).respond('At 7 pm').proposal).toMatchObject({ args: { text: 'call amma' } });
    expect(parseReminderTime('in 30 minutes', new Date(NOW))).toBe(new Date(NOW + 30 * 60_000).toISOString());
    expect(createOrchestrator({ now }).respond('Translate this into Hindi: see you at 5').reply.text).toMatch(/not switched on/);
  });
});
