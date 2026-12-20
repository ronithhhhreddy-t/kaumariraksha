// Account & first-run pages (v4): login (phone OTP · email magic link / code · Apple · guest), the 12-step
// onboarding, notifications, help centre, legal library, and the public live-tracking page for contacts.
// Nothing here fakes success: codes are checked by Supabase Auth, permissions show the browser's real state,
// the readiness checklist is green only for things that are actually set up, and the tracking page shows
// "not available" for expired or unknown links.
import { html, icon, mount, on, toast, askPin, ago, haptic } from '../core/ui.js';
import { L, lang, setLang, LANGS } from '../core/i18n.js';
import * as store from '../core/store.js';
import { settings, setSetting, patchSettings, isDemo } from '../core/settings.js';
import { pageHead, empty } from '../components/widgets.js';
import { makePinRecord, checkPin } from '../core/crypto.js';
import { enableMotion } from '../core/triggers.js';
import { pinProblems, PIN_PROBLEM_TEXT, sakhi } from '@mother/core';
import * as acct from '../core/account.js';
import { navigate } from '../router.js';

const T = (en, te, hi) => ({ en, te, hi });
const tr = (o) => L(o);

/* ═════════════════════════ Login ═════════════════════════ */
export const login = {
  render(el) {
    let mode = 'phone';
    let phone = '';
    let email = '';
    let sentAt = 0;
    let busy = false;
    let err = '';
    let info = '';
    let tick = null;
    let qlPick = ''; // Quick Login choice survives redraws (busy state, errors)
    const next = new URLSearchParams(location.hash.split('?')[1] || '').get('next') || (settings().onboarding?.done ? '/home' : '/welcome');
    const cooldown = () => Math.max(0, acct.OTP_COOLDOWN_S - Math.floor((Date.now() - sentAt) / 1000));
    const draw = () => {
      const configured = acct.authConfigured();
      mount(el, html`<div class="auth-page">
        <div class="auth-card card roomy">
          <div class="auth-brand">${logoMark('lg')}<div><div class="brand-name auth-name">MOTHER<span>:001</span></div><div class="xs muted">Kaumari Raksha · Protect · Locate · Nurture · Empower</div></div></div>
          <h1 class="h2" data-page-title tabindex="-1">${tr(T('Welcome', 'స్వాగతం', 'स्वागत है'))}</h1>
          <p class="small ink2">${tr(T('An account is optional. SOS, Safe Map, Sakhi and your vault work without one, even offline.', 'ఖాతా అవసరం లేదు. SOS, సేఫ్ మ్యాప్, సఖి, వాల్ట్ ఆఫ్‌లైన్‌లో కూడా పనిచేస్తాయి.', 'खाता ज़रूरी नहीं। SOS, सेफ़ मैप, सखी और वॉल्ट बिना खाते के, ऑफ़लाइन भी चलते हैं।'))}</p>
          <div class="auth-langs" role="group" aria-label="Language">${LANGS.map((l) => html`<button class="chip ${l.code === lang() ? 'on' : ''}" data-lang="${l.code}" aria-pressed="${l.code === lang()}">${l.name}</button>`)}</div>
          ${configured ? html`
            <div class="seg-tabs" role="tablist">
              <button role="tab" aria-selected="${mode === 'phone'}" data-mode="phone">${icon('smartphone')} Phone</button>
              <button role="tab" aria-selected="${mode !== 'phone'}" data-mode="email">${icon('mail')} Email</button>
            </div>
            ${mode === 'phone' ? html`
              <label class="field"><span>Mobile number</span><input class="input" data-phone inputmode="tel" autocomplete="tel" placeholder="98xxx xxxxx" value="${phone}" ${sentAt ? 'disabled' : ''}></label>
              ${sentAt ? html`<label class="field"><span>6-digit code sent by SMS</span><input class="input otp" data-code inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></label>
                <button class="btn btn-block" data-verify ${busy ? 'disabled' : ''}>${icon('log-in')} Verify and sign in</button>
                <button class="btn btn-ghost btn-block" data-resend ${cooldown() || busy ? 'disabled' : ''}>${cooldown() ? `Resend code in ${cooldown()} s` : 'Resend code'}</button>
                <button class="linkish small" data-change>Use a different number</button>`
              : html`<button class="btn btn-block" data-send ${busy ? 'disabled' : ''}>${icon('send')} Send code</button>`}`
            : html`
              <label class="field"><span>Email</span><input class="input" data-email type="email" autocomplete="email" placeholder="you@example.com" value="${email}" ${sentAt ? 'disabled' : ''}></label>
              ${sentAt ? html`<p class="small ink2">We sent a sign-in link. Open it on this device — or type the 6-digit code from the same email.</p>
                <label class="field"><span>Code from the email (optional)</span><input class="input otp" data-ecode inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></label>
                <button class="btn btn-block" data-everify ${busy ? 'disabled' : ''}>${icon('log-in')} Verify code</button>
                <button class="btn btn-ghost btn-block" data-eresend ${cooldown() || busy ? 'disabled' : ''}>${cooldown() ? `Send again in ${cooldown()} s` : 'Send the link again'}</button>`
              : html`<button class="btn btn-block" data-magic ${busy ? 'disabled' : ''}>${icon('mail')} Email me a sign-in link</button>`}`}
            ${acct.appleEnabled() ? html`<button class="btn btn-dark btn-block" data-apple>${icon('apple')} Sign in with Apple</button>` : ''}
          ` : html`<div class="banner warn" role="status">${icon('info')}<span>Accounts are not configured in this build (no Supabase project). Continue as a guest — everything stays on this device.</span></div>`}
          ${err ? html`<p class="hint bad" role="alert">${err}</p>` : ''}${info ? html`<p class="hint ok" role="status">${info}</p>` : ''}
          <div class="auth-or"><span>or</span></div>
          <button class="btn btn-ghost btn-block" data-guest>${icon('shield')} Continue as a guest (offline)</button>
          ${acct.quickLoginPersonas().length ? html`<details class="card soft mt-3" data-ql-box ${qlPick ? 'open' : ''}>
            <summary class="row" style="gap:8px;cursor:pointer">${icon('key-round')}<b class="grow">Quick Login / Test Accounts</b><span class="tag tag-warn">STAGING</span></summary>
            <label class="field mt-3"><span>Test account</span><select class="input" data-ql>${acct.quickLoginPersonas().map((p) => html`<option value="${p.id}" ${p.id === qlPick ? 'selected' : ''}>${p.name} — ${p.scenario}</option>`)}</select></label>
            <button class="btn btn-block" data-ql-go ${busy ? 'disabled' : ''}>${icon('log-in')} Sign in as this test account</button>
            <p class="xs muted">Synthetic accounts on the staging server; never in a production build. Demo mode stays on: no real SMS or calls.</p>
          </details>` : ''}
          <p class="xs muted auth-legal">By signing in you agree that your profile, trusted contacts and the SOS incidents you choose to share are stored in India-region servers to deliver the service. Sakhi conversations, PINs, recordings and your vault never leave this device. You can export or erase your data at any time (DPDP Act 2023). <a href="#/help?focus=privacy">Privacy & terms</a></p>
        </div>
      </div>`);
      el.querySelector('[data-code],[data-ecode],[data-phone],[data-email]')?.focus();
    };
    const run = async (fn) => {
      if (busy) return;
      busy = true; err = ''; info = ''; draw();
      try { await fn(); } catch (e) { err = acct.authErrorText(e); } finally { busy = false; draw(); }
    };
    const done = () => { toast('Signed in', 'ok', { iconName: 'badge-check' }); acct.syncProfile().catch(() => {}); navigate(next); };
    draw();
    tick = setInterval(() => { if (sentAt && cooldown() >= 0) { const b = el.querySelector('[data-resend],[data-eresend]'); if (b) { b.disabled = cooldown() > 0 || busy; b.textContent = cooldown() ? `Resend in ${cooldown()} s` : 'Resend'; } } }, 1000);
    const offs = [
      on(el, 'click', '[data-lang]', (e, b) => { setLang(b.dataset.lang); draw(); }),
      on(el, 'click', '[data-mode]', (e, b) => { mode = b.dataset.mode; sentAt = 0; err = ''; info = ''; draw(); }),
      on(el, 'click', '[data-send],[data-resend]', () => run(async () => {
        const p = acct.normalisePhone(el.querySelector('[data-phone]')?.value ?? phone);
        if (!p) { err = 'Enter a 10-digit Indian mobile number.'; return; }
        phone = p; await acct.sendPhoneOtp(p); sentAt = Date.now(); info = `Code sent to ${p}.`;
      })),
      on(el, 'click', '[data-change]', () => { sentAt = 0; draw(); }),
      on(el, 'change', '[data-ql]', (e, sel) => { qlPick = sel.value; }),
      on(el, 'click', '[data-ql-go]', () => { qlPick = String(el.querySelector('[data-ql]')?.value || qlPick); run(async () => { // read before run() redraws the form
        const p = await acct.quickLogin(qlPick);
        toast(`Signed in as ${p.name} (test account)`, 'ok', { iconName: 'badge-check' }); navigate(next);
      }); }),
      on(el, 'click', '[data-verify]', () => run(async () => {
        const code = String(el.querySelector('[data-code]')?.value || '').trim();
        if (!/^\d{6}$/.test(code)) { err = 'Enter the 6-digit code.'; return; }
        await acct.verifyPhoneOtp(phone, code); done();
      })),
      on(el, 'click', '[data-magic],[data-eresend]', () => run(async () => {
        const v = String(el.querySelector('[data-email]')?.value ?? email).trim();
        if (!acct.validEmail(v)) { err = 'Enter a valid email address.'; return; }
        email = v; await acct.sendMagicLink(v); sentAt = Date.now(); info = `Link sent to ${v}.`;
      })),
      on(el, 'click', '[data-everify]', () => run(async () => {
        const code = String(el.querySelector('[data-ecode]')?.value || '').trim();
        if (!/^\d{6}$/.test(code)) { err = 'Enter the 6-digit code from the email.'; return; }
        const sb = await acct.getClient();
        const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error) throw error;
        done();
      })),
      on(el, 'click', '[data-apple]', () => run(() => acct.signInWithApple())),
      on(el, 'click', '[data-guest]', () => { acct.continueAsGuest(); navigate(next); }),
    ];
    return () => { clearInterval(tick); offs.forEach((f) => f()); };
  },
};

