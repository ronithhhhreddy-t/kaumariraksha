// Print a self-contained HTML fragment (forms, dossiers) — the browser's "Save as PDF" makes the file.
// Uses the system's Telugu / Devanagari fonts, which pdf generators in the browser cannot embed easily.
export function printHtml(fragment) {
  const root = document.createElement('div');
  root.className = 'print-root';
  root.innerHTML = String(fragment);
  document.body.append(root);
  const cleanup = () => { root.remove(); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => { window.print(); setTimeout(cleanup, 1500); }, 60);
}
