// Sakhi & Vault (1/2): assistant with sourced answers, safety journal (encrypted), complaint drafter,
// scam checker, missing-child pack, online-harassment help, tracker scan, DV safety plan.
import { html, icon, raw, mount, on, toast, haptic, openSheet, ago, seg, safeUrl, esc, shareOrCopy, downloadBlob, askPin, fmtTime, avatarBg, initials } from '../core/ui.js';
import { t, L, lang, speechLang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, isDemo, waHref } from '../core/settings.js';
import * as alerts from '../core/alerts.js';
import { pageHead, empty, sparkline, avatar, ticks } from '../components/widgets.js';
import { checkScam } from '../ai/scam-rules.js';
import { sentiment } from '../ai/text.js';
import { listen, canListen, speak, stopSpeaking } from '../core/voice.js';
import { sakhi as S } from '@mother/core';
import { NAV } from '../nav.js';
import { post, extractReply, n8nEnabled } from '../core/n8n.js';
import { deviceKey, encryptJSON, decryptJSON, sha256 } from '../core/crypto.js';
import * as vk from '../core/vault-key.js';
import { HELP_POINTS, HP_TYPES } from '../data/help-points.js';
import * as loc from '../core/location.js';
import { printHtml } from '../core/print.js';
import { dial } from './shield-b.js';

/* ═════════════════════════ Sakhi assistant ═════════════════════════ */
// v4: the same on-device brain as the iPhone app (packages/core/src/sakhi) — our own AI, no API, works
// offline, nothing typed or said leaves the browser. Replies come in her language and script, grounded in
// the library with the act and section, with ONE proposed action she confirms, helplines, and an SOS card
// when the urgency rules see danger (the SOS page still needs her hold, so nothing is sent by the brain).
const PROMPTS = {
  en: ['My husband beats me. What can I do?', 'Police refused to file my FIR', 'Someone keeps following me and messaging', 'He threatens to post my photos', 'Schemes for me', 'How does SOS work?'],
  te: ['నా భర్త కొడుతున్నాడు, ఏం చేయాలి?', 'పోలీసులు FIR తీసుకోలేదు', 'ఎవరో వెంటపడుతూ మెసేజ్‌లు పంపుతున్నారు', 'నా ఫోటోలు పెడతానని బెదిరిస్తున్నాడు', 'నాకు ఏ పథకాలు?', 'SOS ఎలా పనిచేస్తుంది?'],
  hi: ['मेरे पति मारते हैं, क्या करूँ?', 'पुलिस ने FIR नहीं लिखी', 'कोई पीछा करता है और मैसेज करता है', 'वह मेरी तस्वीरें डालने की धमकी देता है', 'मेरे लिए योजनाएँ', 'SOS कैसे काम करता है?'],
};
const TOOL_ROUTES = { draft_complaint: '#/sakhi/complaint', build_safety_plan: '#/sakhi/safety-plan', save_note_to_vault: '#/sakhi/journal', find_help_point: '#/map', check_scam: '#/sakhi/scam', check_scheme_eligibility: '#/yojana', check_danger_signs: '#/mother', start_fake_call: '#/shield', start_walk_with_me: '#/shield', start_check_in: '#/shield', share_live_location: '#/shield' };
// Sakhi's open_screen carries a feature id from the app guide (core sakhi/app-guide.ts). On the web it opens the sidebar
// item with the same English name; an unknown id (or a feature the web app does not have) stays on Sakhi.
const WEB_ACCOUNT = { 'my-account': '#/login' };
const featureHref = (id) => {
  const f = S.featureById(String(id ?? ''));
  if (!f) return '#/sakhi';
  const item = NAV.flatMap((g) => g.items).find((i) => i.label.en === f.name.en);
  return item?.href ?? WEB_ACCOUNT[f.id] ?? '#/sakhi';
};
let brain = null;
const getBrain = () => (brain ||= S.createSakhi({ lang: lang(), codeWord: settings().codeWord || '' }, store.get?.('sakhi-session') || S.newSession()));

