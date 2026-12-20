// Phase-2 Web PWA pages: R2 Maternal & Child Care (#/care) & R3 Offline Rights Q&A (#/rights).
// 100% offline, powered by @mother/core, with Web Speech TTS read-aloud and 360px-safe responsive layout.
import { calculatePregnancyProfile, buildTwoDayVaccineReminders, assessDangerSigns, MATERNAL_DANGER_QUESTIONS, matchRightsQuestion, MCP_CARD_SOURCE, data } from '@mother/core';
import { html, mount, on } from '../core/ui.js';
import { lang, L } from '../core/i18n.js';
import { pageHead } from '../components/widgets.js';

function speakText(text) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const l = lang();
    u.lang = l === 'te' ? 'te-IN' : l === 'hi' ? 'hi-IN' : 'en-IN';
    window.speechSynthesis.speak(u);
  } catch { /* fallback silently if TTS unavailable */ }
}

export const carePage = {
  render(el, { route }) {
    let lmp = '2026-07-01';
    let answers = {};
    let childDob = '2026-10-15';
    const draw = () => {
      const prof = calculatePregnancyProfile({ lmpDate: lmp });
      const danger = assessDangerSigns(answers, null);
      const rems = buildTwoDayVaccineReminders({ id: 'c1', name: 'Child (Demo)', dob: childDob }, {}, lang());
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <section class="card">
          <h2 class="card-title">Pregnancy Timeline (MCP Card)</h2>
          <label class="small muted" for="lmp-in">LMP Date (YYYY-MM-DD)</label>
          <input id="lmp-in" type="date" value="${lmp}" data-lmp class="input" />
          ${prof.valid ? html`
            <p><b>${prof.gestationalWeeks}w ${prof.gestationalDays}d</b> · Trimester ${prof.trimester} · EDD: <b>${prof.dueDate}</b></p>
            <div class="list">${prof.ancVisits.map((v) => html`<div class="lrow"><span class="grow"><b>${L(v.label)}</b><span>${L(v.detail)}</span></span><span class="chip">${v.dueDate}</span></div>`)}</div>
            <div class="list">${prof.tdVaccines.map((v) => html`<div class="lrow"><span class="grow"><b>${L(v.label)}</b><span>${L(v.detail)}</span></span><span class="chip">${v.dueDate}</span></div>`)}</div>
          ` : ''}
          <p class="small muted">${L(MCP_CARD_SOURCE.disclaimer)}</p>
        </section>

        <section class="card">
          <h2 class="card-title">Child Immunisation (2-day reminders)</h2>
          <input type="date" value="${childDob}" data-dob class="input" />
          <div class="list">${rems.slice(0, 4).map((r) => html`<div class="lrow"><span class="grow"><b>${r.title}</b><span>${r.body}</span></span><span class="chip">${r.dueDate}</span></div>`)}</div>
        </section>

        <section class="card">
          <h2 class="card-title">Maternal Danger-Sign Check</h2>
          <div class="card soft">
            <b>${L(danger.headline)}</b>
            <p class="small">${L(danger.action)}</p>
            ${danger.nearestPhc ? html`<p class="small muted">Nearest PHC: ${L(danger.nearestPhc.name)}</p>` : ''}
            <div class="row wrap">
              ${danger.callNumber ? html`<a class="btn btn-accent" href="tel:${danger.callNumber}">Call ${danger.callNumber}</a>` : ''}
              <button class="btn btn-soft" data-speak="${L(danger.spokenText)}">Read aloud</button>
            </div>
          </div>
          <div class="list">
            ${MATERNAL_DANGER_QUESTIONS.map((q) => html`<div class="lrow wrap">
              <span class="grow"><b>${L(q.text)}</b></span>
              <span class="row">
                <button class="btn ${answers[q.id] === 'yes' ? 'btn-accent' : 'btn-soft'}" data-ans="${q.id}:yes">Yes</button>
                <button class="btn ${answers[q.id] === 'no' ? 'btn-primary' : 'btn-soft'}" data-ans="${q.id}:no">No</button>
                <button class="btn ${answers[q.id] === 'unsure' ? 'btn-primary' : 'btn-soft'}" data-ans="${q.id}:unsure">Unsure</button>
              </span>
            </div>`)}
          </div>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-lmp]', (e, t) => { lmp = t.value; draw(); }),
      on(el, 'change', '[data-dob]', (e, t) => { childDob = t.value; draw(); }),
      on(el, 'click', '[data-ans]', (e, t) => { const [id, val] = t.dataset.ans.split(':'); answers = { ...answers, [id]: val }; draw(); }),
      on(el, 'click', '[data-speak]', (e, t) => speakText(t.dataset.speak)),
    ];
    return () => offs.forEach((f) => f());
  },
};

export const rightsPage = {
  render(el, { route }) {
    let query = '';
    const draw = () => {
      const m = query.trim() ? matchRightsQuestion(query) : null;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <section class="card">
          <h2 class="card-title">One-tap Helplines (offline info)</h2>
          <div class="row wrap">
            <a class="btn btn-accent" href="tel:181">181 Women</a>
            <a class="btn btn-accent" href="tel:112">112 Emergency</a>
            <a class="btn btn-soft" href="tel:1098">1098 Childline</a>
            <a class="btn btn-soft" href="tel:1930">1930 Cyber</a>
          </div>
        </section>
        <section class="card">
          <h2 class="card-title">Ask a Rights Question (50 curated offline Q&A)</h2>
          <div class="row wrap">
            <input class="input grow" value="${query}" data-q placeholder="e.g. workplace harassment, పని చేసే చోట వేధింపు..." />
            <button class="btn btn-primary" data-ask>Search</button>
          </div>
          ${m ? (m.confident && m.best ? html`<div class="card soft">
            <span class="chip">${m.best.legalProvision}</span>
            <b>${L(m.best.question)}</b>
            <p>${L(m.best.answer)}</p>
            <div class="row wrap">
              <button class="btn btn-soft" data-speak="${L(m.best.answer)}">Read aloud</button>
              <a class="btn btn-soft" href="${m.best.source}" target="_blank" rel="noopener">Source</a>
            </div>
            <p class="small muted">${L(m.best.disclaimer)}</p>
          </div>` : html`<div class="card soft"><p>${L(m.message)}</p></div>`) : ''}
        </section>
        <section class="card">
          <div class="list">${data.RIGHTS_QA.slice(0, 10).map((item) => html`<div class="lrow"><span class="grow"><b>${L(item.question)}</b><span>${L(item.answer)}</span></span></div>`)}</div>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-ask]', () => { query = el.querySelector('[data-q]')?.value || ''; draw(); }),
      on(el, 'click', '[data-speak]', (e, t) => speakText(t.dataset.speak)),
    ];
    return () => offs.forEach((f) => f());
  },
};
