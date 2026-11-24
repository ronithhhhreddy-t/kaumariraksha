// Home dashboard: greeting hero, live safety score, trusted circle, today's reminders, quick actions,
// the four pillars and "working today" status.
import { html, icon, mount, on, toast, fmtDist, shareOrCopy } from '../core/ui.js';
import { t, L, greeting, lang } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, isDemo } from '../core/settings.js';
import { GROUPS, ROUTES } from '../routes.js';
import { ticks, avatar, cluster, statusTag } from '../components/widgets.js';
import { scoreHere } from '../core/reports.js';
import * as loc from '../core/location.js';
import { dueVaccineCount, missingDocCount } from '../core/badges.js';
import { vaccineStatus } from '../data/health.js';
import { contactsInOrder, buildMessage } from '../core/alerts.js';
import { L as Lx } from '../core/i18n.js';

const PILLAR_COPY = {
  shield: { en: 'SOS, Safe Mode, Walk With Me', te: 'SOS, సేఫ్ మోడ్, నాతో నడువు', hi: 'SOS, सेफ़ मोड, मेरे साथ चलो' },
  map: { en: 'Heatmap, help points, trips', te: 'హీట్‌మ్యాప్, సహాయ కేంద్రాలు, ప్రయాణాలు', hi: 'हीटमैप, सहायता केंद्र, यात्राएँ' },
  mother: { en: 'Danger signs, vaccines, mood', te: 'ప్రమాద సంకేతాలు, టీకాలు, మనసు', hi: 'खतरे के संकेत, टीके, मन' },
  yojana: { en: 'Schemes you are entitled to', te: 'మీకు అర్హత ఉన్న పథకాలు', hi: 'आपकी हक़ की योजनाएँ' },
  sakhi: { en: 'Rights, journal, vault', te: 'హక్కులు, డైరీ, వాల్ట్', hi: 'अधिकार, डायरी, वॉल्ट' },
};

function reminders() {
  const out = [];
  const given = store.get('vaccineGiven') || {};
  for (const c of store.list('children')) {
    if (!c.dob) continue;
    const next = vaccineStatus(c, given).find((v) => !v.done);
    if (next) {
      const when = next.days < 0 ? `${-next.days} days overdue` : next.days === 0 ? 'today' : `in ${next.days} days`;
      out.push({ icon: 'syringe', tone: next.status === 'overdue' ? 'accent' : next.status === 'due' ? 'warn' : 'info', title: `${c.name}: ${L(next.visit.label)} vaccines`, sub: `${next.visit.doses.slice(0, 3).join(', ')}${next.visit.doses.length > 3 ? '…' : ''} · ${when}`, href: '#/mother/vaccines' });
    }
  }
  const trip = store.list('trips').find((x) => x.status === 'active');
  if (trip) out.push({ icon: 'car', tone: 'sky', title: `Trip to ${trip.to?.name || 'destination'} is being watched`, sub: trip.plate ? `Vehicle ${trip.plate}` : 'Live route watch', href: '#/map/trip' });
  const missed = store.get('checkinMissed') || 0;
  if (missed) out.push({ icon: 'bell-ring', tone: 'accent', title: `${missed} missed safety check-in`, sub: 'Tap to review', href: '#/map' });
  const docs = missingDocCount();
  if (docs) out.push({ icon: 'clipboard', tone: 'warn', title: `${docs} document${docs > 1 ? 's' : ''} missing for your applications`, sub: 'Yojana · My applications', href: '#/yojana/applications' });
  const lastMood = store.list('moods')[0];
  if (!lastMood || Date.now() - lastMood.createdAt > 7 * 86400_000) out.push({ icon: 'smile', tone: 'ok', title: 'Weekly Manasu check-in', sub: 'Two minutes, just for you', href: '#/mother/manasu' });
  out.push({ icon: 'notebook-pen', tone: '', title: 'Write in your safety journal', sub: 'Encrypted on this phone', href: '#/sakhi/journal' });
  return out;
}

