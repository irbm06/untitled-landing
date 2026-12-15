// HOW TO PLAY — at the bottom of the material detail, below CHARACTER.
// First only the title and the play screen show. Each tap on the play screen dims it and shows the next step
// (1 재료 고르기 → 2 성격 붙이기 → 3 그냥 놀기); the 4th tap brings the screen back and lays the three steps out below it.

const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sec = $('#howto'), card = $('#htCard'), hint = $('#htHint');
if (sec && card) {

  /* ---------- line up with CHARACTER ---------- */
  function layout() { document.documentElement.style.setProperty('--u', Math.max(.11, innerWidth / 9000) + 'px'); }   // same type size as CHARACTER (77px at 1440)
  addEventListener('resize', layout); layout(); setTimeout(layout, 300);

  /* ---------- taps: 0 (just the screen) → 1 → 2 → 3 → 4 (final layout) → 1 … ---------- */
  let step = 0;
  const HINT = ['화면을 눌러 보세요', '1 / 3 · 눌러서 다음', '2 / 3 · 눌러서 다음', '3 / 3 · 눌러서 마무리', ''];
  function set(n) {
    step = n; card.dataset.step = n;
    sec.classList.toggle('is-done', n === 4);
    hint.textContent = HINT[n];
    card.setAttribute('aria-label', n === 4 ? '플레이 화면 — 눌러서 이용 방법 다시 보기' : '플레이 화면 — 눌러서 이용 방법 보기');
  }
  const next = () => {
    set(step >= 4 ? 1 : step + 1);
    // the final layout: make sure the three steps under the screen are in view
    if (step === 4) setTimeout(() => {
      const b = sec.querySelector('.ht-steps').getBoundingClientRect().bottom, over = b - (innerHeight - innerHeight * .07);
      if (over > 0) scrollBy({ top: over, behavior: reduce ? 'auto' : 'smooth' });
    }, 60);
  };
  card.addEventListener('click', next);
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } });
  // tips are read out as they appear
  card.querySelectorAll('.ht-tip').forEach(t => t.setAttribute('aria-live', 'polite'));
  set(0);
  // what plays on the screen (sand pouring, the two personalities, blocks knocked down) is drawn by hs.js, following data-step

}
