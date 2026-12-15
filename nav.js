// site menu, shared by every page: MATERIAL · lamp (home) · HOW TO PLAY
(() => {
  const page = (location.pathname.split('/').pop() || 'index.html').replace(/\?.*$/, '');
  const cur = p => (page === p ? ' aria-current="page"' : '');
  const nav = document.createElement('nav');
  nav.className = 'site-nav'; nav.setAttribute('aria-label', '사이트 메뉴');
  // the lamp is the site's own lamp icon (same paths as the landing page), unlit orange and lit yellow on top
  nav.innerHTML = `
    <a class="nav-text" href="material.html"${cur('material.html')}>MATERIAL</a>
    <a class="nav-lamp" href="index.html" aria-label="처음 화면으로"${cur('index.html')}>
      <svg viewBox="200 10 372 416" aria-hidden="true">
        <defs><linearGradient id="navLitDome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff9a1f"/><stop offset=".55" stop-color="#ffd52e"/><stop offset="1" stop-color="#fff645"/>
        </linearGradient></defs>
        <path style="fill:var(--dome)" fill-rule="evenodd" d="M207,260 A179,245 0 0 1 565,260 Z M387,170 L371,260 L403,260 Z"/>
        <path class="lit" fill="url(#navLitDome)" fill-rule="evenodd" d="M207,260 A179,245 0 0 1 565,260 Z M387,170 L371,260 L403,260 Z"/>
        <path style="fill:var(--stand)" fill-rule="evenodd" d="M371,260 L403,260 L420,342 A121,80 0 0 1 507,420 L265,420 A121,80 0 0 1 352,342 Z M340,392 A47,22 0 0 1 434,392 Z"/>
      </svg>
    </a>
    <a class="nav-text" href="howto.html"${cur('howto.html')}>HOW TO PLAY</a>`;
  const dim = document.createElement('div'); dim.className = 'nav-dim'; dim.setAttribute('aria-hidden', 'true');
  document.body.append(dim, nav);
  const lamp = nav.querySelector('.nav-lamp');
  const place = () => { const r = lamp.getBoundingClientRect(); dim.style.setProperty('--ly', (r.top + r.height * .3) + 'px'); };
  const on = () => { place(); document.body.classList.add('nav-lit'); }, off = () => document.body.classList.remove('nav-lit');
  lamp.addEventListener('pointerenter', on); lamp.addEventListener('pointerleave', off);
  lamp.addEventListener('focus', on); lamp.addEventListener('blur', off);
  // click: the screen slowly goes dark, then the landing opens on its dark room
  const dark = document.createElement('div'); dark.className = 'nav-dark'; dark.setAttribute('aria-hidden', 'true'); document.body.append(dark);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  lamp.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (document.body.classList.contains('nav-going')) return;
    document.body.classList.add('nav-going');
    try { sessionStorage.setItem('ut-nav-home', '1'); } catch (_) {}   // index.html fades in from this navy instead of cutting
    setTimeout(() => { location.href = lamp.href; }, reduce ? 150 : 1150);
  });
  addEventListener('pageshow', () => document.body.classList.remove('nav-going', 'nav-lit'));   // coming back with the back button
})();