export const assistant = {
  render(el, { route }) {
    let rec = null;
    const chat = () => store.list('chat');
    const actHref = (a) => (a.tool === 'open_screen' ? featureHref(a.args.feature) : TOOL_ROUTES[a.tool]);
    const bubble = (m) => {
      if (m.who === 'me') return html`<div class="bubble me">${m.text}</div>`;
      const r = m.reply;
      if (!r) return html`<div class="bubble bot">${m.text}</div>`;
      const act = r.action && r.action.tool !== 'request_sos' && r.action.tool !== 'call_helpline' ? r.action : null;
      return html`<div class="bubble bot" lang="${r.lang}">
        ${r.sos ? html`<div class="card soft" style="border:2px solid var(--accent);margin-bottom:8px"><b>${icon('siren')} ${r.sos.auto ? 'Danger words detected — open SOS now' : 'If you are in danger, SOS is one tap away'}</b>
          <span class="srcs"><a class="btn btn-sm btn-accent" href="#/shield/sos">${icon('siren')} Open SOS</a> <button class="btn btn-sm" data-dial="112">${icon('phone')} 112</button></span></div>` : ''}
        <span style="white-space:pre-wrap">${r.text}</span>
        ${r.citations?.length ? html`<span class="srcs">${r.citations.map((c) => html`<a class="chip src" ${c.link ? raw(`href="${safeUrl(c.link)}" target="_blank" rel="noopener"`) : ''} title="${c.title}">${icon('book-open')} ${c.cite}</a>`)}</span>` : ''}
        ${r.review ? html`<span class="note">${r.review}</span>` : ''}
        <span class="srcs">${act && actHref(act) ? html`<a class="btn btn-sm btn-dark" href="${actHref(act)}">${act.label}</a>` : ''}${(r.helplines || []).map((h) => html`<button class="btn btn-sm" data-dial="${h}">${icon('phone')} ${h}</button>`)}</span>
        ${r.chips?.length ? html`<span class="srcs">${r.chips.map((q) => html`<button class="chip" data-ask="${q}">${q}</button>`)}</span>` : ''}
        <span class="note">On this device · ${r.ms} ms <button class="ib" style="width:28px;height:28px" data-say="${m.id || ''}" aria-label="Read aloud">${icon('volume-2')}</button></span>
      </div>`;
    };
    const greeting = { who: 'bot', text: { en: `Namaste ${settings().name}. I'm Sakhi — I run on this device, so nothing you say leaves it. Talk or type in Telugu, Hindi or English.`, te: `నమస్తే ${settings().name}. నేను సఖి — ఈ పరికరంలోనే పనిచేస్తాను, మీరు చెప్పేది బయటకు వెళ్ళదు. తెలుగు, హిందీ లేదా ఇంగ్లీషులో మాట్లాడండి లేదా టైప్ చేయండి.`, hi: `नमस्ते ${settings().name}। मैं सखी हूँ — इसी डिवाइस पर चलती हूँ, आपकी बात बाहर नहीं जाती। तेलुगु, हिंदी या अंग्रेज़ी में बोलें या लिखें।` }[lang()] };
    const draw = () => {
      const msgs = chat();
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`${msgs.length ? html`<button class="btn btn-ghost btn-sm" data-clear>${icon('trash-2')} Clear chat</button>` : ''}<button class="btn btn-ghost btn-sm" data-exit>${icon('eye-off')} Quick exit</button>` })}
        <div class="grid g-main">
          <section class="card roomy" style="display:flex;flex-direction:column;min-height:min(70vh,640px)">
            <div class="chat grow" data-chat style="overflow:auto;padding-bottom:12px">
              ${bubble(greeting)}
              ${msgs.map(bubble)}
            </div>
            <form class="composer mt-3" data-send>
              <textarea name="q" rows="1" placeholder="Ask Sakhi…" aria-label="Your question" maxlength="800"></textarea>
              ${canListen ? html`<button type="button" class="ib ${rec ? 'dark' : ''}" data-mic aria-label="Speak your question">${icon(rec ? 'mic-off' : 'mic')}</button>` : ''}
              <button class="ib dark" aria-label="Send">${icon('send')}</button>
            </form>
          </section>
          <div class="stack">
            <section class="card"><div class="card-head"><h2 class="card-title">${icon('sparkles')} Try asking</h2></div>
              <div class="stack-sm">${(PROMPTS[lang()] || PROMPTS.en).map((p) => html`<button class="lrow" data-ask="${p}" style="min-height:48px"><span class="grow"><b style="font-weight:550;font-size:14px">${p}</b></span>${icon('arrow-up-right', 'class="chev"')}</button>`)}</div></section>
            <section class="card soft"><div class="row-top"><span class="tile info">${icon('shield-check')}</span><p class="small ink2">Sakhi is our own AI and runs fully in this browser — no cloud AI, no account, works offline. It answers only from the library of laws (BNS, BNSS, BSA, PWDVA, POSH, POCSO, IT Act…), schemes, helplines and MCP-card danger signs, with the source. It can be wrong; check important steps with 181, 15100 or a doctor.</p></div></section>
          </div>
        </div>
      </div>`);
      const c = el.querySelector('[data-chat]');
      c.scrollTop = c.scrollHeight;
    };
    const ask = (q, via = 'text') => {
      q = q.trim().slice(0, 800);
      if (!q) return;
      const r = getBrain().respond(q);
      const id = Math.random().toString(36).slice(2, 10);
      store.add('chat', { who: 'me', text: q }, { append: true });
      store.add('chat', { who: 'bot', id, text: r.text, reply: r }, { append: true });
      if (store.list('chat').length > 60) store.set('chat', store.list('chat').slice(-60));
      store.set?.('sakhi-session', getBrain().session());
      draw();
      if (via === 'voice' && r.speech) speak(r.speech, S.speechLocale(r.lang));
      if (r.sos?.auto && !r.sos.silent) { haptic?.(); location.hash = '#/shield/sos'; }
    };
    draw();
    const offs = [
      on(el, 'submit', '[data-send]', (e, f) => { e.preventDefault(); ask(f.q.value); }),
      on(el, 'keydown', 'textarea[name=q]', (e, ta) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } }),
      on(el, 'input', 'textarea[name=q]', (e, ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }),
      on(el, 'click', '[data-ask]', (e, b) => ask(b.dataset.ask)),
      on(el, 'click', '[data-dial]', (e, b) => dial(b.dataset.dial)),
      on(el, 'click', '[data-say]', (e, b) => { const m = store.list('chat').find((x) => x.id === b.dataset.say); if (m?.reply) speak(m.reply.speech, S.speechLocale(m.reply.lang)); }),
      on(el, 'click', '[data-clear]', () => { store.set('chat', []); store.set?.('sakhi-session', null); brain = null; draw(); }),
      on(el, 'click', '[data-exit]', () => { stopSpeaking(); rec?.stop(); store.set('chat', []); brain = null; location.replace('#/'); }),
      on(el, 'click', '[data-mic]', () => {
        if (rec) { rec.stop(); rec = null; draw(); return; }
        stopSpeaking();
        rec = listen({ lang: speechLang(), continuous: false, onResult: ({ text, final }) => { if (final) { rec = null; ask(text, 'voice'); } }, onEnd: () => { rec = null; }, onError: () => { rec = null; toast('Microphone not available', 'warn'); draw(); } });
        draw();
      }),
    ];
    return () => { rec?.stop(); stopSpeaking(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Safety journal ═════════════════════════ */
const MOODS = { safe: { label: 'Safe', tone: 'ok' }, unsafe: { label: 'Unsafe', tone: 'warn' }, danger: { label: 'Danger', tone: 'accent' } };

export async function decryptJournal() {
  const key = await deviceKey();
  const out = [];
  for (const e of store.list('journal')) {
    try { out.push({ ...e, body: await decryptJSON(key, e.enc) }); } catch { out.push({ ...e, body: null }); }
  }
  return out;
}

function lockedView(el, route, text) {
  mount(el, html`<div class="page">${pageHead(route)}
    <section class="card grad g-violet roomy" style="display:grid;gap:14px;justify-items:start;max-width:640px">
      <span class="tile lg">${icon('lock')}</span><div class="hero-title">Private</div><p style="opacity:.8">${text}</p>
      <button class="btn btn-white btn-lg" data-gate>${icon('key-round')} Unlock with PIN</button>
    </section></div>`);
}

export const journal = {
  async render(el, { route, rerender }) {
    if (vk.hasPins() && !vk.isRealUnlocked()) {
      lockedView(el, route, 'Your journal is protected by your PIN.');
      return on(el, 'click', '[data-gate]', async () => { if (await vk.requireVault('Unlock journal')) rerender(); });
    }
    const offLock = vk.onVault((s) => { if (!s.unlocked && vk.hasPins()) rerender(); });
    let mood = 'safe';
    let sev = 1;
    let rec = null;
    const draw = async () => {
      const entries = await decryptJournal();
      const last14 = Array.from({ length: 14 }, (_, k) => { const d = Date.now() - (13 - k) * 86400_000; return entries.filter((e) => Math.abs(e.createdAt - d) < 43200_000 && e.body?.mood !== 'safe').length; });
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-main">
          <section class="card roomy stack">
            <form class="stack" data-f>
              <label class="field"><span>What happened? How do you feel?</span><textarea class="textarea" name="text" rows="5" maxlength="4000" placeholder="Write freely. Only you can read this."></textarea></label>
              <div class="row wrap between">
                ${seg('mood', Object.entries(MOODS).map(([k, v]) => [k, v.label]), mood, { label: 'Mood' })}
                <div class="row" style="gap:6px"><span class="small muted">Severity</span>${seg('sev', ['1', '2', '3', '4', '5'], String(sev))}</div>
              </div>
              <div class="row wrap">
                <label class="row small" style="gap:8px"><span class="switch"><input type="checkbox" name="anon" checked><span class="track"></span><span class="knob"></span></span> Anonymous</label>
                <label class="row small" style="gap:8px"><span class="switch"><input type="checkbox" name="loc"><span class="track"></span><span class="knob"></span></span> Attach location</label>
                <span class="grow"></span>
                ${canListen ? html`<button type="button" class="btn btn-ghost" data-dictate>${icon(rec ? 'mic-off' : 'mic')} ${rec ? 'Stop' : 'Speak'}</button>` : ''}
                <button class="btn">${icon('lock')} Save encrypted</button>
              </div>
            </form>
            <div class="list mt-2">${entries.length ? entries.map((e) => {
              const b = e.body;
              if (!b) return html`<div class="lrow"><span class="tile">${icon('lock')}</span><span class="grow"><b>Could not decrypt</b></span></div>`;
              const s = sentiment(b.text);
              return html`<div class="card soft tight">
                <div class="row between"><div class="row" style="gap:8px"><span class="tag tag-${MOODS[b.mood]?.tone === 'ok' ? 'ok' : MOODS[b.mood]?.tone === 'warn' ? 'demo' : 'danger'}">${MOODS[b.mood]?.label || b.mood}</span><span class="chip">Severity ${b.severity}</span><span class="chip">${s.sentiment}</span></div><span class="xs muted">${new Date(e.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
                <p class="mt-2" style="white-space:pre-wrap">${b.text}</p>
                <div class="row between mt-2"><span class="mono xs muted" title="SHA-256 of the entry">#${e.hash.slice(0, 16)}…</span><div class="row" style="gap:6px"><button class="ib sm" data-copyhash="${e.hash}" aria-label="Copy hash">${icon('hash')}</button><button class="ib sm" data-del="${e.id}" aria-label="Delete entry">${icon('trash-2')}</button></div></div>
              </div>`;
            }) : empty('notebook-pen', 'No entries yet', 'Dates and details you write today can support a complaint later.')}</div>
          </section>
          <div class="stack">
            <section class="card grad g-violet roomy stack"><div class="hero-title">${entries.length} entries</div><div class="hero-sub">Encrypted with a key that never leaves this phone</div>${sparkline(last14, { color: '#fff', h: 70 })}<p class="xs" style="opacity:.7">Unsafe / danger entries, last 14 days</p></section>
            <a class="card" href="#/sakhi/complaint"><div class="card-head"><h2 class="card-title">${icon('file-pen')} Turn entries into a complaint</h2>${icon('chevron-right', 'class="chev"')}</div><p class="small muted">The complaint drafter can include selected entries with their dates.</p></a>
            <a class="card" href="#/vault"><div class="card-head"><h2 class="card-title">${icon('folder-lock')} Evidence dossier</h2>${icon('chevron-right', 'class="chev"')}</div><p class="small muted">Export entries with their SHA-256 hashes from the Vault.</p></a>
          </div>
        </div>
      </div>`);
    };
    await draw();
    const offs = [
      on(el, 'submit', '[data-f]', async (e, f) => {
        e.preventDefault();
        const text = f.text.value.trim();
        if (!text) { toast('Write something first', 'warn'); return; }
        const body = { text, mood, severity: sev, anonymous: f.anon.checked, location: f.loc.checked ? (({ lat, lng }) => ({ lat, lng }))(loc.current()) : null, sentiment: sentiment(text).sentiment };
        const key = await deviceKey();
        store.add('journal', { hash: await sha256(JSON.stringify(body)), enc: await encryptJSON(key, body) });
        toast('Saved and encrypted', 'ok', { iconName: 'lock' });
        haptic(10);
        await draw();
      }),
      on(el, 'click', '[data-del]', async (e, b) => { store.remove('journal', b.dataset.del); await draw(); }),
      on(el, 'click', '[data-copyhash]', async (e, b) => { try { await navigator.clipboard.writeText(b.dataset.copyhash); toast('Hash copied', 'ok'); } catch { toast(b.dataset.copyhash); } }),
      on(el, 'click', '[data-dictate]', () => {
        if (rec) { rec.stop(); rec = null; return; }
        const ta = el.querySelector('textarea[name=text]');
        rec = listen({ lang: speechLang(), continuous: true, onResult: ({ text, final }) => { if (final) ta.value = (ta.value + ' ' + text).trim(); }, onError: () => { rec = null; toast('Microphone not available', 'warn'); } });
        el.querySelector('[data-dictate]').innerHTML = String(html`${icon('mic-off')} Listening…`);
      }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'mood') mood = e.detail.value; if (e.detail.name === 'sev') sev = Number(e.detail.value); });
    return () => { offLock(); rec?.stop(); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Complaint drafter ═════════════════════════ */
const TYPES = {
  police: { icon: 'shield', title: 'Police complaint', to: 'The Station House Officer', te: 'గౌరవనీయులైన స్టేషన్ హౌస్ ఆఫీసర్ గారికి', ask: 'Please register an FIR (zero FIR if outside your area) and take action under the law.' },
  osc: { icon: 'heart-handshake', title: 'One Stop Centre', to: 'The Centre Administrator, Sakhi One Stop Centre', te: 'సఖి వన్ స్టాప్ సెంటర్ నిర్వాహకులకు', ask: 'Please provide counselling, medical and legal support, and help me file a complaint.' },
  posh: { icon: 'briefcase', title: 'POSH Internal Committee', to: 'The Presiding Officer, Internal Committee', te: 'అంతర్గత కమిటీ అధ్యక్షులకు', ask: 'I request an inquiry under section 9 of the POSH Act, 2013 and interim relief under section 12.' },
  pwdva: { icon: 'scale', title: 'PWDVA — Protection Officer', to: 'The Protection Officer', te: 'రక్షణ అధికారి గారికి', ask: 'Please record a Domestic Incident Report and help me apply to the Magistrate under section 12 of the PWDVA, 2005.' },
};

function draftText(type, f, entries) {
  const T = TYPES[type];
  const ev = entries.length ? `\n\nRecords from my safety journal:\n${entries.map((e) => `- ${new Date(e.createdAt).toLocaleString('en-IN')}: ${e.body.text.slice(0, 300)} (SHA-256 ${e.hash.slice(0, 16)}…)`).join('\n')}` : '';
  const en = `To,\n${T.to}\n${f.place ? f.place + '\n' : ''}\nSubject: Complaint against ${f.against || '[name]'}${f.relation ? ` (${f.relation})` : ''}\n\nRespected Sir / Madam,\n\nI, ${f.name || '[your name]'}, wish to report the following.\n\nWhen: ${f.when || '[date and time]'}\nWhere: ${f.where || '[place]'}\nWhat happened: ${f.what || '[describe what happened, in your own words]'}\nWitnesses: ${f.witnesses || 'none / not known'}\nEvidence: ${f.evidence || 'none yet'}${ev}\n\n${T.ask}\n\nYours sincerely,\n${f.name || '[your name]'}\n${f.phone || '[phone]'}\nDate: ${new Date().toLocaleDateString('en-IN')}`;
  const te = `${T.te},\n\nవిషయం: ${f.against || '[పేరు]'} పై ఫిర్యాదు\n\nఅయ్యా / అమ్మా,\n\nనా పేరు ${f.name || '[మీ పేరు]'}. ఈ క్రింది సంఘటన గురించి తెలియజేస్తున్నాను.\n\nఎప్పుడు: ${f.when || '[తేదీ, సమయం]'}\nఎక్కడ: ${f.where || '[ప్రదేశం]'}\nఏమి జరిగింది: ${f.what || '[మీ మాటల్లో వివరించండి]'}\nసాక్షులు: ${f.witnesses || 'లేరు'}\nసాక్ష్యాలు: ${f.evidence || 'ఇంకా లేవు'}\n\nదయచేసి చట్ట ప్రకారం తగిన చర్య తీసుకోవాలని కోరుతున్నాను.\n\nఇట్లు,\n${f.name || '[మీ పేరు]'}\n${f.phone || ''}\nతేదీ: ${new Date().toLocaleDateString('en-IN')}`;
  return { en, te };
}

export const complaint = {
  async render(el, { route, rerender }) {
    let type = 'police';
    let draft = null;
    const sel = new Set();
    const journalLocked = vk.hasPins() && !vk.isRealUnlocked();
    const entries = journalLocked ? [] : await decryptJournal();
    const form = { name: settings().name };
    const draw = () => {
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-4 rise">${Object.entries(TYPES).map(([k, v]) => html`<button class="card ${k === type ? 'grad g-violet' : ''}" data-type="${k}" style="text-align:left;display:grid;gap:12px"><span class="tile">${icon(v.icon)}</span><b>${v.title}</b></button>`)}</div>
        ${draft ? html`<section class="card roomy stack">
            <div class="row between wrap"><span class="tag tag-demo">Draft — check before submitting</span>${seg('dl', [['en', 'English'], ['te', 'తెలుగు']], draft.view)}</div>
            <textarea class="textarea" data-draft rows="18" style="font-family:var(--font-ui);line-height:1.6">${draft[draft.view]}</textarea>
            <div class="row wrap"><button class="btn" data-print>${icon('printer')} Print / save PDF</button><button class="btn btn-ghost" data-copy>${icon('copy')} Copy</button><button class="btn btn-ghost" data-share>${icon('share-2')} Share</button><button class="btn btn-ghost" data-save>${icon('folder-lock')} Save to Vault</button><span class="grow"></span><button class="btn btn-ghost" data-edit>${icon('pencil')} Change answers</button></div>
            <p class="hint">${t('notLegalAdvice')} The One Stop Centre (181) or NALSA (15100) can check the draft with you.</p>
          </section>` : html`<div class="grid g-main">
          <section class="card roomy">
            <form class="stack" data-f>
              <div class="form-row"><label class="field"><span>Your name</span><input class="input" name="name" value="${form.name || ''}" maxlength="60"></label><label class="field"><span>Phone</span><input class="input" name="phone" value="${form.phone || ''}" inputmode="tel" maxlength="16"></label></div>
              <div class="form-row"><label class="field"><span>Against whom</span><input class="input" name="against" value="${form.against || ''}" maxlength="80" placeholder="Name, or “unknown person”"></label><label class="field"><span>Their relation to you</span><input class="input" name="relation" value="${form.relation || ''}" maxlength="40" placeholder="Husband, colleague, stranger…"></label></div>
              <div class="form-row"><label class="field"><span>When</span><input class="input" name="when" value="${form.when || ''}" maxlength="80" placeholder="12 Nov 2026, around 9 pm"></label><label class="field"><span>Where</span><input class="input" name="where" value="${form.where || ''}" maxlength="120"></label></div>
              <label class="field"><span>What happened</span><textarea class="textarea" name="what" rows="5" maxlength="3000">${form.what || ''}</textarea></label>
              <div class="form-row"><label class="field"><span>Witnesses</span><input class="input" name="witnesses" value="${form.witnesses || ''}" maxlength="200"></label><label class="field"><span>Evidence you have</span><input class="input" name="evidence" value="${form.evidence || ''}" maxlength="200" placeholder="Screenshots, medical report…"></label></div>
              <label class="field"><span>Police station / office (optional)</span><input class="input" name="place" value="${form.place || ''}" maxlength="120"></label>
              <button class="btn btn-lg">${icon('wand-sparkles')} Draft in English & Telugu</button>
            </form>
          </section>
          <section class="card"><div class="card-head"><h2 class="card-title">${icon('notebook-pen')} Include journal entries</h2><span class="chip">${sel.size}</span></div>
            ${journalLocked ? html`<p class="small muted">Your journal is protected by your PIN.</p><button class="btn btn-ghost btn-sm mt-3" data-gate>${icon('key-round')} Unlock to include entries</button>` : entries.filter((e) => e.body).length ? html`<div class="stack-sm">${entries.filter((e) => e.body).slice(0, 12).map((e) => html`<label class="check"><input type="checkbox" data-entry="${e.id}" ${sel.has(e.id) ? 'checked' : ''}><span class="box">${icon('check')}</span><span class="grow small"><b>${new Date(e.createdAt).toLocaleDateString('en-IN')}</b> · ${e.body.text.slice(0, 80)}</span></label>`)}</div>` : html`<p class="small muted">No journal entries yet.</p>`}</section>
        </div>`}
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-gate]', async () => { if (await vk.requireVault('Unlock journal')) rerender(); }),
      on(el, 'click', '[data-type]', (e, b) => { type = b.dataset.type; if (draft) draft = { ...draftText(type, form, entries.filter((x) => sel.has(x.id))), view: draft.view }; draw(); }),
      on(el, 'change', '[data-entry]', (e, i) => { i.checked ? sel.add(i.dataset.entry) : sel.delete(i.dataset.entry); }),
      on(el, 'submit', '[data-f]', async (e, f) => {
        e.preventDefault();
        for (const k of ['name', 'phone', 'against', 'relation', 'when', 'where', 'what', 'witnesses', 'evidence', 'place']) form[k] = f[k].value.trim();
        draft = { ...draftText(type, form, entries.filter((x) => sel.has(x.id))), view: lang() === 'te' ? 'te' : 'en' };
        if (n8nEnabled()) {
          const r = await post('complaint_draft', { complaintType: type, answers: form, language: 'te+en' });
          const tx = extractReply(r);
          if (tx) draft.en = tx;
        }
        draw();
      }),
      on(el, 'input', '[data-draft]', (e, ta) => { draft[draft.view] = ta.value; }),
      on(el, 'click', '[data-edit]', () => { draft = null; draw(); }),
      on(el, 'click', '[data-print]', () => printHtml(html`<div class="dossier"><p style="font-size:11px;color:#666">DRAFT — check before submitting · prepared with MOTHER:001</p><pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.6">${draft.en}</pre><hr><pre lang="te" style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.7">${draft.te}</pre></div>`)),
      on(el, 'click', '[data-copy]', async () => { try { await navigator.clipboard.writeText(draft[draft.view]); toast('Copied', 'ok'); } catch { toast('Copy failed', 'warn'); } }),
      on(el, 'click', '[data-share]', () => shareOrCopy({ title: TYPES[type].title, text: draft[draft.view] })),
      on(el, 'click', '[data-save]', async () => { store.add('forms', { kind: `Complaint · ${TYPES[type].title}`, text: draft.en, te: draft.te, hash: await sha256(draft.en) }); toast('Saved to your Vault', 'ok', { iconName: 'folder-lock' }); }),
    ];
    el.addEventListener('segchange', (e) => { if (e.detail.name === 'dl') { draft.view = e.detail.value; el.querySelector('[data-draft]').value = draft[draft.view]; } });
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Scam checker ═════════════════════════ */
const EXAMPLES = [
  'Caller says he is from CBI, my Aadhaar is linked to money laundering, I am under digital arrest and must stay on video call and transfer money to a safe account',
  'FedEx courier: your parcel has illegal drugs, Mumbai police will arrest you, pay verification fee now',
  'You won KBC lottery 25 lakh, pay processing fee by UPI to claim',
  'Your electricity will be cut tonight, call this number immediately and share OTP',
  'Hi, it is Amma, I am reaching home by 8',
];
export const scam = {
  render(el, { route }) {
    let res = null;
    let text = '';
    const draw = () => {
      const g = !res ? '' : res.verdict === 'scam' ? 'g-rose' : res.verdict === 'likely' ? 'g-ember' : res.verdict === 'careful' ? 'g-peach' : 'g-mint';
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-main">
          <section class="card roomy stack">
            <form class="stack" data-f><label class="field"><span>Describe the call or paste the message</span><textarea class="textarea" name="t" rows="6" maxlength="2000" placeholder="The caller said he is from…">${text}</textarea></label>
            <button class="btn btn-lg">${icon('scan-search')} Check</button></form>
            <div><div class="caps" style="margin-bottom:8px">Examples</div><div class="stack-sm">${EXAMPLES.map((x) => html`<button class="lrow" data-ex="${x}" style="min-height:44px"><span class="grow"><b style="font-weight:500;font-size:13.5px">${x.slice(0, 90)}${x.length > 90 ? '…' : ''}</b></span></button>`)}</div></div>
          </section>
          <div class="stack">
            ${res ? html`<section class="card grad ${g} roomy stack">
              <span class="badge light">${icon(res.verdict === 'unclear' ? 'circle-check' : 'triangle-alert')} ${res.verdict === 'unclear' ? 'No known pattern' : res.verdict}</span>
              <div class="h2" style="color:#fff">${res.title}</div>
              <p style="opacity:.88">${res.advice}</p>
              ${res.flags.length ? html`<div class="list">${res.flags.map((f) => html`<div class="lrow"><span class="tile">${icon('flag')}</span><span class="grow"><b>${f.label}</b><span>“${f.words.slice(0, 3).join('”, “')}”</span></span></div>`)}</div>` : ''}
              <div class="grid g-2"><button class="btn btn-white btn-block" data-1930>${icon('phone-call')} Call 1930</button><a class="btn btn-glass btn-block" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">${icon('external-link')} cybercrime.gov.in</a></div>
              ${res.server ? html`<p class="small" style="opacity:.8">Server check: ${res.server}</p>` : ''}
            </section>` : html`<section class="card soft"><div class="row-top"><span class="tile info">${icon('info')}</span><div class="small ink2"><b>Remember:</b> police, CBI, customs and courts never arrest anyone on a video call, never ask you to keep it secret, and never ask for money to “verify” or “clear” a case.</div></div></section>`}
          </div>
        </div>
      </div>`);
    };
    draw();
    const run = async (x) => {
      text = x.trim();
      if (!text) return;
      res = checkScam(text);
      store.add('scamChecks', { verdict: res.verdict });
      draw();
      if (n8nEnabled() && (res.verdict === 'careful' || res.verdict === 'unclear')) {
        const r = await post('scam_check', { text });
        const tx = extractReply(r);
        if (tx) { res.server = tx.slice(0, 400); draw(); }
      }
    };
    const offs = [
      on(el, 'submit', '[data-f]', (e, f) => { e.preventDefault(); run(f.t.value); }),
      on(el, 'click', '[data-ex]', (e, b) => run(b.dataset.ex)),
      on(el, 'click', '[data-1930]', () => dial('1930', '1930 Cyber Crime')),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Missing-child pack ═════════════════════════ */
async function renderCard({ child, photo, clothes, lastSeen, when }) {
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  await document.fonts?.ready;
  const font = (w, s) => `${w} ${s}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, 300); grad.addColorStop(0, '#7d1033'); grad.addColorStop(1, '#e5254f');
  g.fillStyle = grad; g.fillRect(0, 0, W, 260);
  g.fillStyle = '#fff'; g.font = font(800, 88); g.fillText('MISSING CHILD', 64, 150);
  g.font = font(600, 36); g.fillText('Please call 1098 (Childline) or 112 if seen', 64, 214);
  // photo
  const px = 64; const py = 310; const ps = 420;
  g.save(); g.beginPath(); g.roundRect(px, py, ps, ps, 40); g.clip();
  if (photo) {
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = photo; });
    if (img) { const s = Math.max(ps / img.width, ps / img.height); g.drawImage(img, px + (ps - img.width * s) / 2, py + (ps - img.height * s) / 2, img.width * s, img.height * s); }
  } else {
    const gg = g.createLinearGradient(px, py, px + ps, py + ps); gg.addColorStop(0, '#8a7bff'); gg.addColorStop(1, '#e5254f');
    g.fillStyle = gg; g.fillRect(px, py, ps, ps);
    g.fillStyle = '#fff'; g.font = font(800, 160); g.textAlign = 'center'; g.fillText(initials(child.name), px + ps / 2, py + ps / 2 + 56); g.textAlign = 'left';
  }
  g.restore();
  const age = child.dob ? `${Math.floor((Date.now() - new Date(child.dob)) / (365.25 * 86400000))} years` : '';
  g.fillStyle = '#111114'; g.font = font(800, 64); g.fillText(child.name, 530, 380);
  g.font = font(500, 38); g.fillStyle = '#4a4a52';
  const facts = [age && `Age: ${age}`, child.gender && `Gender: ${child.gender}`, child.height && `Height: ${child.height} cm`, child.marks && `Marks: ${child.marks}`].filter(Boolean);
  facts.forEach((f, i) => g.fillText(f, 530, 450 + i * 56));
  const wrap = (txt, x, y, maxW, lh) => { const words = String(txt).split(' '); let line = ''; for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; } else line = test; } g.fillText(line, x, y); return y + lh; };
  let y = 800;
  g.fillStyle = '#111114'; g.font = font(700, 40); g.fillText('Wearing', 64, y); g.font = font(500, 40); g.fillStyle = '#4a4a52'; y = wrap(clothes || '—', 64, y + 56, W - 128, 52) + 20;
  g.fillStyle = '#111114'; g.font = font(700, 40); g.fillText('Last seen', 64, y); g.font = font(500, 40); g.fillStyle = '#4a4a52'; y = wrap(`${lastSeen} · ${when}`, 64, y + 56, W - 128, 52);
  g.fillStyle = '#111114'; g.fillRect(0, H - 150, W, 150);
  g.fillStyle = '#fff'; g.font = font(800, 54); g.fillText('Call 1098  ·  112', 64, H - 60);
  g.font = font(500, 26); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText('Shared by the family via MOTHER:001', W - 520, H - 66);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