export const logoMark = (size = '') => html`<span class="logo-mark ${size}" aria-hidden="true"><svg viewBox="0 0 48 48"><defs><linearGradient id="lm-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6a88"/><stop offset="1" stop-color="#6e56cf"/></linearGradient></defs><rect width="48" height="48" rx="15" fill="url(#lm-g)"/><path d="M13 33V16l11 11 11-11v17" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

/* ═════════════════════════ Onboarding (5 steps — Phase-2 R5.3) ═════════════════════════ */
const STEPS = ['language', 'welcome', 'contacts', 'permissions', 'done'];
const DISTRICTS = ['Visakhapatnam', 'Anakapalli', 'Alluri Sitharama Raju', 'Other — Andhra Pradesh', 'Other — Telangana', 'Other state'];

/** What is really set up. Used by the onboarding checklist and the dashboard (never a fake green). */
export function readiness() {
  const s = settings();
  const contacts = store.list('contacts').filter((c) => !c.demo);
  return [
    { key: 'contact', ok: contacts.length >= 1, label: T('At least one trusted contact', 'కనీసం ఒక నమ్మకమైన కాంటాక్ట్', 'कम से कम एक भरोसेमंद संपर्क'), href: '#/shield/contacts' },
    { key: 'pins', ok: Boolean(s.pins?.real && s.pins?.duress), label: T('Normal PIN and duress PIN', 'సాధారణ PIN, ఒత్తిడి PIN', 'सामान्य PIN और दबाव PIN'), href: '#/settings/security' },
    { key: 'location', ok: s.permState?.geolocation === 'granted', label: T('Location allowed', 'లొకేషన్ అనుమతి', 'लोकेशन की अनुमति'), href: '#/settings/permissions' },
    { key: 'medical', ok: Boolean(s.medical?.blood), label: T('Medical ID (optional)', 'మెడికల్ ID (ఐచ్ఛికం)', 'मेडिकल ID (वैकल्पिक)'), href: '#/settings?focus=medical', optional: true },
    { key: 'drill', ok: Boolean(s.drillDoneAt), label: T('Practice SOS drill done', 'SOS అభ్యాసం పూర్తి', 'SOS अभ्यास पूरा'), href: '#/welcome' },
    { key: 'demo', ok: !s.demo, label: T('Demo mode off (real contacts get real alerts)', 'డెమో మోడ్ ఆఫ్', 'डेमो मोड बंद'), href: '#/settings/demo', optional: true },
  ];
}

const PERMS = [
  { id: 'geolocation', icon: 'map-pin', title: T('Location', 'లొకేషన్', 'लोकेशन'), why: T('Sends your position to your trusted contacts only during an SOS or a trip you start, and finds the nearest help.', 'SOS లేదా మీరు మొదలుపెట్టిన ప్రయాణంలో మాత్రమే మీ స్థానం పంపుతుంది.', 'सिर्फ़ SOS या आपकी शुरू की गई यात्रा में आपकी जगह भेजता है।') },
  { id: 'notifications', icon: 'bell', title: T('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), why: T('Check-ins ("Are you okay?"), vaccine reminders and replies from your contacts.', 'చెక్-ఇన్‌లు, టీకా రిమైండర్లు, మీ వాళ్ల సమాధానాలు.', 'चेक-इन, टीके के रिमाइंडर और आपके संपर्कों के जवाब।') },
  { id: 'microphone', icon: 'mic', title: T('Microphone & speech', 'మైక్ & మాట', 'माइक और आवाज़'), why: T('Talk to Sakhi, voice SOS and Safe Mode — only when you turn them on. Audio is processed on this device.', 'సఖితో మాట్లాడటానికి, వాయిస్ SOS — మీరు ఆన్ చేసినప్పుడే. ఆడియో ఈ పరికరంలోనే.', 'सखी से बात, वॉइस SOS — सिर्फ़ जब आप चालू करें। आवाज़ इसी डिवाइस पर।') },
  { id: 'motion', icon: 'vibrate', title: T('Motion sensors', 'మోషన్ సెన్సార్లు', 'मोशन सेंसर'), why: T('Shake-to-SOS and fall detection, where the device supports it.', 'ఊపితే SOS, పడిపోవడం గుర్తింపు — పరికరం సపోర్ట్ చేస్తే.', 'हिलाने पर SOS और गिरने की पहचान — जहाँ समर्थित।') },
];

async function permState(id) {
  try {
    if (id === 'motion') return typeof DeviceMotionEvent === 'undefined' ? 'unsupported' : typeof DeviceMotionEvent.requestPermission === 'function' ? (settings().permState?.motion || 'prompt') : 'granted';
    if (id === 'notifications') return 'Notification' in window ? (Notification.permission === 'default' ? 'prompt' : Notification.permission) : 'unsupported';
    return (await navigator.permissions.query({ name: id })).state;
  } catch { return 'unknown'; }
}

export const welcome = {
  render(el) {
    const ob = () => settings().onboarding || { step: 0, done: false, skipped: [] };
    const go = (step) => { patchSettings({ onboarding: { ...ob(), step: Math.max(0, Math.min(STEPS.length - 1, step)) } }); draw(); el.querySelector('[data-page-title]')?.focus(); };
    const skip = (step) => patchSettings({ onboarding: { ...ob(), skipped: [...new Set([...(ob().skipped || []), STEPS[step]])] } });
    const perm = {};
    let drill = null;
    const draw = async () => {
      const i = ob().step || 0;
      const id = STEPS[i];
      const s = settings();
      const progress = Math.round((i / (STEPS.length - 1)) * 100);
      const nav = (opts = {}) => html`<div class="ob-nav">
        ${i > 0 ? html`<button class="btn btn-ghost" data-back>${icon('chevron-left')} ${tr(T('Back', 'వెనక్కి', 'पीछे'))}</button>` : html`<span></span>`}
        <span class="grow"></span>
        ${opts.skip ? html`<button class="btn btn-ghost" data-skip>${tr(T('Skip for now', 'ఇప్పుడు వద్దు', 'अभी छोड़ें'))}</button>` : ''}
        <button class="btn" data-next ${opts.disabled ? 'disabled' : ''}>${opts.label || tr(T('Continue', 'కొనసాగించు', 'आगे'))} ${icon('chevron-right')}</button></div>`;
      let body = '';
      if (id === 'language') {
        body = html`<h1 class="h1" data-page-title tabindex="-1">Choose your language · భాష ఎంచుకోండి · भाषा चुनें</h1>
          <div class="ob-langs">${LANGS.map((l) => html`<button class="ob-lang ${l.code === lang() ? 'on' : ''}" data-pick-lang="${l.code}" aria-pressed="${l.code === lang()}"><b>${l.name}</b><span>${{ en: 'Hello, I am here to help', te: 'నమస్తే, నేను మీకు సహాయం చేస్తాను', hi: 'नमस्ते, मैं आपकी मदद के लिए हूँ' }[l.code] || ''}</span>${icon('volume-2', 'class="ob-speak"')}</button>`)}</div>
          <p class="small muted">Sakhi also understands Tenglish and Hinglish. You can change this any time in Settings.</p>${nav()}`;
      } else if (id === 'welcome') {
        body = html`<div class="ob-hero">${logoMark('xl')}<h1 class="h1" data-page-title tabindex="-1">Kaumari Raksha</h1><p class="lead">${tr(T('Built for the worst moment: no internet, low battery, an abuser in the room. SOS texts your people without internet, a duress PIN fakes a cancel, and the AI runs on this device.', 'చెత్త క్షణం కోసం తయారు చేశాం: ఇంటర్నెట్ లేకపోయినా SOS SMS వెళ్తుంది, ఒత్తిడి PIN రద్దు చేసినట్లు చూపిస్తుంది, AI ఈ పరికరంలోనే.', 'सबसे बुरे पल के लिए बना: बिना इंटरनेट SOS SMS, दबाव PIN नकली रद्द दिखाता है, AI इसी डिवाइस पर।'))}</p>
          <p class="small muted">${tr(T('Setup takes about 3 minutes. Everything except your language can be skipped.', 'సెటప్ సుమారు 3 నిమిషాలు. భాష తప్ప మిగతావన్నీ దాటవేయవచ్చు.', 'सेटअप लगभग 3 मिनट। भाषा के सिवा सब छोड़ सकती हैं।'))}</p>
          ${isDemo() ? html`<button class="btn btn-ghost" data-demo-profile>${icon('wand-sparkles')} Use the demo profile instead (judges / testing)</button>` : ''}</div>${nav({ label: tr(T('Start setup', 'సెటప్ మొదలు', 'सेटअप शुरू')) })}`;
      } else if (id === 'pillars') {
        const P = [['shield', 'g-rose', T('Protect', 'రక్షణ', 'सुरक्षा'), T('SOS (hold 3 s), silent SOS, voice word, duress PIN, Walk With Me, fake call.', 'SOS, నిశ్శబ్ద SOS, వాయిస్ పదం, ఒత్తిడి PIN, నాతో నడువు.', 'SOS, साइलेंट SOS, वॉइस शब्द, दबाव PIN, मेरे साथ चलो।')],
          ['map', 'g-dusk', T('Locate', 'స్థానం', 'स्थान'), T('Live location for your contacts, help points, safe spaces, trips.', 'మీ వాళ్లకు లైవ్ లొకేషన్, సహాయ కేంద్రాలు, ప్రయాణాలు.', 'संपर्कों के लिए लाइव लोकेशन, सहायता केंद्र, यात्राएँ।')],
          ['baby', 'g-peach', T('Nurture', 'సంరక్షణ', 'देखभाल'), T('Pregnancy, danger signs (MCP card), vaccines, Manasu, ASHA.', 'గర్భం, ప్రమాద సంకేతాలు, టీకాలు, మనసు, ఆశా.', 'गर्भावस्था, खतरे के संकेत, टीके, मनसु, आशा।')],
          ['sparkles', 'g-mint', T('Empower', 'సాధికారత', 'सशक्तिकरण'), T('Sakhi (our own on-device AI), laws, schemes, complaints, vault.', 'సఖి (మా సొంత AI), చట్టాలు, పథకాలు, ఫిర్యాదులు, వాల్ట్.', 'सखी (हमारा अपना AI), कानून, योजनाएँ, शिकायत, वॉल्ट।')]];
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Four pillars', 'నాలుగు స్తంభాలు', 'चार स्तंभ'))}</h1>
          <div class="ob-pillars">${P.map(([ic, g, t1, d]) => html`<div class="card grad ${g} ob-pillar">${icon(ic)}<b>${tr(t1)}</b><span>${tr(d)}</span></div>`)}</div>${nav()}`;
      } else if (id === 'profile') {
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('About you', 'మీ గురించి', 'आपके बारे में'))}</h1>
          <p class="small muted">${tr(T('All optional. Stored on this device; synced only if you create an account.', 'అన్నీ ఐచ్ఛికం. ఈ పరికరంలోనే.', 'सब वैकल्पिक। इसी डिवाइस पर।'))}</p>
          <div class="grid g-2">
            <label class="field"><span>Name (shown in your SOS message)</span><input class="input" data-f="name" maxlength="80" value="${s.name === 'Sravani' && s.seeded ? '' : s.name}" autocomplete="given-name"></label>
            <label class="field"><span>Age group</span><select class="select" data-f="ageGroup">${['', '18-25', '26-35', '36-50', '50+', 'under18'].map((a) => html`<option value="${a}" ${s.ageGroup === a ? 'selected' : ''}>${a ? (a === 'under18' ? 'Under 18' : a) : 'Prefer not to say'}</option>`)}</select></label>
            <label class="field"><span>Language for SOS messages to your contacts</span><select class="select" data-f="voiceLang">${LANGS.map((l) => html`<option value="${l.code}" ${s.voiceLang === l.code ? 'selected' : ''}>${l.name}</option>`)}</select></label>
            <label class="field"><span>District</span><select class="select" data-f="district">${['', ...DISTRICTS].map((d) => html`<option value="${d}" ${s.district === d ? 'selected' : ''}>${d || 'Choose…'}</option>`)}</select></label>
          </div>
          <label class="field"><span>Profile photo (optional, stays on this device)</span><input class="input" type="file" accept="image/*" data-photo></label>
          ${acct.authConfigured() && !acct.currentSession() ? html`<div class="card soft row-top">${icon('user-round')}<p class="small ink2 grow">Want your contacts and incidents backed up? <a href="#/login?next=/welcome">Create an account</a> — or stay a guest.</p></div>` : ''}
          ${nav({ skip: true })}`;
      } else if (id === 'contacts') {
        const cs = store.list('contacts').filter((c) => !c.demo);
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Trusted contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क'))}</h1>
          <p class="small ink2">${tr(T('They get your SOS in this order, one every 2 minutes, until someone says “I am on my way”.', 'ఈ క్రమంలో, ప్రతి 2 నిమిషాలకు ఒకరికి — ఎవరైనా “వస్తున్నా” అనే వరకు.', 'इसी क्रम में, हर 2 मिनट में एक को — जब तक कोई “आ रही/रहा हूँ” न कहे।'))}</p>
          <div class="list">${cs.map((c, k) => html`<div class="lrow card"><span class="tile">${k + 1}</span><span class="grow"><b>${c.name}</b><span>${c.relation || ''} · ${c.phone}</span></span><button class="ib sm" data-del-contact="${c.id}" aria-label="Remove ${c.name}">${icon('trash-2')}</button></div>`)}</div>
          ${cs.length < 5 ? html`<div class="card stack"><div class="grid g-3">
            <label class="field"><span>Name</span><input class="input" data-cname maxlength="60"></label>
            <label class="field"><span>Mobile number</span><input class="input" data-cphone inputmode="tel" placeholder="98xxx xxxxx"></label>
            <label class="field"><span>Relation</span><input class="input" data-crel maxlength="30" placeholder="Amma, brother, friend…"></label></div>
            <button class="btn btn-ghost" data-add-contact>${icon('user-plus')} Add contact</button></div>` : ''}
          ${store.list('contacts').some((c) => c.demo) ? html`<p class="xs muted">The demo contacts (Lakshmi, Ravi, Priya) are removed when you add your own.</p>` : ''}
          ${nav({ skip: !cs.length })}`;
      } else if (id === 'medical') {
        const consent = Boolean(s.consents?.medical_local?.granted);
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Medical ID', 'మెడికల్ ID', 'मेडिकल ID'))}</h1>
          <label class="lrow card"><span class="grow"><b>Keep medical details for responders</b><span>Stored encrypted on this device and added to a medical SOS. Not shared otherwise. You can delete it any time.</span></span>
            <span class="switch ok"><input type="checkbox" data-med-consent ${consent ? 'checked' : ''} aria-label="Allow medical details"><span class="track"></span><span class="knob"></span></span></label>
          ${consent ? html`<div class="grid g-2">
            <label class="field"><span>Blood group</span><select class="select" data-med="blood">${['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => html`<option value="${b}" ${s.medical.blood === b ? 'selected' : ''}>${b || 'Not set'}</option>`)}</select></label>
            <label class="field"><span>Allergies</span><input class="input" data-med="allergies" maxlength="120" value="${s.medical.allergies}"></label>
            <label class="field"><span>Existing conditions</span><input class="input" data-med="conditions" maxlength="120" value="${s.medical.conditions}"></label>
            <label class="field"><span>Pregnant?</span><select class="select" data-med="pregnant"><option value="">Prefer not to say</option><option value="yes" ${s.medical.pregnant === 'yes' ? 'selected' : ''}>Yes</option><option value="no" ${s.medical.pregnant === 'no' ? 'selected' : ''}>No</option></select></label>
            ${s.medical.pregnant === 'yes' ? html`<label class="field"><span>Due date</span><input class="input" type="date" data-med="dueDate" value="${s.medical.dueDate || ''}"></label>` : ''}
            <label class="field"><span>Emergency note for responders</span><input class="input" data-med="notes" maxlength="160" value="${s.medical.notes}"></label></div>` : ''}
          ${nav({ skip: true })}`;
      } else if (id === 'permissions') {
        for (const p of PERMS) perm[p.id] = await permState(p.id);
        patchSettings({ permState: { ...(settings().permState || {}), ...perm } });
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Permissions — and why', 'అనుమతులు — ఎందుకు', 'अनुमतियाँ — क्यों'))}</h1>
          <p class="small ink2">${tr(T('None is required. Allow only what you want; you can change it later.', 'ఏదీ తప్పనిసరి కాదు.', 'कोई ज़रूरी नहीं।'))}</p>
          <div class="list">${PERMS.map((p) => { const st = perm[p.id]; return html`<div class="card lrow"><span class="tile ${st === 'granted' ? 'ok' : ''}">${icon(p.icon)}</span><span class="grow"><b>${tr(p.title)}</b><span>${tr(p.why)}</span></span>
            <span class="tag ${st === 'granted' ? 'tag-ok' : st === 'denied' ? 'tag-danger' : 'tag-plan'}">${st}</span>${st === 'prompt' || st === 'unknown' ? html`<button class="btn btn-sm" data-allow="${p.id}">Allow</button>` : ''}</div>`; })}</div>
          ${Object.values(perm).includes('denied') ? html`<p class="hint">Blocked earlier? Use the lock icon in the address bar → Site settings.</p>` : ''}${nav({ skip: true })}`;
      } else if (id === 'security') {
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('PINs and quick exit', 'PINలు, త్వరగా బయటకు', 'PIN और तुरंत बाहर'))}</h1>
          <div class="grid g-2">
            <section class="card stack"><b>${icon('key-round')} Normal PIN ${s.pins?.real ? html`<span class="tag tag-ok">Set</span>` : ''}</b><p class="small ink2">Opens the vault and the disguise, and cancels an SOS. Stored only as a PBKDF2 hash.</p><button class="btn" data-pin-real>${s.pins?.real ? 'Change' : 'Set'} normal PIN</button></section>
            <section class="card grad g-rose stack"><b>${icon('shield-alert')} Duress PIN ${s.pins?.duress ? html`<span class="badge light">Set</span>` : ''}</b><p class="small" style="opacity:.85">If someone forces you to cancel: this PIN shows “SOS cancelled” but the SOS continues silently.</p><button class="btn btn-white" data-pin-duress ${s.pins?.real ? '' : 'disabled'}>${s.pins?.duress ? 'Change' : 'Set'} duress PIN</button></section>
          </div>
          <label class="lrow card"><span class="grow"><b>Disguise as a calculator</b><span>The app opens as a working calculator; your PIN then “=” opens it.</span></span><span class="switch accent"><input type="checkbox" data-disguise ${s.disguise ? 'checked' : ''} ${s.pins?.real ? '' : 'disabled'} aria-label="Calculator disguise"><span class="track"></span><span class="knob"></span></span></label>
          <div class="card soft row-top">${icon('eye-off')}<p class="small ink2">Quick exit: press <kbd>Esc</kbd> three times (or the eye icon in Sakhi) to jump to the disguise. Biometrics can open the app on the iPhone; they never open the vault.</p></div>
          ${isDemo() ? html`<button class="linkish small" data-demo-pins>Demo: use 1234 / 9999</button>` : ''}${nav({ skip: true })}`;
      } else if (id === 'preferences') {
        const sw = (k, label, sub, extra = '') => html`<label class="lrow card"><span class="grow"><b>${label}</b><span>${sub}</span></span><span class="switch ok"><input type="checkbox" data-pref="${k}" ${s[k] ? 'checked' : ''} ${extra} aria-label="${label}"><span class="track"></span><span class="knob"></span></span></label>`;
        const motionOk = typeof DeviceMotionEvent !== 'undefined';
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Safety triggers', 'భద్రత ట్రిగ్గర్లు', 'सुरक्षा ट्रिगर'))}</h1>
          <p class="small ink2">Automatic triggers always start a ${s.countdownS || 10}-second countdown you can cancel with your PIN.</p>
          <div class="list">
            ${sw('voiceSos', 'Voice SOS', 'Say “Kapadandi”, “Bachao” or “Help me” while the Voice page or Safe Mode is open.')}
            <div class="card stack"><b>Personal code word</b><span class="small muted">An everyday sentence that silently sends an SOS (kept only on this device).</span><input class="input" data-codeword maxlength="80" value="${s.codeWord}"></div>
            ${sw('soundDetection', 'Sound detection (Safe Mode)', 'Listens for screams and distress sounds only while Safe Mode is on; TV and phone speakers are filtered. Uses battery.')}
            ${sw('shakeSOS', 'Shake to SOS', motionOk ? 'Shake hard three times.' : 'Not supported on this device.', motionOk ? '' : 'disabled')}
            ${sw('fallDetection', 'Fall detection', motionOk ? 'Asks “Are you okay?” after a fall and no movement.' : 'Not supported on this device.', motionOk ? '' : 'disabled')}
            ${sw('arrivalDefault', 'Arrival timer by default', 'Offer a “tell my contacts if I don’t arrive” timer when you start a walk.')}
          </div>${nav()}`;
      } else if (id === 'drill') {
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Practice SOS drill', 'SOS అభ్యాసం', 'SOS अभ्यास'))}</h1>
          <p class="small ink2">Practice: nothing is sent and nobody is called. Hold the button for 3 seconds.</p>
          <div class="ob-drill"><button class="drill-btn" data-drill aria-label="Hold for 3 seconds to practise">${drill?.done ? icon('check') : 'SOS'}</button>
            <ol class="drill-steps">${['Location captured', 'SMS to contact 1 prepared (not sent)', 'Call 112 prepared (never dialled in practice)', 'Evidence recording (practice: off)', 'Escalation to contact 2 in 2 min'].map((x, k) => html`<li class="${drill && drill.n > k ? 'on' : ''}">${drill && drill.n > k ? icon('circle-check') : icon('clock')} ${x}${drill && drill.n > k ? ' · practice' : ''}</li>`)}</ol></div>
          ${s.drillDoneAt ? html`<p class="hint ok">Drill done ${ago(s.drillDoneAt)}. In a real SOS, cancel needs your normal PIN; the duress PIN only pretends to cancel.</p>` : ''}${nav({ skip: !s.drillDoneAt })}`;
      } else if (id === 'readiness') {
        const r = readiness();
        const done = r.filter((x) => x.ok).length;
        body = html`<h1 class="h1" data-page-title tabindex="-1">${tr(T('Safety readiness', 'భద్రత సిద్ధత', 'सुरक्षा तैयारी'))}</h1>
          <p class="lead">${done} of ${r.length} ready</p>
          <div class="list">${r.map((x) => html`<a class="lrow card" href="${x.href}"><span class="tile ${x.ok ? 'ok' : x.optional ? '' : 'warn'}">${icon(x.ok ? 'circle-check' : x.optional ? 'circle-help' : 'circle-alert')}</span><span class="grow"><b>${tr(x.label)}</b><span>${x.ok ? 'Ready' : x.optional ? 'Optional' : 'Not set up yet'}</span></span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>${nav()}`;
      } else {
        body = html`<div class="ob-hero">${logoMark('xl')}<h1 class="h1" data-page-title tabindex="-1">${tr(T('You are set', 'సిద్ధం', 'तैयार'))}</h1><p class="lead">Hold the red SOS button for 3 seconds — on every screen. In demo mode no real person or emergency number is contacted.</p></div>
          <div class="ob-nav"><button class="btn btn-ghost" data-back>${icon('chevron-left')} Back</button><span class="grow"></span><button class="btn" data-finish>${tr(T('Open the dashboard', 'డాష్‌బోర్డ్ తెరవండి', 'डैशबोर्ड खोलें'))} ${icon('arrow-right')}</button></div>`;
      }
      mount(el, html`<div class="ob-page"><div class="ob-top"><span class="brand-inline">${logoMark('sm')} Kaumari Raksha</span><span class="xs muted">Step ${i + 1} of ${STEPS.length}</span></div>
        <div class="ob-bar" role="progressbar" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Setup progress"><span style="width:${progress}%"></span></div>
        <div class="ob-body card roomy">${body}</div></div>`);
    };
    draw();
    const hold = { t: 0, timer: null };
    const offs = [
      on(el, 'click', '[data-next]', () => go((ob().step || 0) + 1)),
      on(el, 'click', '[data-back]', () => go((ob().step || 0) - 1)),
      on(el, 'click', '[data-skip]', () => { skip(ob().step || 0); go((ob().step || 0) + 1); }),
      on(el, 'click', '[data-pick-lang]', (e, b) => {
        setLang(b.dataset.pickLang);
        try { const u = new SpeechSynthesisUtterance(b.querySelector('span')?.textContent || ''); u.lang = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' }[b.dataset.pickLang]; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no speech */ }
        draw();
      }),
      on(el, 'click', '[data-demo-profile]', () => { patchSettings({ onboarding: { step: STEPS.length - 1, done: true, skipped: ['demo-profile'] }, account: settings().account || { mode: 'guest' } }); toast('Demo profile — clearly marked demo data', 'info', { iconName: 'wand-sparkles' }); navigate('/home'); }),
      on(el, 'change', '[data-f]', (e, i) => setSetting(i.dataset.f, i.value.slice(0, 80))),
      on(el, 'change', '[data-photo]', (e, i) => {
        const f = i.files?.[0];
        if (!f || f.size > 3_000_000) { if (f) toast('Please choose a photo under 3 MB', 'warn'); return; }
        const r = new FileReader(); r.onload = () => setSetting('photo', r.result); r.readAsDataURL(f);
      }),
      on(el, 'click', '[data-add-contact]', () => {
        const name = el.querySelector('[data-cname]').value.trim();
        const phone = acct.normalisePhone(el.querySelector('[data-cphone]').value);
        if (!name) { toast('Add a name', 'warn'); return; }
        if (!phone) { toast('Enter a 10-digit Indian mobile number', 'warn'); return; }
        const mine = store.list('contacts').filter((c) => !c.demo);
        if (mine.some((c) => c.phone.replace(/\D/g, '').endsWith(phone.slice(-10)))) { toast('Already in your list', 'warn'); return; }
        store.set('contacts', [...mine, { id: `c_${Date.now().toString(36)}`, name: name.slice(0, 60), phone, relation: el.querySelector('[data-crel]').value.trim().slice(0, 30), whatsapp: true, order: mine.length + 1 }]);
        haptic(10); draw();
      }),
      on(el, 'click', '[data-del-contact]', (e, b) => { store.set('contacts', store.list('contacts').filter((c) => c.id !== b.dataset.delContact).map((c, k) => ({ ...c, order: k + 1 }))); draw(); }),
      on(el, 'change', '[data-med-consent]', (e, i) => { acct.recordConsent('medical_local', i.checked).catch(() => {}); if (!i.checked) setSetting('medical', { blood: '', allergies: '', conditions: '', notes: '' }); setTimeout(draw, 0); }),
      on(el, 'change', '[data-med]', (e, i) => { setSetting('medical', { ...settings().medical, [i.dataset.med]: i.value.slice(0, 160) }); if (i.dataset.med === 'pregnant') draw(); }),
      on(el, 'click', '[data-allow]', async (e, b) => {
        const pid = b.dataset.allow;
        try {
          if (pid === 'microphone') (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((x) => x.stop());
          if (pid === 'geolocation') await new Promise((res) => navigator.geolocation.getCurrentPosition(res, res, { timeout: 8000 }));
          if (pid === 'notifications') await Notification.requestPermission();
          if (pid === 'motion') { await enableMotion(); patchSettings({ permState: { ...(settings().permState || {}), motion: 'granted' } }); }
        } catch { /* declined */ }
        draw();
      }),
      on(el, 'click', '[data-pin-real],[data-pin-duress]', async (e, b) => {
        const duress = b.hasAttribute('data-pin-duress');
        const pins = settings().pins || {};
        const p1 = await askPin({ title: duress ? 'New duress PIN' : 'New normal PIN', sub: '4–6 digits' });
        if (p1 == null) return;
        const probs = pinProblems(p1, { allowDemo: isDemo() });
        if (probs.length) { toast(L(PIN_PROBLEM_TEXT[probs[0]]), 'bad'); return; }
        const p2 = await askPin({ title: 'Type it again' });
        if (p2 !== p1) { toast('The PINs did not match', 'bad'); return; }
        const other = duress ? pins.real : pins.duress;
        if (other && (await checkPin(p1, other))) { toast('Normal and duress PINs must be different', 'bad'); return; }
        setSetting('pins', { ...pins, [duress ? 'duress' : 'real']: await makePinRecord(p1) });
        toast(duress ? 'Duress PIN saved' : 'Normal PIN saved', 'ok', { iconName: 'key-round' });
        draw();
      }),
      on(el, 'click', '[data-demo-pins]', async () => { setSetting('pins', { real: await makePinRecord('1234'), duress: await makePinRecord('9999') }); toast('Demo PINs 1234 / 9999 set', 'info'); draw(); }),
      on(el, 'change', '[data-disguise]', (e, i) => setSetting('disguise', i.checked)),
      on(el, 'change', '[data-pref]', (e, i) => setSetting(i.dataset.pref, i.checked)),
      on(el, 'change', '[data-codeword]', (e, i) => setSetting('codeWord', i.value.trim().slice(0, 80))),
      on(el, 'pointerdown', '[data-drill]', () => {
        if (drill?.running) return;
        hold.t = Date.now();
        hold.timer = setTimeout(() => {
          drill = { running: true, n: 0 };
          const stepOn = () => { drill.n++; draw(); if (drill.n < 5) setTimeout(stepOn, 450); else { drill = { done: true, n: 5 }; setSetting('drillDoneAt', Date.now()); store.update('drills', (d) => [...(d || []), { at: Date.now() }]); draw(); } };
          haptic([30, 40, 30]); stepOn();
        }, 3000);
      }),
      on(el, 'pointerup', '[data-drill]', () => { clearTimeout(hold.timer); if (Date.now() - hold.t < 3000 && !drill) toast('Keep holding for 3 seconds', 'info'); }),
      on(el, 'pointerleave', '[data-drill]', () => clearTimeout(hold.timer)),
      on(el, 'click', '[data-finish]', () => { patchSettings({ onboarding: { ...ob(), done: true, step: STEPS.length - 1 } }); if (settings().name === 'Sravani' && !(ob().skipped || []).includes('demo-profile')) setSetting('name', ''); /* the demo name is not hers */ if (!settings().account) acct.continueAsGuest(); if (store.list('contacts').some((c) => !c.demo)) store.set('contacts', store.list('contacts').filter((c) => !c.demo)); navigate('/home'); }),
    ];
    return () => { clearTimeout(hold.timer); offs.forEach((f) => f()); };
  },
};

/* ═════════════════════════ Notifications ═════════════════════════ */
export const notifications = {
  async render(el, { route }) {
    const local = [];
    const missed = store.get('checkinMissed') || 0;
    if (missed) local.push({ icon: 'bell-ring', title: `${missed} missed safety check-in`, sub: 'Review on the map', href: '#/map', at: Date.now() });
    for (const i of store.list('incidents').slice(0, 5)) local.push({ icon: i.silent ? 'eye-off' : 'siren', title: `SOS ${i.status}${i.demo ? ' (demo)' : ''}`, sub: `via ${i.source}`, href: '#/shield/sos?focus=history', at: i.startedAt });
    let remote = [];
    let remoteState = acct.currentSession() ? 'loading' : 'guest';
    const draw = () => mount(el, html`<div class="page">${pageHead(route)}
      <section class="card"><div class="card-head"><h2 class="card-title">${icon('smartphone')} On this device</h2></div>
        ${local.length ? html`<div class="list">${local.map((n) => html`<a class="lrow" href="${n.href}"><span class="tile">${icon(n.icon)}</span><span class="grow"><b>${n.title}</b><span>${n.sub} · ${ago(n.at)}</span></span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>` : empty('bell', 'Nothing new', 'Reminders, check-ins and SOS updates appear here.')}</section>
      <section class="card"><div class="card-head"><h2 class="card-title">${icon('globe')} From your account</h2></div>
        ${remoteState === 'guest' ? html`<p class="small muted">Guest mode — account notifications (contact invitations, replies) need an account. <a href="#/login?next=/account/notifications">Sign in</a></p>`
          : remoteState === 'loading' ? html`<p class="small muted">Loading…</p>` : remoteState === 'error' ? html`<p class="hint bad">Could not load (offline?). <button class="linkish" data-retry>Retry</button></p>`
          : remote.length ? html`<div class="list">${remote.map((n) => html`<div class="lrow ${n.read_at ? '' : 'unread'}"><span class="tile">${icon('bell')}</span><span class="grow"><b>${n.title}</b><span>${n.body || ''} · ${ago(new Date(n.created_at).getTime())}</span></span>${n.read_at ? '' : html`<button class="btn btn-sm btn-ghost" data-read="${n.id}">Mark read</button>`}</div>`)}</div>` : html`<p class="small muted">No account notifications.</p>`}
      </section></div>`);
    const load = async () => {
      if (!acct.currentSession()) return;
      remoteState = 'loading'; draw();
      try {
        const sb = await acct.getClient();
        const { data, error } = await sb.from('notifications').select('id,title,body,created_at,read_at').order('created_at', { ascending: false }).limit(30);
        if (error) throw error;
        remote = data; remoteState = 'ok';
      } catch { remoteState = 'error'; }
      draw();
    };
    draw(); load();
    const offs = [
      on(el, 'click', '[data-retry]', load),
      on(el, 'click', '[data-read]', async (e, b) => { const sb = await acct.getClient(); await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', b.dataset.read); load(); }),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Help centre ═════════════════════════ */
const FAQ = [
  ['sos', 'How does SOS work?', 'Hold the red button for 3 seconds (a quick tap does nothing). Your location is captured, an SMS is prepared for contact 1, a call to 112 is prepared, and evidence recording starts. If nobody says “I am on my way”, the next contact is alerted every 2 minutes. In demo mode no real number is dialled or messaged.'],
  ['duress', 'What is the duress PIN?', 'If someone forces you to cancel, enter the duress PIN instead of your normal PIN. The screen shows “SOS cancelled”, but the SOS keeps running silently.'],
  ['offline', 'Does it work without internet?', 'Yes. SOS by SMS, the map pack, helplines, Sakhi and the vault work offline. The live-tracking link and server SMS need a network; they are sent when it comes back.'],
  ['sms', 'Was my SMS delivered?', 'Browsers and iPhones can only open the SMS app with the message ready — you tap Send. The app shows “composer opened”, never “delivered”, unless a provider confirms delivery.'],
  ['privacy', 'Privacy & terms', 'Sakhi runs on this device and never uploads your conversations. PINs are stored only as hashes. With an account, your profile, trusted contacts and the incidents you share are stored in Supabase (planned India region) with row-level security. Export or erase your data from Settings. This app does not replace the police, a doctor or a lawyer.'],
  ['limits', 'What can’t it do?', 'Browsers cannot send SMS or call silently, listen in the background, or read other apps’ audio. Help-point pins marked “demo” are approximate. Sound detection is probabilistic and filters TV/speaker audio, but it can miss or misjudge sounds.'],
];
export const help = {
  render(el, { route }) {
    mount(el, html`<div class="page">${pageHead(route)}
      <section class="card grad g-rose roomy"><div class="hero-title">In danger right now?</div><p style="opacity:.85">Call 112 (police / all emergencies) · 181 (women helpline) · 1098 (children) · 108 (ambulance) · 14416 (Tele-MANAS)</p><a class="btn btn-white mt-3" href="#/shield/helplines">${icon('phone-call')} Helplines</a></section>
      <div class="list">${FAQ.map(([id, q, a]) => html`<details class="card faq" data-focus="${id}" ${id === 'sos' ? 'open' : ''}><summary><b>${q}</b>${icon('chevron-down', 'class="chev"')}</summary><p class="small ink2">${a}</p></details>`)}</div>
      <section class="card soft row-top">${icon('circle-help')}<p class="small ink2">Something not working? ${acct.currentSession() ? html`<a href="#/settings/about">See feature status</a> or write to support from Settings.` : 'Feature status is in Settings → About. Signed-in users can contact support.'}</p></section></div>`);
  },
};

/* ═════════════════════════ Legal library ═════════════════════════ */
export const legal = {
  render(el, { route }) {
    const chunks = sakhi.corpus().filter((c) => c.kind === 'law' || c.kind === 'process');
    const topics = [...new Set(chunks.map((c) => c.topic))];
    let q = '';
    let topic = '';
    const draw = () => {
      const needle = q.toLowerCase();
      const rows = chunks.filter((c) => (!topic || c.topic === topic) && (!needle || `${c.title.en} ${c.cite} ${c.detail} ${c.keywords.join(' ')}`.toLowerCase().includes(needle)));
      mount(el, html`<div class="page">${pageHead(route)}
        <div class="banner warn" role="note">${icon('scale')}<span>Plain-language summaries written for this app. <b>They need review by a lawyer</b> and are not legal advice. Free legal aid: 15100.</span></div>
        <div class="row wrap" style="gap:8px"><input class="input" data-q placeholder="Search: dowry, POSH, cyber, FIR…" value="${q}" aria-label="Search the legal library" style="flex:1;min-width:220px">
          <select class="select" data-topic aria-label="Topic"><option value="">All topics</option>${topics.map((x) => html`<option value="${x}" ${x === topic ? 'selected' : ''}>${x.replace('_', ' ')}</option>`)}</select></div>
        <p class="xs muted">${rows.length} of ${chunks.length} entries</p>
        <div class="grid g-2">${rows.map((c) => html`<article class="card stack"><div class="row between"><b>${L(c.title)}</b><span class="tag">${c.cite}</span></div><p class="small ink2">${L(c.say)}</p>
          <div class="row wrap" style="gap:6px">${c.review ? html`<span class="tag tag-plan">needs ${c.review} review</span>` : ''}${c.helplines.map((h) => html`<span class="chip">${icon('phone')} ${h}</span>`)}${c.link ? html`<a class="chip" href="${c.link}" target="_blank" rel="noopener noreferrer">${icon('external-link')} source</a>` : ''}</div></article>`)}</div>
        ${rows.length ? '' : empty('search', 'Nothing matches', 'Try another word, or ask Sakhi.')}</div>`);
    };
    draw();
    const offs = [on(el, 'input', '[data-q]', (e, i) => { q = i.value; const pos = i.selectionStart; draw(); const n = el.querySelector('[data-q]'); n.focus(); n.setSelectionRange(pos, pos); }), on(el, 'change', '[data-topic]', (e, s) => { topic = s.value; draw(); })];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Live tracking (public, for trusted contacts) ═════════════════════════ */
const RESP = [['on_my_way', 'I am on my way', 'navigation'], ['contacting_services', 'I am contacting emergency services', 'phone-call'], ['need_info', 'I need more information', 'circle-help'], ['cannot_help', 'I cannot help right now', 'x']];
export const track = {
  async render(el, { params }) {
    const token = String(params.token || '');
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.appendChild(robots); }
    robots.content = 'noindex, nofollow';
    let data = null; let state = 'loading'; let map = null; let layer = null; let timer = null; let sent = '';
    const fetchIt = async () => {
      if (!acct.authConfigured()) { state = 'no-server'; return; }
      const r = await acct.callFunction('track', { token });
      if (r.ok && r.data?.ok) { data = r.data; state = 'ok'; } else state = r.status === 0 ? 'offline' : r.data?.reason === 'expired' ? 'expired' : 'invalid';
    };
    const draw = async () => {
      const last = data?.last;
      const closed = data && ['resolved', 'cancelled', 'dismissed'].includes(data.phase);
      mount(el, html`<div class="track-page">
        <header class="track-head">${logoMark('sm')}<b>Kaumari Raksha · live location</b>${data?.demo ? html`<span class="tag tag-demo">DEMO — not a real emergency</span>` : ''}</header>
        ${state === 'loading' ? html`<div class="card">Loading…</div>`
          : state === 'no-server' ? html`<div class="card stack"><b>This build has no server configured.</b><p class="small muted">Live tracking needs the Supabase project. Ask her to call or SMS you; in an emergency call 112.</p></div>`
          : state === 'offline' ? html`<div class="card stack"><b>No connection.</b><p class="small muted">Retrying every 10 seconds. If you think she is in danger, call 112.</p></div>`
          : state === 'expired' ? html`<div class="card stack"><b>This link has expired.</b><p class="small muted">For her safety, tracking links stop working after a few hours. If you are still worried, call her or 112.</p></div>`
          : state === 'invalid' ? html`<div class="card stack"><b>This link is not available.</b><p class="small muted">It may be mistyped, revoked or expired. In an emergency call 112.</p></div>`
          : html`
          <section class="card ${closed ? '' : 'grad g-rose'} roomy stack" aria-live="polite">
            <div class="row between"><b class="h3">${data.name} ${closed ? 'is no longer in an active SOS' : data.kind === 'medical' ? 'needs medical help' : 'needs help'}</b><span class="tag ${closed ? 'tag-ok' : 'tag-danger'}">${closed ? data.phase : 'ACTIVE'}</span></div>
            <p class="small" style="opacity:.85">Started ${ago(new Date(data.startedAt).getTime())} · ${last ? `last update ${ago(new Date(last.at).getTime())}${last.acc != null ? ` · accuracy ±${Math.round(last.acc)} m` : ''}` : 'no location yet'} · link expires ${new Date(data.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
            ${data.ackStatus !== 'none' ? html`<p class="small"><b>${data.ackStatus === 'on_my_way' ? 'Someone is on the way.' : 'Emergency services are being contacted.'}</b></p>` : ''}
            ${data.medical ? html`<p class="small">Medical: ${data.medical}</p>` : ''}
          </section>
          <div class="track-map" data-map role="img" aria-label="Map with her last known location"></div>
          ${last ? html`<p class="xs muted">${last.lat.toFixed(5)}, ${last.lng.toFixed(5)} · <a href="https://maps.google.com/?q=${last.lat},${last.lng}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a> · ${data.trail.length} ${data.trail.length === 1 ? 'point' : 'points'} in the movement history</p>` : ''}
          ${closed ? '' : html`<section class="card stack"><b>Let her know you are responding</b><div class="grid g-2">${RESP.map(([k, label, ic]) => html`<button class="btn ${k === 'on_my_way' ? '' : 'btn-ghost'}" data-resp="${k}" ${sent ? 'disabled' : ''}>${icon(ic)} ${label}</button>`)}</div>
            ${sent ? html`<p class="hint ok" role="status">Sent: “${RESP.find((x) => x[0] === sent)[1]}”.</p>` : html`<p class="xs muted">Only “on my way” and “contacting emergency services” stop the app from alerting her next contact.</p>`}</section>`}
          <section class="card soft small">${data.responses.length ? data.responses.map((r) => html`<div>${r.by}: ${r.response.replace(/_/g, ' ')} · ${ago(new Date(r.at).getTime())}</div>`) : 'No responses yet.'}</section>
          <p class="xs muted">In an emergency call <a href="tel:112">112</a>. This page is private: do not share the link.</p>`}
      </div>`);
      if (state === 'ok' && last) {
        const node = el.querySelector('[data-map]');
        const Lf = (await import('leaflet')).default;
        map?.remove();
        map = Lf.map(node, { zoomControl: true, attributionControl: true }).setView([last.lat, last.lng], 16);
        Lf.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
        layer = Lf.layerGroup().addTo(map);
        if (data.trail.length > 1) Lf.polyline(data.trail.map((p) => [p.lat, p.lng]), { color: '#6e56cf', weight: 4, opacity: 0.8 }).addTo(layer);
        if (last.acc) Lf.circle([last.lat, last.lng], { radius: last.acc, color: '#e5254f', weight: 1, fillOpacity: 0.12 }).addTo(layer);
        Lf.circleMarker([last.lat, last.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#e5254f', fillOpacity: 1 }).addTo(layer);
      }
    };
    await fetchIt(); await draw();
    timer = setInterval(async () => { if (['expired', 'invalid', 'no-server'].includes(state)) return; await fetchIt(); await draw(); }, 10_000);
    const off = on(el, 'click', '[data-resp]', async (e, b) => {
      b.disabled = true;
      const r = await acct.callFunction('contact-ack', { token, response: b.dataset.resp });
      if (r.ok) { sent = b.dataset.resp; await fetchIt(); } else toast(r.status === 0 ? 'No connection — try again' : 'Could not send (the link may have expired)', 'bad');
      await draw();
    });
    return () => { clearInterval(timer); map?.remove(); off(); robots.content = ''; };
  },
};

