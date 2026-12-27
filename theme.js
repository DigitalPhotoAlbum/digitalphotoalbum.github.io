/* Runs before the page is drawn, so it never flashes in the wrong colours. */
window.talkTheme = (() => {
  const root = document.documentElement;
  const get = () => root.dataset.theme === 'dark' ? 'dark' : 'light';
  const set = v => { root.dataset.theme = v; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = v === 'dark' ? '#241E17' : '#E6D9BF'; };
  let saved = 'light'; try { saved = localStorage.getItem('talk-theme') || 'light'; } catch {}
  set(saved === 'dark' ? 'dark' : 'light');
  const flip = () => { const v = get() === 'dark' ? 'light' : 'dark'; set(v); try { localStorage.setItem('talk-theme', v); } catch {} return v; };
  const icon = () => get() === 'dark'
    ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'
    : '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>';
  const label = et => get() === 'dark' ? (et ? 'Hele kujundus' : 'Light colours') : (et ? 'Tume kujundus' : 'Dark colours');
  const svg = () => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon()}</svg>`;
  /* for the simple pages: a ready-made button */
  const button = b => { const draw = () => { b.innerHTML = svg(); b.setAttribute('aria-label', label(root.lang === 'et')); }; b.onclick = () => { flip(); draw(); }; new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['lang'] }); draw(); };
  addEventListener('storage', e => { if (e.key === 'talk-theme') set(e.newValue === 'dark' ? 'dark' : 'light'); });
  return { get, flip, svg, label, button };
})();
