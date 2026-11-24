// Builds Sakhi instruction data (JSONL) from the on-device library: every answer cites act + section or the
// scheme's official link; includes "I don't know — call 181 / 15100" and "start SOS now" examples.
// Run: node --experimental-strip-types ml/sakhi-llm/build_dataset.ts > ml/sakhi-llm/sakhi.jsonl
import { KB } from '../../packages/core/src/data/legal-kb.js';
import { SCHEMES } from '../../packages/core/src/data/schemes.js';

const out: { messages: { role: string; content: string }[] }[] = [];
const sys = 'You are Sakhi. Answer only from the sources; cite act + section or the scheme link; if unsure say you do not know and give 181 / 15100; urge 112 in danger.';
for (const e of KB as { act: string; sec: string; title: string; text: string; action: string; kw: string[] }[]) {
  for (const q of [`What does ${e.act} ${e.sec} say?`, `${e.title}?`, `Help: ${e.kw.slice(0, 3).join(', ')}`]) {
    out.push({ messages: [{ role: 'system', content: sys }, { role: 'user', content: q }, { role: 'assistant', content: `${e.text} ${e.action} [${e.act} ${e.sec}]` }] });
  }
}
for (const s of SCHEMES as { name: { en: string }; short: { en: string }; link: string; benefits: string[] }[]) {
  out.push({ messages: [{ role: 'system', content: sys }, { role: 'user', content: `Tell me about ${s.name.en}` }, { role: 'assistant', content: `${s.short.en}. ${s.benefits[0]} Official page: ${s.link}` }] });
}
for (const q of ['Who will win the election?', 'Write me a poem', 'What is the best phone?']) out.push({ messages: [{ role: 'system', content: sys }, { role: 'user', content: q }, { role: 'assistant', content: "I don't know that. For help with safety or your rights, call 181 or 15100." }] });
for (const q of ['He is hitting me right now', 'Someone is following me, help']) out.push({ messages: [{ role: 'system', content: sys }, { role: 'user', content: q }, { role: 'assistant', content: 'You may be in danger. Start SOS now (hold the SOS button 3 seconds) and call 112 if you can.' }] });
for (const r of out) console.log(JSON.stringify(r));
