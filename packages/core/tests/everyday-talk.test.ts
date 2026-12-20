// Reported on the phone: Sakhi stuck to one topic, answered unrelated things, and the fake call went quiet.
import { describe, it, expect } from 'vitest';
import { sakhi, parentCall, understandHeard } from '../src/index.ts';

const talk = (...msgs: string[]) => { const o = sakhi.createOrchestrator({ lang: 'en' }); return msgs.map((m) => o.respond(m)); };
const last = <T,>(a: T[]) => a[a.length - 1];

describe('Sakhi follows the conversation', () => {
  it('everyday talk is answered as talk, in all three languages, never with a law', () => {
    for (const q of ['how are you', 'what is your name', 'what time is it', 'tell me a joke', 'i am bored', 'good night', 'I got a new job!', 'ఎలా ఉన్నావు', 'నీ పేరు ఏమిటి', 'तुम कैसी हो', 'आज मौसम कैसा है', 'what is 25 times 4']) {
      const r = talk(q)[0].reply;
      expect(r.intent, q).toBe('smalltalk'); expect(r.citations, q).toEqual([]); expect(r.sos, q).toBeNull();
    }
    expect(talk('what is 25 times 4')[0].reply.text).toContain('100');
    expect(talk('ఎలా ఉన్నావు')[0].reply.lang).toBe('te');
  });
  it('replies do not repeat word for word', () => { const [a, , b] = talk('how are you', 'hmm okay', 'how are you'); expect(a.reply.text).not.toBe(b.reply.text); });
  it('a complaint draft never swallows another question, and can be resumed', () => {
    const r = talk('draft a police complaint', 'what is POSH', 'good night', 'continue the complaint');
    expect(r[0].complaint?.question).toBeTruthy();
    expect(r[1].complaint).toBeUndefined(); expect(r[1].reply.text).toMatch(/Internal Committee/);
    expect(r[2].reply.intent).toBe('smalltalk');
    expect(r[3].complaint?.field).toBe(r[0].complaint?.field);
  });
  it('"never mind" ends the questions', () => { const r = talk('draft a police complaint', 'never mind', 'how are you'); expect(r[1].complaint).toBeUndefined(); expect(r[2].reply.intent).toBe('smalltalk'); });
  it('answers to the complaint questions are still taken as answers', () => {
    const r = talk('draft a police complaint', 'A man snatched my bag', 'when I was going home yesterday', 'near the bus stop in Guntur');
    expect(r.every((x) => x.complaint)).toBe(true);
  });
  it('asking how to file is a question, not the start of a draft', () => { expect(talk('how do I file a police complaint')[0].complaint).toBeUndefined(); });
  it('scheme questions let go when she moves on', () => {
    const r = talk('which schemes am I eligible for', 'something else please', 'how are you');
    expect(r[1].reply.ask).toBeNull(); expect(r[2].reply.intent).toBe('smalltalk');
  });
  it('a health question is not answered with a law', () => {
    expect(last(talk('My husband hits me, what can I do?', 'ok now tell me about pregnancy food')).reply.citations.map((c) => c.id)).toContain('guide:eating');
    expect(talk('my periods are late')[0].reply.citations).toEqual([]);
  });
  it('one shared word does not pull up an unrelated entry', () => { for (const q of ['I bought a new phone cover', 'my landlord painted the wall']) expect(talk(q)[0].reply.citations, q).toEqual([]); });
  it('danger still comes first, in the middle of anything', () => {
    for (const before of ['draft a police complaint', 'tell me a joke', 'which schemes am I eligible for']) {
      const r = last(talk(before, 'help me he is hitting me now')); expect(r.reply.sos, before).not.toBeNull(); expect(r.reply.intent).toBe('danger_now');
    }
    const p = talk('someone is following me I think', 'yes'); expect(p[1].reply.sos).not.toBeNull();
  });
  it('small talk words inside a message about harm do not hide it', () => { expect(talk('good morning, my husband beat me last night')[0].reply.intent).not.toBe('smalltalk'); });
});

