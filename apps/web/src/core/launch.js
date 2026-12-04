// Launch animation: logo → KAUMARI RAKSHA → "Protect. Locate. Nurture. Empower." → the app. About 1.6 s,
// once per app open (sessionStorage), skipped with reduced motion, and NEVER shown while a disguise is on or
// on pages meant for other people (tracking links, found-a-child, calculator) — it would reveal the app.
export function playLaunch({ disguise = false } = {}) {
  const path = (location.hash || '').slice(1);
  if (disguise || /^\/(track|found|calc)/.test(path)) return Promise.resolve();
  if (sessionStorage.getItem('m001_launched')) return Promise.resolve();
  sessionStorage.setItem('m001_launched', '1');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return Promise.resolve();
  const el = document.createElement('div');
  el.className = 'launch';
  el.setAttribute('role', 'presentation');
  el.innerHTML = `<div class="launch-inner"><span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><defs><linearGradient id="lm-l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6a88"/><stop offset="1" stop-color="#6e56cf"/></linearGradient></defs><rect width="48" height="48" rx="15" fill="url(#lm-l)"/><path d="M13 33V16l11 11 11-11v17" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div class="launch-name">KAUMARI RAKSHA</div><div class="launch-tag">Protect. Locate. Nurture. Empower.</div></div>`;
  document.body.appendChild(el);
  return new Promise((resolve) => {
    const done = () => { el.classList.add('out'); setTimeout(() => { el.remove(); resolve(); }, 460); };
    const t = setTimeout(done, 1600);
    // the SOS must never wait for an animation: any key or tap skips it
    const skip = () => { clearTimeout(t); done(); window.removeEventListener('keydown', skip); };
    el.addEventListener('pointerdown', skip, { once: true });
    window.addEventListener('keydown', skip, { once: true });
  });
}
