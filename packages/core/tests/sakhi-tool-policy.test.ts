// v6 tool policy: every tool has a policy, side effects never auto-run or retry, SOS only via the coordinator.
import { describe, it, expect } from 'vitest';
import { TOOLS, TOOL_POLICY, gateTool, runReadTool, toolLogLine, REQUESTED_TOOLS, type ToolNeed } from '../src/sakhi/tools.ts';

const all = new Set<ToolNeed>(['location', 'network', 'contacts', 'account']);
const ok = { confirmedByUser: true, online: true, granted: all };

describe('tool policy', () => {
  it('covers every registered tool, and only read tools may retry', () => {
    expect(Object.keys(TOOL_POLICY).sort()).toEqual(Object.keys(TOOLS).sort());
    for (const [name, p] of Object.entries(TOOL_POLICY)) {
      expect(p.timeoutMs, name).toBeGreaterThan(0);
      if (p.effect !== 'read') expect(p.retries, name).toBe(0);
      // anything that shares, calls, stores or is an emergency needs her confirmation
      if (['share', 'call', 'store', 'emergency'].includes(p.effect)) expect(TOOLS[name as keyof typeof TOOLS].confirm, name).toBe(true);
    }
  });

  it('gate: SOS only through the coordinator, confirmation for side effects, honest offline / permission refusals', () => {
    expect(gateTool({ tool: 'request_sos', args: { kind: 'safety', reason: 'x' } }, ok)).toMatchObject({ allow: false, reason: 'coordinator_only' });
    expect(gateTool({ tool: 'request_sos', args: { kind: 'safety', reason: 'x' } }, { ...ok, viaCoordinator: true }).allow).toBe(true);
    expect(gateTool({ tool: 'share_live_location', args: { minutes: 30 } }, { ...ok, confirmedByUser: false })).toMatchObject({ allow: false, reason: 'needs_confirmation' });
    expect(gateTool({ tool: 'find_places', args: { category: 'cafe' } }, { ...ok, online: false })).toMatchObject({ allow: false, reason: 'offline' });
    expect(gateTool({ tool: 'share_live_location', args: {} }, { ...ok, granted: new Set(['location']) })).toMatchObject({ allow: false, reason: 'missing_permission', detail: 'contacts' });
    expect(gateTool({ tool: 'find_help_point', args: { type: 'police' } }, { ...ok, online: false, confirmedByUser: false }).allow).toBe(true); // offline, read-only
  });

  it('gate rejects unknown tools and bad arguments', () => {
    expect(gateTool({ tool: 'delete_everything', args: {} }, ok)).toMatchObject({ allow: false, reason: 'invalid' });
    expect(gateTool({ tool: 'call_helpline', args: { id: '911' } }, ok)).toMatchObject({ allow: false, reason: 'invalid' });
    expect(gateTool({ tool: 'start_check_in', args: { minutes: 10, rm: 'x' } }, ok)).toMatchObject({ allow: false, reason: 'invalid' });
  });

  it('runReadTool retries once then reports a timeout; side-effect tools are refused', async () => {
    let calls = 0;
    const flaky = await runReadTool('search_knowledge', async () => { calls++; if (calls === 1) throw new Error('boom'); return 7; });
    expect(flaky).toMatchObject({ ok: true, value: 7, attempts: 2 });
    const slow = TOOL_POLICY.search_knowledge.timeoutMs;
    TOOL_POLICY.search_knowledge.timeoutMs = 5;
    try { expect(await runReadTool('search_knowledge', () => new Promise((r) => setTimeout(r, 50)))).toMatchObject({ ok: false, error: 'timeout', attempts: 2 }); }
    finally { TOOL_POLICY.search_knowledge.timeoutMs = slow; }
    expect(await runReadTool('share_live_location', async () => 1)).toMatchObject({ ok: false, error: 'not_read_only' });
  });

  it('log lines never carry her words', () => {
    expect(toolLogLine('check_scam', 'ok', 12.4)).toBe('tool=check_scam outcome=ok ms=12');
    expect(toolLogLine('my husband hit me +919999999999', 'needs_confirmation')).toBe('tool=invalid outcome=needs_confirmation ms=0');
  });

  it('every tool named in the product brief maps to a real tool, a real screen, or says it is not connected', () => {
    for (const [name, m] of Object.entries(REQUESTED_TOOLS)) {
      if (!['map_screen', 'journey_monitor', 'not_connected'].includes(m.via)) expect(TOOLS, name).toHaveProperty(m.via);
    }
    expect(Object.keys(REQUESTED_TOOLS)).toHaveLength(17);
  });
});