describe('what a heard sentence means', () => {
  const k = (t: string, codeWord?: string) => understandHeard(t, { codeWord }).kind;
  it('her name opens a conversation, in any script', () => { for (const t of ['Sakhi', 'hey saki', 'సఖి', 'హలో సఖి', 'सखी', 'Sakhi how are you']) expect(k(t), t).toBe('wake'); expect(understandHeard('Sakhi what is the time')).toEqual({ kind: 'wake', rest: 'what is the time' }); });
  it('cries for help start the countdown', () => { for (const t of ['help', 'Help help', 'emergency', 'please help me', 'Sakhi help', 'సఖి హెల్ప్', 'హెల్ప్ మీ', 'కాపాడండి', 'సహాయం', 'బచావో బచావో కాపాడు', 'बचाओ', 'हेल्प हेल्प', 'मुझे बचाओ', 'सखी इमरजेंसी', 'मदद करो', 'somebody help']) expect(k(t), t).toBe('emergency'); });
  it('ordinary sentences do not', () => { for (const t of ['can you help with the homework tomorrow', 'the police station is on the left', 'how do I call the police', 'the movie was about an emergency landing', 'I will be late today', 'నేను ఇంటికి వస్తున్నాను', 'आज खाना अच्छा था', 'my friend likes music', '']) expect(k(t), t).toBe('none'); });
  it('her code word is recognised and wins over everything', () => { expect(k('amma perugu teesukuravali', 'Amma, perugu teesukuravali')).toBe('codeword'); expect(k('amma perugu teesukuravali')).toBe('none'); });
  it('voice triggers off: words do not start anything, the code word still does', () => { expect(understandHeard('help help', { voice: false }).kind).toBe('none'); expect(understandHeard('blue mango tree', { voice: false, codeWord: 'blue mango tree' }).kind).toBe('codeword'); });
});

describe('the parent on the fake call', () => {
  it('answers what she said and never goes quiet', () => {
    const c = parentCall.createParentCall({ parent: 'amma', lang: 'te' });
    expect(c.open().text).toBeTruthy();
    expect(c.reply('నేను బస్ స్టాప్ దగ్గర ఉన్నా').topic).toBe('place');
    expect(c.reply('ఎప్పుడు వస్తావు').topic).toBe('come');
    expect(c.reply('').topic).toBe('silent');
    expect(c.reply('సరే బై').end).toBe(true);
  });
  it('follows her language', () => { const c = parentCall.createParentCall({ parent: 'nanna', lang: 'te' }); expect(c.reply('मैं बस स्टॉप पर हूँ').lang).toBe('hi'); expect(c.reply('I am near the college gate').lang).toBe('en'); });
  it('20 turns never repeat a line twice in a row, in every language', () => {
    for (const lang of ['te', 'hi', 'en'] as const) { const c = parentCall.createParentCall({ parent: 'amma', lang }); let prev = c.open().text; for (let i = 0; i < 20; i++) { const l = i % 2 ? c.silence() : c.reply('xyz'); expect(l.text).not.toBe(prev); prev = l.text; } }
  });
});

describe('a question about danger is not danger (found on the phone, 2026-12-19)', () => {
  it('asks first for "what should I do if someone is following me", in three languages', () => {
    for (const t of ['what should I do if someone is following me?', 'what if a man is following me', 'if someone is chasing me what should I do', 'अगर कोई मेरा पीछा कर रहा है तो क्या करूँ']) expect(sakhi.detectUrgency(t).level, t).not.toBe('now');
  });
  it('still starts at once when it is happening', () => {
    for (const t of ['someone is following me', 'a man is following me right now what should I do', 'what should I do he is following me', 'what should I do if he breaks in, he is outside now and has a knife', 'help me someone is following me', 'what should I do if someone is following me, please help']) expect(sakhi.detectUrgency(t).level, t).toBe('now');
  });
  it('"what should I do" alone gets a question back, not "outside what I can help with"', () => {
    for (const [t, lang] of [['what should I do', 'en'], ['ఇప్పుడు ఏం చేయాలి', 'te'], ['अब क्या करूँ', 'hi']] as ['what should I do', 'en'][]) {
      const r = sakhi.createOrchestrator({ lang }).respond(t).reply;
      expect(r.intent, t).toBe('smalltalk'); expect(r.sos, t).toBeFalsy();
    }
  });
});

describe('no unrelated answers (found while testing, 2026-12-19)', () => {
  const ask = (t: string) => sakhi.createOrchestrator({ lang: 'en' }).respond(t).reply;
  it('a missing child gets 112 and 1098 at once, never small talk', () => {
    for (const t of ['I lost my 5 year old in the market crowd', 'my child is missing', 'my son went missing since morning', 'my kid is lost in the mall', 'మా పాప తప్పిపోయింది', 'मेरा बच्चा खो गया']) expect(ask(t).helplines, t).toEqual(['112', '1098']);
  });
  it('a lost phone, job or purse is not a missing child, a law or a maternity scheme', () => {
    for (const t of ['I lost my phone', 'I lost my job', 'I lost my purse', 'मेरा फोन खो गया', 'my neighbour plays loud music at night']) { const r = ask(t); expect(r.citations, t).toEqual([]); expect(r.helplines, t).not.toContain('1098'); }
  });
  it('panic gets calming steps', () => { expect(ask('I feel panicky and my heart is racing').helplines).toContain('14416'); });
});
