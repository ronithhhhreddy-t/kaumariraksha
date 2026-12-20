import { describe, it, expect } from 'vitest';
import { listenReduce, mayAnswer, LISTEN_START, type ListenEvent } from '../src/listen-state.ts';

const run = (evs: ListenEvent[]) => evs.reduce(listenReduce, LISTEN_START);

describe('Sakhi listening states', () => {
  it('goes IDLE → LISTENING → SPEECH_DETECTED → PROCESSING → RESPONDING → IDLE', () => {
    const seen = [] as string[];
    let m = LISTEN_START;
    for (const e of [{ type: 'mic_open' }, { type: 'level', level: 0.4 }, { type: 'partial', text: 'నాకు' }, { type: 'end_of_speech', text: 'నాకు సహాయం కావాలి' }, { type: 'answer_ready' }, { type: 'answer_done' }] as ListenEvent[]) { m = listenReduce(m, e); seen.push(m.phase); }
    expect(seen).toEqual(['LISTENING', 'SPEECH_DETECTED', 'SPEECH_DETECTED', 'PROCESSING', 'RESPONDING', 'IDLE']);
  });
  it('never allows an answer while she is still speaking (partials only)', () => {
    const m = run([{ type: 'mic_open' }, { type: 'partial', text: 'I am being' }, { type: 'answer_ready' }]);
    expect(m.phase).toBe('SPEECH_DETECTED');
    expect(mayAnswer(m)).toBe(false);
  });
  it('background noise below the speech level does not count as speech', () => {
    expect(run([{ type: 'mic_open' }, { type: 'level', level: 0.05 }]).phase).toBe('LISTENING');
  });
  it('talking over Sakhi interrupts her', () => {
    expect(run([{ type: 'mic_open' }, { type: 'end_of_speech', text: 'hello' }, { type: 'answer_ready' }, { type: 'barge_in' }]).phase).toBe('INTERRUPTED');
  });
  it('silence ends as nothing heard, not as a question', () => {
    const m = run([{ type: 'mic_open' }, { type: 'end_of_speech', text: '  ' }]);
    expect(m).toMatchObject({ phase: 'IDLE', error: 'nothing_heard' });
  });
  it('errors are explicit', () => {
    expect(run([{ type: 'mic_open' }, { type: 'error', message: 'mic busy' }])).toMatchObject({ phase: 'ERROR', error: 'mic busy' });
  });
});