export const missingChild = {
  async render(el, { route }) {
    const kids = store.list('children');
    let kidId = kids[0]?.id;
    let cardUrl = null;
    let cardBlob = null;
    const draw = async () => {
      const k = kids.find((c) => c.id === kidId);
      const photoBlob = k ? await store.getBlob(`childPhoto_${k.id}`) : null;
      const photo = photoBlob ? URL.createObjectURL(photoBlob) : null;
      const here = loc.current();
      mount(el, html`<div class="page">
        ${pageHead(route)}
        ${!kids.length ? html`<section class="card">${empty('baby', 'Add a child profile first', 'Do it now, calmly — not during an emergency.', html`<a class="btn mt-2" href="#/mother">Open Mother</a>`)}</section>` : html`
        <div class="row wrap rise"><div class="pills">${kids.map((c) => html`<button class="pill ${c.id === kidId ? 'on' : ''}" data-kid="${c.id}">${avatar(c.name, { size: 'xs' })} ${c.name}</button>`)}</div><span class="grow"></span>
          <button class="btn btn-accent" data-call="1098">${icon('phone-call')} Call 1098</button><button class="btn" data-call="112">${icon('siren')} Call 112</button></div>
        <div class="grid g-main">
          <section class="card roomy">
            <form class="stack" data-f>
              <div class="row" style="gap:16px">${photo ? html`<img src="${photo}" alt="${k.name}" style="width:84px;height:84px;object-fit:cover;border-radius:22px">` : avatar(k.name, { size: 'xl' })}
                <div class="grow"><b class="h3">${k.name}</b><p class="small muted">${k.height ? `${k.height} cm · ` : ''}${k.marks || 'No marks saved'}</p><label class="btn btn-ghost btn-sm mt-2" style="cursor:pointer">${icon('camera')} ${photo ? 'Change photo' : 'Add a recent photo'}<input type="file" accept="image/*" data-photo hidden></label></div></div>
              <label class="field"><span>What is the child wearing today?</span><input class="input" name="clothes" maxlength="160" placeholder="Blue school uniform, red bag, black sandals"></label>
              <div class="form-row"><label class="field"><span>Last seen where</span><input class="input" name="where" maxlength="160" value="${here.demo ? 'Near Dwaraka Nagar bus stop' : loc.fmtCoord(here)}"></label><label class="field"><span>When</span><input class="input" name="when" maxlength="60" value="${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}"></label></div>
              <button class="btn btn-lg">${icon('image')} Make the pack</button>
            </form>
          </section>
          <section class="card">
            ${cardUrl ? html`<img src="${cardUrl}" alt="Missing child card" style="border-radius:18px;width:100%">
              <div class="row wrap mt-3"><button class="btn" data-sharecard>${icon('share-2')} Share</button><button class="btn btn-ghost" data-dl>${icon('download')} Save</button><button class="btn btn-ghost" data-wa>${icon('message-circle')} WhatsApp text</button></div>` : html`<div class="empty"><span class="tile lg accent">${icon('user-search')}</span><b>The first hour matters most</b><span class="small">One tap makes a shareable poster and a message for the police and 1098 with the photo, description and last known location.</span></div>`}
          </section>
        </div>`}
      </div>`);
    };
    await draw();
    let packText = '';
    const offs = [
      on(el, 'click', '[data-kid]', async (e, b) => { kidId = b.dataset.kid; cardUrl = null; await draw(); }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
      on(el, 'change', '[data-photo]', async (e, i) => { const f = i.files?.[0]; if (f) { await store.putBlob(`childPhoto_${kidId}`, f); await draw(); } }),
      on(el, 'submit', '[data-f]', async (e, f) => {
        e.preventDefault();
        const k = kids.find((c) => c.id === kidId);
        const pb = await store.getBlob(`childPhoto_${k.id}`);
        cardBlob = await renderCard({ child: k, photo: pb ? URL.createObjectURL(pb) : null, clothes: f.clothes.value.trim(), lastSeen: f.where.value.trim(), when: f.when.value.trim() });
        cardUrl = URL.createObjectURL(cardBlob);
        packText = `MISSING CHILD: ${k.name}${k.dob ? `, ${Math.floor((Date.now() - new Date(k.dob)) / (365.25 * 86400000))} years` : ''}${k.height ? `, ${k.height} cm` : ''}. Wearing: ${f.clothes.value.trim() || '—'}. Last seen: ${f.where.value.trim()} at ${f.when.value.trim()}. ${k.marks ? `Marks: ${k.marks}. ` : ''}If seen call 1098 / 112 or ${settings().name}.`;
        store.add('missingPacks', { childId: k.id });
        await draw();
      }),
      on(el, 'click', '[data-dl]', () => cardBlob && downloadBlob(cardBlob, 'missing-child.png')),
      on(el, 'click', '[data-sharecard]', async () => {
        try {
          const file = new File([cardBlob], 'missing-child.png', { type: 'image/png' });
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: packText }); return; }
        } catch { /* fall through */ }
        shareOrCopy({ title: 'Missing child', text: packText });
      }),
      on(el, 'click', '[data-wa]', () => { const c = alerts.contactsInOrder()[0]; const href = c && waHref(c.phone, packText); if (href) window.open(href, '_blank', 'noopener'); else shareOrCopy({ title: 'Missing child', text: packText }); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Online harassment help ═════════════════════════ */
const HARM_STEPS = [
  { id: 'save', icon: 'camera', title: "Don't delete — save the evidence", text: 'Take screenshots showing the profile name, the post, the date and the link. Add them below: each is hashed (SHA-256) and kept in your Vault.' },
  { id: 'report', icon: 'flag', title: 'Report to the cyber crime portal', text: 'File at cybercrime.gov.in (there is a section for crimes against women and children) or call 1930. You can report anonymously.', links: [['cybercrime.gov.in', 'https://cybercrime.gov.in']] },
  { id: 'platform', icon: 'image-off', title: 'Ask the platform to take it down', text: 'Report the post on the platform and write to its Grievance Officer. Under the IT Rules, 2021, platforms must act within 24 hours on complaints about intimate or morphed images.', links: [['Instagram', 'https://help.instagram.com/'], ['Facebook', 'https://www.facebook.com/help/'], ['YouTube', 'https://support.google.com/youtube/'], ['X', 'https://help.x.com/en/forms']] },
  { id: 'ncii', icon: 'shield-check', title: 'Stop intimate images from spreading', text: 'StopNCII.org creates a fingerprint (hash) of the image on your own device — the image itself is not uploaded — and partner platforms block matching uploads.', links: [['StopNCII.org', 'https://stopncii.org']] },
  { id: 'support', icon: 'heart-handshake', title: 'You are not alone', text: 'This is not your fault. Talk to someone: Tele-MANAS 14416 (free counselling) or Women Helpline 181.' },
];
export const onlineHarm = {
  render(el, { route }) {
    const draw = () => {
      const done = store.get('harmSteps') || {};
      const n = HARM_STEPS.filter((s) => done[s.id]).length;
      const ev = store.list('scans').filter((s) => s.kind === 'Online harassment');
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-main">
          <div class="stack">${HARM_STEPS.map((s, i) => html`<section class="card">
            <div class="row-top"><label class="check" style="background:none;padding:0;min-height:0"><input type="checkbox" data-step="${s.id}" ${done[s.id] ? 'checked' : ''}><span class="box">${icon('check')}</span></label>
              <div class="grow"><div class="row" style="gap:10px"><span class="caps">Step ${i + 1}</span></div><h2 class="h3 mt-1">${s.title}</h2><p class="small ink2 mt-1">${s.text}</p>
              ${s.links ? html`<div class="row wrap mt-3">${s.links.map(([l, u]) => html`<a class="btn btn-sm btn-ghost" href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">${icon('external-link')} ${l}</a>`)}</div>` : ''}
              ${s.id === 'save' ? html`<label class="btn btn-sm mt-3" style="cursor:pointer">${icon('upload')} Add screenshots<input type="file" accept="image/*" multiple data-ev hidden></label>${ev.length ? html`<p class="small muted mt-2">${ev.length} screenshot(s) saved with hashes.</p>` : ''}` : ''}
              ${s.id === 'support' ? html`<div class="row wrap mt-3"><button class="btn btn-sm" data-call="14416">${icon('phone-call')} 14416</button><button class="btn btn-sm btn-ghost" data-call="181">${icon('phone-call')} 181</button></div>` : ''}</div></div>
          </section>`)}</div>
          <section class="card grad g-violet roomy stack"><div class="hero-title">${n}/${HARM_STEPS.length} done</div>${ticks((n / HARM_STEPS.length) * 100, { count: 30 })}<p class="small" style="opacity:.8">Relevant law: IT Act s.66E, s.67, s.67A; BNS s.77 (voyeurism) and s.78 (stalking). Ask Sakhi for details.</p><a class="btn btn-white" href="#/sakhi">${icon('bot')} Ask Sakhi</a></section>
        </div>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-step]', (e, i) => { store.update('harmSteps', (x) => ({ ...x, [i.dataset.step]: i.checked }), {}); draw(); }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
      on(el, 'change', '[data-ev]', async (e, i) => {
        for (const f of i.files || []) {
          const id = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await store.putBlob(id, f);
          store.add('scans', { blobId: id, kind: 'Online harassment', name: f.name.slice(0, 80), type: f.type, size: f.size, hash: await sha256(f) });
        }
        store.update('harmSteps', (x) => ({ ...x, save: true }), {});
        toast('Saved to your Vault with SHA-256 hashes', 'ok', { iconName: 'folder-lock' });
        draw();
      }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Tracker scan (Android) ═════════════════════════ */
export const trackerScan = {
  render(el, { route }) {
    let scanning = false;
    let found = [];
    const draw = () => mount(el, html`<div class="page">
      ${pageHead(route)}
      <div class="grid g-hero">
        <section class="card grad g-dusk roomy" style="display:grid;gap:18px;justify-items:center;text-align:center">
          <div class="compass" style="display:grid;place-items:center">
            <div style="position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg, rgba(255,255,255,.28), transparent 25%);${scanning ? 'animation:spin 2.4s linear infinite' : 'opacity:.25'}"></div>
            <span class="tile lg">${icon('bluetooth')}</span>
          </div>
          <div class="hero-title">${scanning ? 'Scanning nearby Bluetooth…' : found.length ? `${found.length} devices nearby` : 'Hidden tracker scan'}</div>
          <button class="btn btn-white btn-lg" data-scan ${scanning ? 'disabled' : ''}>${icon('scan')} ${scanning ? 'Scanning…' : 'Simulate scan (demo)'}</button>
          <span class="tag tag-info">${t('androidOnly')} for real scans</span>
        </section>
        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('list-checks')} Results</h2></div>
          ${found.length ? html`<div class="list">${found.map((d) => html`<div class="lrow"><span class="tile ${d.flag ? 'accent' : ''}">${icon(d.flag ? 'triangle-alert' : 'bluetooth')}</span><span class="grow"><b>${d.name}</b><span>${d.note}</span></span></div>`)}</div>
            ${found.some((d) => d.flag) ? html`<div class="card soft tight mt-3"><b>How to find it</b><ul class="small ink2 mt-2" style="list-style:disc;padding-left:18px"><li>Check your bag lining, jacket pockets, car boot, under seats and wheel arches.</li><li>Some trackers can be made to play a sound from the Android app.</li><li>If you find one, keep it as evidence, go to a safe place and call 181 or 112.</li></ul></div>` : ''}`
            : html`<p class="small ink2">The Android app scans for known tracker signals. A device seen at 3 or more different places over 30 minutes while you move is flagged. Browsers cannot run this background scan, so this page shows a simulation.</p>`}
        </section>
      </div>
    </div>`);
    draw();
    const off = on(el, 'click', '[data-scan]', () => {
      scanning = true; found = []; draw();
      setTimeout(() => {
        scanning = false;
        found = [
          { name: 'Earbuds (yours)', note: 'Known device' },
          { name: 'Fitness band', note: 'Seen at 1 place' },
          { name: 'Unknown tracker · simulated', note: 'Seen at 3 places over 34 min while you moved', flag: true },
        ];
        haptic([80, 60, 80]);
        draw();
      }, 2600);
    });
    return off;
  },
};

/* ═════════════════════════ DV safety plan (inside the vault) ═════════════════════════ */
const PLAN_ITEMS = ['Aadhaar, ration card, bank passbook (copies)', 'Some cash and a spare ATM card', 'Medicines for you and the children', 'Phone charger / power bank', 'Spare house and vehicle keys', 'A change of clothes for you and the children', 'Important numbers written on paper', 'Marriage certificate and children’s birth certificates'];
export const safetyPlan = {
  render(el, { route }) {
    let plan = null;
    const load = async () => {
      if (vk.isDecoy()) { plan = { items: {}, contact: '', codeWord: '', notes: '' }; return; }
      const enc = store.get('safetyPlanEnc');
      plan = enc ? await decryptJSON(vk.getKey(), enc).catch(() => null) : null;
      plan ||= { items: {}, contact: '', codeWord: '', notes: '' };
    };
    const save = async () => { if (!vk.isDecoy()) store.set('safetyPlanEnc', await encryptJSON(vk.getKey(), plan)); };
    const draw = async () => {
      if (!vk.isUnlocked()) {
        mount(el, html`<div class="page">${pageHead(route)}
          <section class="card grad g-violet roomy" style="display:grid;gap:14px;justify-items:start;max-width:640px">
            <span class="tile lg">${icon('lock')}</span><div class="hero-title">Locked</div>
            <p style="opacity:.8">Your safety plan is stored only inside the encrypted vault.</p>
            ${vk.hasPins() ? html`<button class="btn btn-white btn-lg" data-unlock>${icon('key-round')} Unlock with PIN</button>` : html`<a class="btn btn-white btn-lg" href="#/settings/security">${icon('key-round')} Set a PIN first</a>`}
          </section></div>`);
        return;
      }
      await load();
      const help = HELP_POINTS.filter((p) => p.type === 'osc' || p.type === 'shelter');
      mount(el, html`<div class="page">
        ${pageHead(route, { actions: html`<button class="btn btn-ghost btn-sm" data-lock>${icon('lock')} Lock</button>` })}
        <div class="grid g-main">
          <section class="card roomy stack">
            <div class="card-title">${icon('backpack')} Escape bag checklist</div>
            <div class="stack-sm">${PLAN_ITEMS.map((it, i) => html`<label class="check"><input type="checkbox" data-item="${i}" ${plan.items[i] ? 'checked' : ''}><span class="box">${icon('check')}</span><span class="grow small" style="font-weight:600">${it}</span></label>`)}</div>
            <div class="form-row">
              <label class="field"><span>Safe person to go to</span><input class="input" data-k="contact" value="${plan.contact}" maxlength="80"></label>
              <label class="field"><span>Code word with a neighbour</span><input class="input" data-k="codeWord" value="${plan.codeWord}" maxlength="60" placeholder="“Is the milk boiled?” = call 112"></label>
            </div>
            <label class="field"><span>Private notes</span><textarea class="textarea" data-k="notes" rows="4" maxlength="2000">${plan.notes}</textarea></label>
            <p class="hint">${icon('lock')} Saved encrypted with your PIN key as you type.</p>
          </section>
          <div class="stack">
            <section class="card"><div class="card-head"><h2 class="card-title">${icon('heart-handshake')} Help near you</h2><span class="tag tag-demo">Unverified pins</span></div>
              <div class="list">${help.map((p) => html`<div class="lrow"><span class="tile">${icon(HP_TYPES[p.type].icon)}</span><span class="grow"><b>${L(p.name)}</b><span>${fmtDistSafe(p)}</span></span></div>`)}</div>
              <div class="row wrap mt-3"><button class="btn btn-sm" data-call="181">${icon('phone-call')} 181</button><button class="btn btn-sm btn-ghost" data-call="15100">${icon('scale')} 15100 legal aid</button></div></section>
            <section class="card soft"><p class="small ink2">The Protection Officer of your district can file a Domestic Incident Report and arrange shelter (PWDVA s.9). Call 181 to be connected.</p></section>
          </div>
        </div>
      </div>`);
    };
    const fmtDistSafe = (p) => { const d = loc.haversine(loc.current(), p); return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; };
    draw();
    const offV = vk.onVault(() => draw());
    let tmr;
    const offs = [
      on(el, 'click', '[data-unlock]', async () => {
        const pin = await askPin({ title: 'Unlock vault' });
        if (pin == null) return;
        const r = await vk.unlock(pin);
        if (r === 'wrong') toast('Wrong PIN', 'bad');
        if (r === 'locked') toast(vk.lockMessage(), 'bad');
      }),
      on(el, 'click', '[data-lock]', () => vk.lock()),
      on(el, 'change', '[data-item]', (e, i) => { plan.items[i.dataset.item] = i.checked; save(); }),
      on(el, 'input', '[data-k]', (e, i) => { plan[i.dataset.k] = i.value.slice(0, 2000); clearTimeout(tmr); tmr = setTimeout(save, 400); }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
    ];
    return () => { offV(); clearTimeout(tmr); if (plan && (vk.getKey() || vk.isDecoy())) save().catch(() => {}); offs.forEach((f) => f()); };
  },
};

export { avatarBg, esc, raw, fmtTime, ago };
