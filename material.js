// MATERIAL page: ring of five materials → click → the ring spins, the clicked material grows into an
// organic blob that opens the circle-stage sandbox. The 3D models and the 3D cursor live in three-scene.js.
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const body = document.body, root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;          // in-out cubic
  const band = (p, a, b) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };

  const SB = (f, ...a) => window.Sandbox && window.Sandbox[f](...a);
  /* ---------- materials ---------- */
  const MAT = {
    sand:    { name: 'SAND',    sub: '모래',   acc: '#dced62', ink: '#2a2b38', text: '#9fb31a',
               desc: '쥐면 뭉치고 놓으면 흩어지는 재료예요.<br>쌓고, 파내고, 흘려보내며 모양을 만들어요.' },
    liquid:  { name: 'LIQUID',  sub: '액체',   acc: '#54ffff', ink: '#fff',    text: '#3dd6e0',
               desc: '담기는 곳의 모양을 따라 퍼지고 흐르는 재료예요.<br>붓고, 고이고, 넘치고, 다른 재료와 섞여요.' },
    solid:   { name: 'SOLID',   sub: '고체',   acc: '#ff6949', ink: '#fff',    text: '#ff6a4a',
               desc: '처음 모양을 그대로 지키는 단단한 재료예요.<br>쌓고, 끼우고, 기대고, 와르르 무너뜨려요.' },
    clay:    { name: 'CLAY',    sub: '점토',   acc: '#fa71d7', ink: '#fff',    text: '#ec5cc8',
               desc: '누르고 늘린 자국이 그대로 남는 재료예요.<br>주무르고, 붙이고, 떼어내며 빚어요.' },
    drawing: { name: 'DRAWING', sub: '드로잉', acc: '#304cfc', ink: '#fff',    text: '#334dff',
               desc: '허공에 그은 선이 그대로 입체가 되는 재료예요.<br>긋고, 감고, 이어서 공간을 채워요.' },
  };
  const EXPR = { none: 'happy', lazy: 'calm', excited: 'happy', obsess: 'wow', friendly: 'happy', hot: 'wow', show: 'happy' };
  /* ---------- layout: one --u per screen so each fits a laptop window ---------- */
  const ring = $('#ring'), detail = $('#detail'), blob = $('#blob');
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    for (const [scr, fitH] of [[ring, .9], [detail, .97]]) {
      const c = scr.querySelector('.mt-canvas'), W = +c.dataset.w, H = +c.dataset.h;
      const u = Math.min(vw * .86 / W, vh * fitH / H);
      scr.style.setProperty('--u', u + 'px'); c.style.setProperty('--W', W); c.style.setProperty('--H', H);
      scr._u = u;
    }
  }
  // 8-column page grid (margin 5.54%, gutter 1.27% of the window width); the detail text starts on column 6
  const GRID = { m: .0554, g: .0127, n: 8 };
  const colX = k => { const vw = innerWidth, cw = (vw * (1 - 2 * GRID.m) - (GRID.n - 1) * GRID.g * vw) / GRID.n; return vw * GRID.m + k * (cw + GRID.g * vw); };
  function gridText() {
    const c = detail.querySelector('.mt-canvas'), u = detail._u, left = (innerWidth - +c.dataset.w * u) / 2;
    const x = (colX(5) - left) / u;
    for (const el of [$('#dt'), $('#switcher')]) el.style.setProperty('--x', x.toFixed(1));
  }
  // material.html?grid shows the 8 columns on top
  if (/[?&]grid\b/.test(location.search)) {
    const g = document.createElement('div'); g.className = 'grid8'; g.innerHTML = '<i></i>'.repeat(8); body.appendChild(g);
  }
  layout(); gridText(); addEventListener('resize', () => { layout(); gridText(); drawRing(); });

  /* ---------- the ring ---------- */
  const C = { x: 4994.5, y: 2086.5 };                                   // centre sphere, Figma units
  const items = $$('.mat').map((el, i) => {
    const cx = +el.dataset.cx, cy = +el.dataset.cy;
    el.style.setProperty('--cx', cx); el.style.setProperty('--cy', cy);
    return { el, k: el.dataset.k, i, cx, cy, r0: 1080, a0: Math.atan2(cy - C.y, cx - C.x),
             rm: 1, s: 1, op: 1, spin: 0, px: cx, py: cy };
  });
  // labels live in their own layer above the 3D canvas and stay upright
  const labels = $('#labels');
  for (const it of items) {
    const w = document.createElement('div'); w.className = 'matL'; w.style.setProperty('--cx', it.cx); w.style.setProperty('--cy', it.cy);
    w.appendChild(it.el.querySelector('.mat-label')); labels.appendChild(w); it.lab = w;
  }
  let phi = 0, mode = 'idle', mx = 0, my = 0, pmx = 0, pmy = 0, spd = 1, lastT = performance.now();
  const TURN_S = 48;                                                    // one full clockwise turn every 48 s
  function drawRing(t = performance.now()) {
    const u = ring._u, idle = mode === 'idle';
    for (const it of items) {
      const a = it.a0 + phi, r = it.r0 * it.rm;
      let x = C.x + r * Math.cos(a) - it.cx, y = C.y + r * Math.sin(a) - it.cy;
      if (idle && !reduce) { y += 22 * Math.sin(t / 900 + it.i * 1.3); x += pmx * (60 + it.i * 14); y += pmy * (40 + it.i * 10); }
      it.el.style.transform = `translate(${x * u}px, ${y * u}px) rotate(${it.spin}deg) scale(${it.s})`;
      it.el.style.opacity = it.op;
      it.lab.style.transform = `translate(${x * u}px, ${y * u}px)`; it.lab.style.opacity = it.op;
      it.px = it.cx + x; it.py = it.cy + y;                               // read by three-scene.js
    }
  }
  (function idleLoop(t) {
    const dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
    if (mode === 'idle') {
      // keeps turning clockwise; slows right down while a material is under the mouse so it is easy to click
      const want = document.querySelector('.mat:hover, .mat:focus-visible') ? .12 : 1;
      spd += (want - spd) * .08;
      if (!reduce) phi += dt * spd * Math.PI * 2 / TURN_S;
      pmx += (mx - pmx) * .06; pmy += (my - pmy) * .06;
      drawRing(t);
    }
    requestAnimationFrame(idleLoop);
  })(performance.now());
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
  // a small black dot exactly on the mouse (no smoothing), so it is always clear where the pointer is
  const dot = $('#curDot');
  addEventListener('pointermove', e => { dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; }, { passive: true });

  /* ---------- the centre sphere: the cursor character says what this page is ---------- */
  const say = $('#say'), sayLine = $('#sayLine'), SAY = sayLine.textContent;
  let sx = -999, sy = -999, tsx = -999, tsy = -999, typing = 0;
  addEventListener('pointermove', e => { tsx = e.clientX; tsy = e.clientY; if (sx < -900) { sx = tsx; sy = tsy; } }, { passive: true });
  const centreEl = $('#centre');
  centreEl.addEventListener('pointerenter', () => {
    if (mode !== 'idle') return;
    body.classList.add('is-centre'); say.classList.add('is-on');
    // types out like the character is talking
    clearInterval(typing); let n = 0; sayLine.textContent = '';
    typing = setInterval(() => { sayLine.textContent = SAY.slice(0, ++n); if (n >= SAY.length) clearInterval(typing); }, reduce ? 0 : 34);
  });
  centreEl.addEventListener('pointerleave', () => { body.classList.remove('is-centre'); say.classList.remove('is-on'); });
  (function follow() {
    sx += (tsx - sx) * .22; sy += (tsy - sy) * .22;
    say.style.transform = `translate(${sx + 26}px, ${sy - 30}px) translateY(-100%)`;
    requestAnimationFrame(follow);
  })();

  /* ---------- organic blob ---------- */
  function blobPoly(cx, cy, R, time, wob) {
    const pts = [];
    for (let j = 0; j < 90; j++) {
      const th = j / 90 * Math.PI * 2;
      const r = R * (1 + wob * (.10 * Math.sin(3 * th + time * 2.3) + .06 * Math.sin(5 * th - time * 1.7) + .035 * Math.sin(8 * th + time * 3.1)));
      pts.push(`${(cx + r * Math.cos(th)).toFixed(1)}px ${(cy + r * Math.sin(th)).toFixed(1)}px`);
    }
    return `polygon(${pts.join(',')})`;
  }
  const coverR = (cx, cy) => Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) * 1.22 + 40;
  // grow (dir 1) or shrink (dir -1) a clip on el; centre() is read every frame so it can follow a moving item
  function grow(el, centre, r0, dur, dir = 1) {
    return new Promise(done => {
      const t0 = performance.now();
      el.style.visibility = 'visible';
      (function f(now) {
        const p = Math.min(1, (now - t0) / dur), e = ease(p), { x, y } = centre(), R1 = coverR(x, y);
        const R = dir > 0 ? r0 + (R1 - r0) * e : R1 + (r0 - R1) * e;
        el.style.clipPath = blobPoly(x, y, Math.max(0, R), now / 1000, dir > 0 ? 1 - .75 * e : .25 + .75 * e);
        if (p < 1) requestAnimationFrame(f); else done();
      })(t0);
    });
  }
  const centreOf = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };

  /* ---------- ring → detail: the ring itself zooms in ----------
     The clicked material turns round to the left of the ring and the camera zooms onto it until its bubble is
     exactly the stage bubble; its two neighbours on the ring end up above and below — they become the soft
     circles at the top and bottom of the detail screen (orbs.js). Going back runs the same zoom in reverse. */
  let cur = 'liquid', pers = 'none', zoom = null;
  const BUB = 940;                                                      // ring bubble diameter (Figma units), as in three-scene.js
  const ringBox = () => ring.querySelector('.mt-canvas').getBoundingClientRect();
  function stageBox() {
    const d = $('.st-disc').getBoundingClientRect();
    return { x: d.left + d.width / 2, y: d.top + d.height / 2, d: d.width };
  }
  // where ring item `it` is on screen under the current zoom (px), and its bubble radius (px)
  function onScreen(it) {
    const cr = ringBox(), u = ring._u, z = zoom || { Z: 1, Px: 0, Py: 0, Fx: 0, Fy: 0 };
    const X = z.Fx + z.Z * (it.px - z.Px), Y = z.Fy + z.Z * (it.py - z.Py);
    return { x: cr.left + X * u, y: cr.top + Y * u, R: BUB / 2 * z.Z * u };
  }
  const neighbours = k => { const O = ['sand', 'liquid', 'solid', 'clay', 'drawing'], i = O.indexOf(k); return [O[(i + 1) % 5], O[(i + 4) % 5]]; };
  // orbs.js reads this while the ring and the detail screen hand over
  const orbFrom = () => { const [a, b] = neighbours(cur); return { a: onScreen(items.find(it => it.k === a)), b: onScreen(items.find(it => it.k === b)) }; };

  function setZoom(hit, Z, Fpx) {                                        // Fpx: where the item should be on screen
    const cr = ringBox(), u = ring._u;
    zoom = { Z, Px: hit.px, Py: hit.py, Fx: (Fpx.x - cr.left) / u, Fy: (Fpx.y - cr.top) / u };
  }
  const angTo = (it, target) => { const d = target - (it.a0 + phi); return Math.atan2(Math.sin(d), Math.cos(d)); };

  // Ring ⇄ detail is one camera move. The zoom always settles first, then everything crossfades in place:
  // the clicked glass bubble → the 3D stage bubble, its model → the room, the neighbour bubbles → the top/bottom circles.
  // handoff (0 → 1) drives that crossfade; orbs.js reads it too.
  let handoff = 0;
  const SLOW = /[?&]slow/.test(location.search) ? 6 : 1;
  function enter(k) {
    if (mode !== 'idle') return;
    detail.scrollTop = 0; mode = 'spin'; body.classList.add('is-spin'); body.classList.remove('is-centre'); say.classList.remove('is-on');
    setMat(k, false); setPers(pers);
    const hit = items.find(it => it.k === k), st = stageBox(), u = ring._u;
    const Zend = st.d / (BUB * u), turn = reduce ? 0 : angTo(hit, Math.PI), phi0 = phi, D = (reduce ? 500 : 1750) * SLOW;
    items.forEach(it => { it.rm = 1; it.s = 1; it.op = 1; it.spin = 0; it.mop = 1; it.bop = 1; });
    handoff = 0;
    let t0 = 0, handed = false;
    (function f(now) {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / D);
      phi = phi0 + turn * ease(Math.min(1, p / .6));                     // swing it round to the left early
      const e = ease(Math.min(1, p / .78));                              // the zoom lands at 78%, then holds still
      drawRing(now);
      zoom = null; const s0 = onScreen(hit);                             // where it would be without zoom
      setZoom(hit, Math.pow(Zend, e), { x: s0.x + (st.x - s0.x) * e, y: s0.y + (st.y - s0.y) * e });
      handoff = band(p, .66, .98);
      for (const it of items) if (it !== hit) it.op = 1 - handoff;
      hit.mop = 1 - band(p, .55, .9); hit.bop = 1 - handoff;
      if (!handed && p > .62) {
        handed = true;
        detail.classList.add('is-on', 'is-intro', 'is-grow'); detail.setAttribute('aria-hidden', 'false');
        SB('start'); window.Stage3D && Stage3D.fade(1, D * .34);
      }
      if (p < 1) return requestAnimationFrame(f);
      ring.classList.add('is-off'); detail.classList.remove('is-grow'); mode = 'detail'; handoff = 1;
      $('#back').focus({ preventScroll: true });
      setTimeout(() => detail.classList.remove('is-intro'), 700);
    })(0);
  }
  items.forEach(it => it.el.addEventListener('click', () => enter(it.k)));

  /* ---------- detail → ring: the same move backwards ---------- */
  function leave() {
    if (mode !== 'detail') return;
    mode = 'back'; detail.scrollTop = 0;
    const hit = items.find(it => it.k === cur), st = stageBox(), u = ring._u, Zend = st.d / (BUB * u);
    // the material on screen now (it may have been switched) sits where the stage is, its neighbours above and below
    phi = Math.PI - hit.a0;
    items.forEach(it => { it.rm = 1; it.s = 1; it.spin = 0; it.op = it === hit ? 1 : 0; it.mop = it === hit ? 0 : 1; it.bop = it === hit ? 0 : 1; });
    handoff = 1;
    drawRing(); setZoom(hit, Zend, st);
    ring.classList.remove('is-off');
    detail.classList.add('is-grow', 'is-leaving');
    const D = (reduce ? 450 : 1550) * SLOW, phi0 = phi;
    window.Stage3D && Stage3D.fade(0, D * .3);
    setTimeout(() => body.classList.remove('is-spin'), D * .55);
    let t0 = 0, closed = false;
    (function f(now) {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / D);
      handoff = 1 - band(p, 0, .3);                                      // crossfade back in place first…
      for (const it of items) if (it !== hit) it.op = 1 - handoff;
      hit.bop = 1 - handoff; hit.mop = band(p, .12, .5);
      const e = ease(band(p, .2, 1));                                    // …then zoom out
      phi = phi0 + (reduce ? 0 : .35) * e;                               // and the ring carries on turning clockwise
      drawRing(now);
      zoom = null; const s0 = onScreen(hit);
      setZoom(hit, Math.pow(Zend, 1 - e), { x: st.x + (s0.x - st.x) * e, y: st.y + (s0.y - st.y) * e });
      if (!closed && p > .34) {
        closed = true;
        detail.classList.remove('is-on', 'is-grow', 'is-leaving', 'is-intro'); detail.setAttribute('aria-hidden', 'true'); SB('stop');
      }
      if (p < 1) return requestAnimationFrame(f);
      zoom = null; mode = 'idle'; handoff = 0; items.forEach(it => { it.op = 1; it.mop = 1; it.bop = 1; });
      hit.el.focus({ preventScroll: true });
    })(0);
  }  $('#back').addEventListener('click', leave);
  addEventListener('keydown', e => { if (e.key === 'Escape') leave(); });
  /* ---------- detail content ---------- */
  const dt = $('#dt');
  function setMat(k, animate = true) {
    const m = MAT[k]; cur = k;
    root.style.setProperty('--acc', m.acc); root.style.setProperty('--acc-ink', m.ink); root.style.setProperty('--acc-text', m.text);
    $$('.mini').forEach(b => b.setAttribute('aria-selected', b.dataset.k === k));
    SB('setMat', k);
    const apply = () => { $('#dtName').textContent = m.name; $('#dtSub').textContent = m.sub; $('#dtDesc').innerHTML = m.desc; };
    if (!animate) return apply();
    dt.classList.add('dt-swap');
    requestAnimationFrame(() => { apply(); requestAnimationFrame(() => dt.classList.remove('dt-swap')); });
  }
  function setPers(p) {
    pers = p; SB('setPers', p);
    $$('.chip').forEach(c => c.setAttribute('aria-checked', c.dataset.p === p));
  }
  $$('.mini').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.k === cur || (MT.turning && MT.turning())) return;
    const d = (RING.indexOf(b.dataset.k) - RING.indexOf(cur) + 5) % 5;   // next door: turn the ring; further: just switch
    if (d === 1 || d === 4) stepMat(d === 1 ? 1 : -1); else setMat(b.dataset.k);
  }));
  /* ---------- the neighbour bubbles top and bottom (orbs.js), and the wheel: easy ways to the next material ----------
     click the top bubble → the next one on the ring, the bottom bubble → the previous one.
     On the stage screen the wheel steps through the materials too: down → the bottom one, up → the top one.
     Once all five have had their turn going down, the wheel scrolls on down to CHARACTER as usual. */
  const RING = ['sand', 'liquid', 'solid', 'clay', 'drawing'];
  // switching to a neighbour turns the ring (orbs.js rolls the bubbles and the stage), then the content swaps
  const stepMat = d => {
    if (MT.turning && MT.turning()) return;
    const k = RING[(RING.indexOf(cur) + d + 5) % 5];
    if (MT.turn) MT.turn(d, k, () => setMat(k)); else setMat(k);
  };
  detail.addEventListener('click', e => {
    if (mode !== 'detail' || (e.target instanceof Element && e.target.closest('button, a, .st-disc, input'))) return;
    const o = MT.orbAt && MT.orbAt(e.clientX, e.clientY);
    if (o) { stepMat(o === 'top' ? 1 : -1); seen = 1; }
  });
  detail.addEventListener('pointermove', e => detail.classList.toggle('orb-hover', !!(MT.orbAt && MT.orbAt(e.clientX, e.clientY))), { passive: true });
  let acc = 0, lock = 0, seen = 1;
  detail.addEventListener('wheel', e => {
    if (mode !== 'detail' || detail.scrollTop > 4 || e.ctrlKey) { if (detail.scrollTop > 4) seen = 1; return; }
    const down = e.deltaY > 0;
    if (down && seen >= 5) return;                                   // every material seen: carry on down to CHARACTER
    if (!down && e.deltaY === 0) return;
    e.preventDefault();
    const now = performance.now();
    if (now < lock) return;                                          // one step per flick (trackpads send many events)
    acc += e.deltaY;
    if (Math.abs(acc) < 40) return;
    acc = 0; lock = now + 1500;                                      // the ring takes a moment to turn
    stepMat(down ? -1 : 1); seen = down ? seen + 1 : Math.max(1, seen - 1);
  }, { passive: false });
  $$('.chip').forEach(c => c.addEventListener('click', () => setPers(c.dataset.p)));
  $('#clear').addEventListener('click', () => SB('clear'));

  // shared with three-scene.js (3D ring + 3D cursor)
  window.MT = { items, C, ring, EXPR, orbFrom, get mode() { return mode; }, get cur() { return cur; }, get pers() { return pers; }, get zoom() { return zoom; }, get handoff() { return handoff; } };
  /* ---------- start ---------- */
  setMat('liquid', false); setPers('none');
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('is-enter')));
  // material.html#clay opens that material's detail straight away
  function openNow(k) {
    setMat(k, false); ring.classList.add('is-off'); body.classList.add('is-spin');
    items.forEach(it => { it.op = 0; it.rm = it.k === k ? 0 : 1.9; });
    detail.classList.add('is-on', 'is-intro'); detail.setAttribute('aria-hidden', 'false'); mode = 'detail';
    setTimeout(() => detail.classList.remove('is-intro'), 1200);
    requestAnimationFrame(() => SB('start'));
  }
  const h = location.hash.slice(1);
  if (MAT[h]) openNow(h);
})();