export const home = {
  render(el) {
    const s = settings();
    const contacts = contactsInOrder();
    const sc = scoreHere();
    const fix = loc.current();
    const dues = dueVaccineCount();
    const rem = reminders();
    const now = new Date();
    const dateStr = now.toLocaleDateString(lang() === 'en' ? 'en-IN' : `${lang()}-IN`, { weekday: 'short', day: 'numeric', month: 'short' });
    const bandWord = sc.band === 'green' ? t('safe') : sc.band === 'amber' ? t('careful') : t('unsafe');
    const statusCounts = ROUTES.filter((r) => !r.hidden).reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {});
    const total = Object.values(statusCounts).reduce((a, b) => a + b, 0);

    mount(el, html`
      <div class="page">
        <h1 class="sr-only" tabindex="-1" data-page-title>${L({ en: 'Home', te: 'హోమ్', hi: 'होम' })} · MOTHER:001</h1>
        <div class="grid g-hero">
          <section class="card grad g-sky roomy home-hero" aria-label="Today">
            <div class="row between">
              <span class="h3" style="color:#fff">${dateStr}</span>
              <a class="ib glass-ib" href="#/shield/contacts" aria-label="Trusted contacts">${icon('bell')}<span class="badge-dot" style="border-color:#0b2785"></span></a>
            </div>
            <p class="sentence">
              ${greeting()}, ${s.name}! <span class="soft">You have</span>
              <span class="inline-chip">${icon('list-checks')} ${rem.length} reminders</span> <span class="soft">today${dues ? html`, including` : ''}</span>
              ${dues ? html`<span class="inline-chip">${icon('syringe')} ${dues} vaccine${dues > 1 ? 's' : ''}</span>` : ''}<span class="soft">.</span>
              <span class="inline-chip">${icon('users')} ${contacts.length} people</span> <span class="soft">are ready to help.</span>
            </p>
            <div>
              <div class="row wrap" style="gap:10px">
                <a class="btn btn-white" href="#/shield/walk">${icon('footprints')} Walk With Me</a>
                <button class="btn btn-glass" data-share>${icon('share-2')} Share live location</button>
              </div>
              <div class="meta mt-4"><span>Area: <b>${bandWord}</b></span><span>Mode: <b>${isDemo() ? t('demoMode') : 'Live'}</b></span><span>Network: <b>${navigator.onLine ? t('online') : t('offline')}</b></span></div>
            </div>
          </section>

          <a class="card grad g-dusk roomy score-card" href="#/map" aria-label="${t('amISafe')} ${sc.score} out of 100">
            <div>
              <div class="hero-title">${t('amISafe')}</div>
              <div class="hero-sub">${fix.demo ? 'Dwaraka Nagar · simulated location' : loc.fmtCoord(fix)}</div>
            </div>
            <div class="score-row">
              <span class="big"><span data-count="${sc.score}">0</span><span class="dim">/100</span></span>
              <span class="score-label">${t('safetyScore')} · ${bandWord}</span>
            </div>
            ${ticks(sc.score, { count: 46 })}
            <div class="score-foot"><span>${sc.reasons[0]?.text || 'All clear'}</span><span>Help: <b>${fmtDist(sc.nearestDist)}</b></span></div>
          </a>
        </div>

        <div class="pills rise" aria-label="${t('trustedCircle')}">
          <a class="pill" href="#/shield/contacts">${icon('plus')} Add</a>
          ${contacts.map((c, i) => html`<a class="pill avatar-pill" href="#/shield/contacts">${avatar(c.name, { size: 'xs' })} ${c.name} <span class="pct">${i + 1}${['st', 'nd', 'rd'][i] || 'th'} · ${c.relation}</span></a>`)}
        </div>

        <div class="grid g-hero-3">
          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('calendar-check')} ${t('today')}</h2><span class="badge ink">${rem.length}</span></div>
            <div class="list">
              ${rem.slice(0, 5).map((r) => html`<a class="lrow" href="${r.href}"><span class="tile ${r.tone}">${icon(r.icon)}</span><span class="grow"><b>${r.title}</b><span>${r.sub}</span></span>${icon('chevron-right', 'class="chev"')}</a>`)}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><h2 class="card-title">${icon('zap')} ${t('quickActions')}</h2></div>
            <div class="qa-grid">
              <a class="qa" href="#/shield/fake-call"><span class="tile accent">${icon('phone-incoming')}</span><span><b>Fake call</b><small>Leave safely</small></span></a>
              <a class="qa" href="#/shield/helplines"><span class="tile">${icon('phone-call')}</span><span><b>Helplines</b><small>112 · 181 · 1098</small></span></a>
              <a class="qa" href="#/shield/safe-mode"><span class="tile info">${icon('audio-lines')}</span><span><b>Safe Mode</b><small>Sound watch</small></span></a>
              <a class="qa" href="#/map/report"><span class="tile warn">${icon('flag')}</span><span><b>Report</b><small>Anonymous</small></span></a>
              <a class="qa" href="#/sakhi/scam"><span class="tile sky">${icon('scan-search')}</span><span><b>Scam check</b><small>Before you pay</small></span></a>
              <a class="qa" href="#/map/trip"><span class="tile">${icon('car')}</span><span><b>Cab watch</b><small>Log the vehicle</small></span></a>
              <a class="qa" href="#/mother/danger-signs"><span class="tile accent">${icon('heart-pulse')}</span><span><b>Danger signs</b><small>Mother & baby</small></span></a>
              <a class="qa" href="#/shield/offline"><span class="tile ok">${icon('wifi-off')}</span><span><b>No signal</b><small>Offline layers</small></span></a>
            </div>
          </section>

          <section class="card grad g-violet circle-card">
            <div class="cluster-wrap">${cluster(contacts.length ? contacts.map((c) => c.name).concat(['Sakhi', 'ASHA', '181']) : ['You'])}</div>
            <div class="glass glass-panel">
              <div class="row between"><h2 class="hero-title" style="font-size:1.35rem">${t('trustedCircle')}</h2><a class="ib glass-ib sm" href="#/shield/contacts" aria-label="Manage contacts">${icon('plus')}</a></div>
              <div class="list mt-3">
                ${contacts.slice(0, 3).map((c, i) => html`<div class="lrow"><span class="grow"><b style="color:rgba(255,255,255,.75);font-weight:500">${c.name} · ${c.relation}</b></span><span class="val">#${i + 1}</span></div>`)}
              </div>
              <button class="btn btn-white btn-sm mt-3" data-test>${icon('send')} Send test alert</button>
            </div>
          </section>
        </div>

        <div class="pillar-row">
          ${GROUPS.filter((g) => PILLAR_COPY[g.id]).map((g, i) => html`<a class="card grad ${g.grad} pillar" href="#${g.path}">
            <div class="row between"><span class="pn">0${i + 1} · ${L(g.pillar)}</span><span class="ib glass-ib sm">${icon(g.icon)}</span></div>
            <div><h3>${L(g.title)}</h3><p>${L(PILLAR_COPY[g.id])}</p></div>
          </a>`)}
        </div>

        <section class="card">
          <div class="card-head"><h2 class="card-title">${icon('badge-check')} Working today</h2><a class="btn btn-ghost btn-sm" href="#/settings/about">${t('seeAll')} ${icon('arrow-right')}</a></div>
          <div class="row wrap" style="gap:28px">
            <div><span class="mid-num" data-count="${statusCounts.ok || 0}">0</span><span class="mid-num"><span class="dim">/${total}</span></span><div class="small muted mt-1">pages work today on the web</div></div>
            <div><span class="mid-num" data-count="${statusCounts.demo || 0}">0</span><div class="small muted mt-1">with a labelled simulator</div></div>
            <div><span class="mid-num" data-count="${statusCounts.android || 0}">0</span><div class="small muted mt-1">need the Android app</div></div>
            <div class="grow" style="min-width:220px">${ticks(Math.round(((statusCounts.ok || 0) / total) * 100), { count: 40, cls: 'sm' })}<div class="row between xs muted mt-2">${statusTag('ok')}${statusTag('demo')}${statusTag('android')}</div></div>
          </div>
        </section>
      </div>`);

    const offShare = on(el, 'click', '[data-share]', async () => {
      const f = await loc.locate();
      await shareOrCopy({ title: 'My live location', text: `${settings().name} is sharing location: ${loc.mapsLink(f)}`, url: '' });
    });
    const offTest = on(el, 'click', '[data-test]', () => {
      const msg = buildMessage();
      store.add('testAlerts', { msg });
      toast(isDemo() ? `Demo: test alert to ${contacts.length} contacts — nobody was disturbed` : 'Test alert prepared', 'ok', { iconName: 'send' });
    });
    void Lx;
    return () => { offShare(); offTest(); };
  },
};
