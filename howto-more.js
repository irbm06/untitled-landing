/* HOW TO PLAY page, below the play screen: play modes and the menu over the navy part */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* rise in as each block scrolls into view */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .2 });
  document.querySelectorAll('.hx-rise').forEach((el) => io.observe(el));

  /* 3가지 놀이 종류: pick one */
  const cards = [...document.querySelectorAll('.hm-card')];
  cards.forEach((c, i) => c.addEventListener('click', () => {
    if (c.classList.contains('is-on')) return;
    cards.forEach((o) => { const on = o === c; o.classList.toggle('is-on', on); o.setAttribute('aria-checked', on); });
    dispatchEvent(new CustomEvent('hm-mode', { detail: i }));   // hb.js swaps the 3D picture below
  }));

  /* PLAY TO JOIN lives in pj.js */

  /* the menu turns light once the blue / navy part reaches it */
  const pj = document.querySelector('.pj');
  const tick = () => document.body.classList.toggle('nav-on-dark', pj.getBoundingClientRect().top < 50);
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', tick); tick();
})();
