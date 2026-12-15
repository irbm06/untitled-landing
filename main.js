// UNTITLED landing — Frame 3 (dark) → click lamp → Frame 4 (light + burst) → Frame 5 (page)
(() => {
  const W = 7749;                       // Figma frame width; 1 unit = (innerWidth - side margins) / W px
  const MX = 0.07;                      // side margin per side, as a share of the window (CSS --mx: 7vw)
  const LAMP = [3630, 2145];            // lamp centre in units (where everything bursts from)
  const body = document.body;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // visible width with the page scrollbar taken off (0 for overlay scrollbars); measured once so the layout
  // is already centred on the visible area before the scrollbar shows up after the intro
  const SB = (() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;top:-999px;width:100px;height:100px;overflow:scroll'; document.body.appendChild(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; })();
  const vw = () => innerWidth - SB;
  document.documentElement.style.setProperty('--vw', vw() + 'px');
  let u = vw() * (1 - 2 * MX) / W;          // content unit (inside the side margins)
  let uf = vw() / W, mxpx = vw() * MX;      // full-width unit for the floating shapes; margin in px
  const K = 1 - 2 * MX, SHAPE_SCALE = 0.92;  // shapes spread over the whole window (80% of the earlier 1.15)
  const toFullX = x => MX * W + x * K;       // content x (units) → full-width x (units)

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);

  // [image, Frame 5 centre x, y, size, Frame 4 centre x, y, size | null, parallax, bob seconds, blur (units)]
  // Fewer shapes than the Figma frame; the big near ones are out of focus like the posters' depth of field.
  const SHAPES = [
    ['sphere_orange', 6500, 320, 3706, 5039, 556, 245, .10, 9, 45],
    ['star_blue', -200, -300, 3800, 3211, 433, 681, .06, 8, 55],
    ['star_cyan', 7250, 3850, 2600, 4098, 4880, 577, .12, 7, 18],
    ['sphere_orange', 750, 6155, 2900, 1626, 4041, 464, .14, 8, 30],
    ['sphere_blue', 6700, 4925, 900, 3551, 3624, 349, .2, 6, 0],
    ['bar_cyan', 3300, 16060, 900, 4149, 4383, 560, .16, 6, 0],
    ['cube_yellow', 1975, 8325, 1450, null, null, null, .12, 7, 0],
    ['roundcube_cyan', 6500, 8150, 3000, null, null, null, .08, 9, 28],
    ['star_pink', 1000, 13960, 5000, null, null, null, .05, 10, 70],
    ['torus_half_orange', 5900, 14695, 1500, null, null, null, .18, 6, 8],
    // extra scattered pieces so the full-width background never looks empty
    ['roundcube_pink', 1250, 3750, 2700, null, null, null, .08, 9, 30],   // big soft pink cube filling the hero's lower-left (behind the cone)
    ['cone_orange', 400, 2900, 1100, null, null, null, .15, 7, 0],
    ['dome_blue', 7300, 6600, 1300, null, null, null, .12, 8, 10],
    ['rock_cyan', 450, 10400, 1200, null, null, null, .16, 7, 0],
    ['sphere_blue', 5600, 10200, 600, null, null, null, .22, 6, 0],
    ['cylinder_blue', 7200, 11300, 1400, null, null, null, .1, 8, 12],
    ['star_orange', 2200, 16600, 1300, null, null, null, .14, 6, 0],
    ['rock_orange', 6900, 17200, 1100, null, null, null, .18, 7, 0],
    // ABOUT section (Figma Page 3): big soft shapes around the copy and the room; y pre-shifted for their parallax
    ['sphere_orange', -250, 45710, 3000, null, null, null, .04, 9, 45],
    ['roundcube_cyan', 7700, 48875, 3000, null, null, null, .05, 9, 28],
    ['sphere_blue', 450, 50090, 1400, null, null, null, .06, 8, 18],
  ];

  const host = document.getElementById('shapes');
  const shapes = SHAPES.map(([img, x, y, s, x4, y4, s4, par, bob, blur], i) => {
    const el = document.createElement('div');
    el.className = 'shape';
    el.innerHTML = `<img src="assets/shapes/${img}.png" alt="">`;
    el.style.setProperty('--blur', blur);
    el.style.setProperty('--bob', bob + 's');
    el.style.setProperty('--bobd', (-i * 0.7) + 's');
    el.style.setProperty('--amp', Math.round(s * 0.025 + 20));
    el.style.setProperty('--spin', (i % 2 ? -1 : 1) * (2 + (i % 4)) + 'deg');
    host.appendChild(el);
    const spin = (i % 2 ? -1 : 1) * (35 + 12 * (i % 4));
    return { el, x, y, s, S: s * SHAPE_SCALE, f4: x4 == null ? null : [x4, y4, s4], par, spin, i };
  });

  // place each shape at its Frame 5 box, then move it with transforms
  function layout() {
    document.documentElement.style.setProperty('--vw', vw() + 'px');
    u = vw() * K / W; uf = vw() / W; mxpx = vw() * MX;
    for (const sh of shapes) {                // x across the full window, y follows the content
      Object.assign(sh.el.style, {
        left: (sh.x - sh.S / 2) * uf + 'px', top: sh.y * u - sh.S * uf / 2 + 'px',
        width: sh.S * uf + 'px', height: sh.S * uf + 'px',
      });
    }
  }
  const tf = (sh, cx, cy, size, rot, extraY = 0) =>
    `translate(${(toFullX(cx) - sh.x) * uf}px, ${(cy - sh.y) * u + extraY}px) scale(${size * K / sh.S}) rotate(${rot}deg)`;   // cx/cy/size in content units

  function setState(state) {
    for (const sh of shapes) {
      const st = sh.el.style;
      if (state === 3) {
        st.transition = 'none';
        st.transform = tf(sh, LAMP[0], LAMP[1], 40, sh.spin);
        st.opacity = 0;
      } else if (state === 4) {
        // burst out of the lamp: fast start, long soft landing (easeOutExpo), no overshoot
        if (!sh.f4) continue;
        const d = reduce ? 0 : 70 * (sh.i % 6);
        st.transition = `transform 1.6s cubic-bezier(.16,1,.3,1) ${d}ms, opacity .6s cubic-bezier(.33,1,.68,1) ${d}ms`;
        st.transform = tf(sh, ...sh.f4, 0);
        st.opacity = 1;
      } else if (state === 5) {
        // drift to the page layout: gentle ease-in-out (easeInOutQuart-ish), staggered
        const d = reduce ? 0 : (sh.f4 ? 60 * (sh.i % 5) : 220 + 70 * (sh.i % 7));
        const dur = sh.f4 ? 2.2 : 2;
        st.transition = `transform ${dur}s cubic-bezier(.76,0,.24,1) ${d}ms, opacity 1s cubic-bezier(.33,1,.68,1) ${d}ms`;
        st.transform = 'none';
        st.opacity = 1;
        sh.settled = performance.now() + d + dur * 1000 + 50;
      }
    }
  }

  // ---------- sound: a small "딸깍" (switch press + release) and a soft hum as the light comes on ----------
  let ac;
  function click(t, gain, freq) {
    const n = ac.createBuffer(1, ac.sampleRate * 0.03, ac.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
    const src = ac.createBufferSource(); src.buffer = n;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.4;
    const g = ac.createGain(); g.gain.value = gain;
    src.connect(bp).connect(g).connect(ac.destination); src.start(t);
    const o = ac.createOscillator(); const og = ac.createGain();
    o.frequency.setValueAtTime(freq * 0.55, t); o.frequency.exponentialRampToValueAtTime(freq * 0.25, t + 0.03);
    og.gain.setValueAtTime(gain * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(og).connect(ac.destination); o.start(t); o.stop(t + 0.05);
  }
  function hum(t) {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * 2;
      o.connect(lp); o.start(t + i * 0.06); o.stop(t + 1.7);
    });
    lp.connect(g).connect(ac.destination);
  }
  function playSwitch() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + 0.01;
      click(t, 0.9, 3200);          // press
      click(t + 0.075, 0.45, 2400);  // release
      hum(t + 0.1);
    } catch (e) { /* no audio: keep going silently */ }
  }

  // ---------- sequence ----------
  const lamp = document.getElementById('lamp');
  const intro = document.getElementById('intro');
  // Frame 4 → 5: the character flies one loop-de-loop in the air and lands in its
  // Frame 5 spot; the last frame simply stays there as the page's character.
  const FLY_MS = 2600;

  // Blender-rendered flight (assets/fly/fly_0001..0062.webp, see char_fly.blend):
  // the character spins, flaps its paws, wags its tail. FLY_HEAD is where the
  // head centre sits in each frame (0..1 of the square image), exported from Blender,
  // so the page can keep the head on the loop path while the body turns around it.
  const FLY_N = 62, FLY_HEADFRAC = 0.2273;                 // head diameter / image width
  const FLY_HEAD = [[0.5372,0.405],[0.5508,0.4031],[0.5645,0.4017],[0.5772,0.4029],[0.5877,0.4084],[0.5954,0.4179],[0.6005,0.4299],[0.6039,0.442],[0.6067,0.4523],[0.6092,0.4602],[0.6116,0.4657],[0.6137,0.4695],[0.6148,0.4707],[0.6145,0.4689],[0.6125,0.4643],[0.608,0.4573],[0.6002,0.4484],[0.5883,0.4383],[0.5716,0.4278],[0.5502,0.4179],[0.5244,0.4097],[0.4956,0.4041],[0.4655,0.402],[0.4366,0.4038],[0.4117,0.4094],[0.3933,0.4181],[0.3832,0.4289],[0.3825,0.4403],[0.3907,0.4508],[0.4064,0.459],[0.427,0.4638],[0.4495,0.4647],[0.4706,0.4618],[0.4876,0.4558],[0.4987,0.4478],[0.5028,0.4389],[0.5004,0.4304],[0.4923,0.4233],[0.4803,0.4182],[0.466,0.4153],[0.4514,0.4147],[0.4377,0.4159],[0.426,0.4184],[0.4167,0.4217],[0.4102,0.4253],[0.406,0.4288],[0.4041,0.4317],[0.4038,0.4339],[0.4049,0.4354],[0.4068,0.437],[0.4095,0.4393],[0.413,0.4431],[0.4173,0.449],[0.4221,0.4562],[0.427,0.4626],[0.4316,0.4652],[0.4359,0.463],[0.4402,0.4575],[0.4448,0.4516],[0.4497,0.4474],[0.4549,0.4452],[0.46,0.4443]];
  // head centre + diameter (units) of the Frame 4 and Frame 5 character pictures
  const HEAD4 = { x: 3697, y: 1525, d: 515 }, HEAD5 = { x: 3613, y: 1724, d: 347 };   // hero shrunk to 70% around the logo centre
  const flyImgs = [];
  for (let i = 1; i <= FLY_N; i++) {                         // preload while Frame 3 waits for the click
    const im = new Image();
    im.src = `assets/fly/fly_${String(i).padStart(4, '0')}.webp`;
    flyImgs.push(im);
  }
  const easeInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const flyEl = document.getElementById('charFly');
  const flyPos = document.getElementById('charPos');
  let flyE = 0;                                              // current flight progress (kept for resize)
  function placeFly(e) {
    flyE = e;
    const i = Math.min(FLY_N - 1, Math.round(e * (FLY_N - 1)));
    // loop size (units): wide and a little flat so the hat never leaves the top of the screen
    const a = e * Math.PI * 2, RX = 700, RY = 364, damp = 1 - e * 0.25;
    // head path: drift F4 → F5 while circling right → over the top → left → down
    const hx = HEAD4.x + (HEAD5.x - HEAD4.x) * e + RX * Math.sin(a) * damp;
    const hy = HEAD4.y + (HEAD5.y - HEAD4.y) * e - RY * (1 - Math.cos(a)) * damp;
    const w = (HEAD4.d + (HEAD5.d - HEAD4.d) * e) / FLY_HEADFRAC;
    if (flyEl.src !== flyImgs[i].src) flyEl.src = flyImgs[i].src;
    flyPos.style.width = flyPos.style.height = (w * u) + 'px';
    flyPos.style.left = mxpx + ((hx - FLY_HEAD[i][0] * w) * u) + 'px';
    flyPos.style.top = ((hy - FLY_HEAD[i][1] * w) * u) + 'px';
    flyPos.classList.toggle('is-behind', e >= 0.5);     // in front of the logo first, behind it at the end
  }
  window.__placeFly = placeFly;                            // debug: freeze at progress e (0..1)

  function flyLoop() {
    if (reduce) return placeFly(1);
    const t0 = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - t0) / FLY_MS);
      placeFly(easeInOut(p));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  let started = false;
  function lightUp() {
    if (started) return; started = true;
    playSwitch();
    body.classList.add('is-lit');                       // Frame 4
    requestAnimationFrame(() => setState(4));
    setTimeout(() => {                                  // Frame 5
      body.classList.add('is-f5');
      intro.classList.add('is-gone');
      setState(5);
      flyLoop();
    }, reduce ? 200 : 2400);
    setTimeout(() => {
      body.classList.remove('is-intro');
      body.classList.add('is-ready');
      intro.setAttribute('aria-hidden', 'true');
      onScroll();
    }, reduce ? 400 : 4700);
    setTimeout(() => intro.remove(), reduce ? 600 : 5200);
  }
  lamp.addEventListener('click', lightUp);

  // ---------- verbs: split into letters, each word gets its own motion ----------
  const verbs = [...document.querySelectorAll('.verb[data-fx]')];
  for (const v of verbs) {
    const text = v.textContent.trim();
    v.setAttribute('aria-label', text);
    if (v.dataset.fx === 'pour') {
      v.innerHTML = `<span class="pour-base" aria-hidden="true">${text}</span><span class="pour-fill" aria-hidden="true">${text}</span>`;
    } else {
      v.innerHTML = [...text].map((c, i) => `<span class="ch" aria-hidden="true" style="--i:${i}">${c}</span>`).join('');
    }
  }
  function prepVerbs() {
    for (const v of verbs) {
      const chs = [...v.querySelectorAll('.ch')], n = chs.length;
      if (v.dataset.fx === 'mix') {                          // spin each letter around the word's centre
        const mid = v.offsetWidth / 2;
        chs.forEach((c, i) => {
          c.style.setProperty('--ox', (mid - c.offsetLeft) + 'px');
          c.style.setProperty('--spin0', ((i % 2 ? -1 : 1) * (320 + 70 * i)) + 'deg');
        });
      } else if (v.dataset.fx === 'crumble') {             // later letters give way more and more
        chs.forEach((c, i) => {
          const k = n > 1 ? i / (n - 1) : 1, s = i % 3 === 1 ? -1 : 1;
          c.style.setProperty('--rot', (s * (4 + 62 * Math.pow(k, 1.4))).toFixed(1) + 'deg');
          c.style.setProperty('--dy', (0.03 + 0.42 * Math.pow(k, 1.6)).toFixed(3) + 'em');
          c.style.setProperty('--dx', (s * (0.01 + 0.1 * k)).toFixed(3) + 'em');
        });
      }
    }
    for (const h of document.querySelectorAll('.sweep')) {  // the orange bar needs the word's width
      h.style.setProperty('--tw', h.querySelector('.head-txt').offsetWidth + 'px');
    }
  }
  // 붓고: the fill rises from the bottom with a wobbling liquid surface
  function pourIn(v) {
    const fill = v.querySelector('.pour-fill');
    if (reduce) { fill.style.clipPath = 'none'; return; }
    const t0 = performance.now() + 350, DUR = 2200;
    (function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / DUR));
      const level = 1 - Math.pow(1 - p, 2.2);                // fast pour, slows as it fills
      const amp = 7 * (1 - p) + 1.2, ph = now / 140;
      const pts = [];
      for (let x = 0; x <= 100; x += 4) {
        const y = (1 - level) * 108 - 4 + amp * Math.sin(x * 0.11 + ph) + amp * 0.5 * Math.sin(x * 0.27 - ph * 1.3);
        pts.push(`${x}% ${Math.max(-10, Math.min(110, y)).toFixed(2)}%`);
      }
      fill.style.clipPath = p >= 1 ? 'none' : `polygon(${pts.join(',')}, 100% 110%, 0% 110%)`;
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
  }
  verbs.forEach(v => { if (v.dataset.fx === 'pour') v.addEventListener('reveal', () => pourIn(v)); });

  // ---------- AIMLESS: the shapes pour into the empty room (60 Blender frames) ----------
  const room = document.getElementById('aimlessRoom');
  const ROOM_N = 60, roomImgs = [];
  function preloadRoom() {
    if (roomImgs.length) return;
    for (let i = 1; i <= ROOM_N; i++) {
      const im = new Image(); im.src = `assets/aimless/drop_${String(i).padStart(4, '0')}.webp?v=3`; roomImgs.push(im);
    }
  }
  room.addEventListener('reveal', () => {
    preloadRoom();
    if (reduce) { room.src = roomImgs[ROOM_N - 1].src; return; }
    const t0 = performance.now() + 400, DUR = 2500;
    (function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / DUR));
      const i = Math.min(ROOM_N - 1, Math.floor(p * ROOM_N));
      if (room.src !== roomImgs[i].src) room.src = roomImgs[i].src;
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
  });

  // ---------- under the title: the character flies by again, leaving a white trail ----------
  const fpath = document.getElementById('flightPath');
  const flyby = document.getElementById('flyby'), flybyImg = document.getElementById('flybyImg');
  const sparkHost = document.getElementById('sparkles');
  const FL = fpath.getTotalLength(), FS = [];
  for (let k = 0; k <= 240; k++) { const q = fpath.getPointAtLength(FL * k / 240); FS.push([q.x, q.y]); }
  fpath.style.strokeDasharray = FL; fpath.style.strokeDashoffset = FL;
  const FLYBY_W = 2600;                                      // character image width (units)
  const TRAIL_FADE = 3400;                                   // how far behind the character the trail has faded out (units)
  const fadeGrad = document.getElementById('trailFade');
  let lastSparkP = -1, chimed = false;

  // once the character appears, the page glides down on its own so it flies the whole way in one go
  let auto = null, autoArmed = true;
  const AUTO_MS = 4000;
  function stopAuto() {                                      // the user takes over (ignore the tail of the scroll that started it)
    if (auto && performance.now() - auto.t0 > 700) { cancelAnimationFrame(auto.raf); auto = null; }
  }
  ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach(ev => addEventListener(ev, stopAuto, { passive: true }));
  function startAuto() {
    if (reduce || auto) return;
    const endY = FS[FS.length - 1][1] * u - innerHeight * 0.55 + 4;   // where the character reaches the end of the path
    const from = scrollY, dist = endY - from;
    if (dist <= 0) return;
    const t0 = performance.now(), dur = AUTO_MS * Math.min(1, dist / (endY - (FS[0][1] * u - innerHeight * 0.55)));
    auto = { t0 };
    (function step(now) {
      if (!auto) return;
      const p = Math.min(1, (now - t0) / dur);
      const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;   // ease in-out
      scrollTo({ top: from + dist * e, behavior: 'instant' });
      if (p < 1) auto.raf = requestAnimationFrame(step); else auto = null;
    })(t0);
  }
  function chime() {                                         // a little "뾰로롱"
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + 0.01;
      [1318.5, 1568, 1975.5, 2637].forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), s = t + i * 0.07;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.05, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.5);
        o.connect(g).connect(ac.destination); o.start(s); o.stop(s + 0.55);
      });
    } catch (e) { /* silent */ }
  }
  function spark(x, y, burst) {
    const n = burst ? 5 : 1;
    for (let k = 0; k < n; k++) {
      const s = document.createElement('i');
      s.className = 'spark';
      const size = 60 + Math.random() * 70, ang = Math.random() * Math.PI * 2, dist = (burst ? 520 : 220) * (0.4 + Math.random());
      s.style.cssText = `left:${mxpx + (x + (Math.random() - .5) * 420) * u}px;top:${(y + (Math.random() - .5) * 420) * u}px;--s:${size.toFixed(0)};` +
        `--c:${Math.random() < 0.5 ? '#fff' : '#fff3a8'};` +
        `--tx:${(Math.cos(ang) * dist * u).toFixed(1)}px;--ty:${(Math.sin(ang) * dist * u - 120 * u).toFixed(1)}px`;
      s.addEventListener('animationend', () => s.remove());
      sparkHost.appendChild(s);
    }
  }
  function updateFlyby() {
    const yT = (scrollY + innerHeight * 0.55) / u;           // the character rides at 55% of the screen height
    let len;
    if (yT <= FS[0][1]) len = 0;
    else if (yT >= FS[FS.length - 1][1]) len = FL;
    else {
      let k = 1; while (FS[k][1] < yT) k++;
      const a = FS[k - 1], b = FS[k], f = (yT - a[1]) / Math.max(1e-6, b[1] - a[1]);
      len = FL * (k - 1 + f) / 240;
    }
    const p = len / FL;
    fpath.style.strokeDashoffset = FL - len;
    const on = p > 0.002 && p < 0.995;
    const pt = fpath.getPointAtLength(len);
    // fade the trail out from the top: transparent TRAIL_FADE units behind the character, solid at it
    fadeGrad.setAttribute('y1', pt.y - TRAIL_FADE);
    fadeGrad.setAttribute('y2', pt.y - 150);
    const wasOn = flyby.classList.contains('on');
    flyby.classList.toggle('on', on);
    if (on !== wasOn) spark(pt.x, pt.y - 300, true);          // pop of sparkles when it appears / leaves
    if (p <= 0) autoArmed = true;                              // re-arm after scrolling back above the start
    if (on && autoArmed && p < 0.3 && body.classList.contains('is-ready')) { autoArmed = false; startAuto(); }
    if (!on) { lastSparkP = p; return; }
    if (!chimed && body.classList.contains('is-ready')) { chimed = true; chime(); }
    const i = Math.min(FLY_N - 1, Math.round(p * (FLY_N - 1)));
    if (flybyImg.src !== flyImgs[i].src) flybyImg.src = flyImgs[i].src;
    const W = FLYBY_W, hx = pt.x, hy = pt.y - W * 0.3;     // the trail comes out from under the character
    Object.assign(flyby.style, {
      width: W * u + 'px', height: W * u + 'px',
      left: mxpx + (hx - FLY_HEAD[i][0] * W) * u + 'px', top: (hy - FLY_HEAD[i][1] * W) * u + 'px',
    });
    if (Math.abs(p - lastSparkP) > 0.025) { spark(pt.x, pt.y - W * 0.12, false); lastSparkP = p; }   // sparse glints
  }

  // ---------- NAMELESS: click the lamp → it flickers, the panel goes dark, the light stays on ----------
  // either lamp swaps the two screens together:
  //   A: logo panel grey (black logo) | lamp panel dark      B: logo panel dark (white logo) | lamp panel grey
  // and only the panel that is dark lights up, after a flicker. The page starts on A with the light off.
  const logoPanel = document.querySelector('.panel--dark.lit-panel');
  const lampPanel = document.querySelector('.panel--grey.lit-panel');
  const panelBtns = [...document.querySelectorAll('.panel-switch')];
  let panelBusy = false, scene = 'a';
  for (const btn of panelBtns) {
    btn.addEventListener('click', () => {
      if (panelBusy) return;
      playSwitch();
      panelBusy = true;
      scene = scene === 'a' ? 'b' : 'a';
      const lit = scene === 'b' ? logoPanel : lampPanel, other = scene === 'b' ? lampPanel : logoPanel;
      const swap = () => {
        other.classList.remove('is-on', 'is-dark');
        other.classList.toggle('is-light', other === lampPanel);
        lit.classList.remove('is-light');
        lit.classList.add('is-dark');
      };
      // light up the dark panel: a few flickers, then it stays on (as in the intro)
      const lightUp = () => {
        const flick = reduce ? [] : [120, 190, 270, 400, 470, 620];
        flick.forEach((t, k) => setTimeout(() => lit.classList.toggle('is-on', k % 2 === 0), t));
        setTimeout(() => { lit.classList.add('is-on'); panelBusy = false; }, reduce ? 0 : 780);
      };
      panelBtns.forEach(b => b.setAttribute('aria-label', scene === 'b' ? '화면 바꾸기' : '전등 켜기'));

      // the new screen spreads out from each panel's lamp in a soft circle (View Transitions where supported)
      if (reduce || !document.startViewTransition) { swap(); lightUp(); return; }
      const origins = [logoPanel, lampPanel].map(p => {
        const pr = p.getBoundingClientRect(), lr = p.querySelector('.panel-switch').getBoundingClientRect();
        const x = lr.left + lr.width / 2 - pr.left, y = lr.top + lr.height * 0.4 - pr.top;
        return { x, y, r: Math.hypot(Math.max(x, pr.width - x), Math.max(y, pr.height - y)) };
      });
      const vt = document.startViewTransition(swap);
      vt.ready.then(() => {
        ['nl-logo', 'nl-lamp'].forEach((name, k) => {
          const { x, y, r } = origins[k];
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 900, easing: 'cubic-bezier(.5, 0, .2, 1)', pseudoElement: `::view-transition-new(${name})` });
        });
      }).catch(() => {});
      vt.finished.finally(lightUp);
    });
  }
  // scrolling down to NAMELESS turns the light on by itself, once (the lamp still toggles it after that)
  if (panelBtns.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => { if (scene === 'a' && !panelBusy) panelBtns[0].click(); }, 350);
    }, { threshold: .6 });
    io.observe(logoPanel);
  }

  // ---------- POINTLESS: the target spins in and pings; three friends fly in to the sandbox ----------
  const target = document.querySelector('.target');
  const plBlock = target.closest('.block');
  plBlock.addEventListener('reveal', () => {
    if (reduce) return;
    setTimeout(() => {                                        // one ripple once the target has landed
      const br = plBlock.getBoundingClientRect(), tr = target.getBoundingClientRect();
      const p = document.createElement('i'); p.className = 'target-ping';
      Object.assign(p.style, { left: tr.left - br.left + 'px', top: tr.top - br.top + 'px', width: tr.width + 'px', height: tr.height + 'px' });
      p.addEventListener('animationend', () => p.remove());
      plBlock.appendChild(p);
    }, 1700);
  });

  // Each character is a Blender render sequence: FLY frames (spins round in 3D, lid flapping, squashes on
  // landing) played while the picture travels along its curve, then an IDLE loop (bob, wave, lid flap).
  const plChars = [...document.querySelectorAll('.pl-char')];
  const PL_FLY = 36, PL_IDLE = 40, PL_FPS = 20;
  const plSrc = (c, kind, i) => `assets/pointless/3d/${c}_${kind}_${String(i).padStart(2, '0')}.webp?v=3`;
  const plCache = [];
  function plPreload() {                                     // decode every frame up front so swaps never flash
    if (plCache.length) return;
    plChars.forEach(el => {
      for (let i = 0; i < PL_FLY; i++) { const im = new Image(); im.src = plSrc(el.dataset.char, 'fly', i); plCache.push(im); }
      for (let i = 0; i < PL_IDLE; i++) { const im = new Image(); im.src = plSrc(el.dataset.char, 'idle', i); plCache.push(im); }
    });
  }
  if (document.readyState === 'complete') setTimeout(plPreload, 1500); else addEventListener('load', () => setTimeout(plPreload, 1500));
  const bez = (a, b, c, d, t) => { const s = 1 - t; return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d; };
  const idling = [];
  function idleLoop(now) {
    idling.forEach(o => {
      const i = Math.floor((now - o.t0) / 1000 * PL_FPS) % PL_IDLE;
      if (i !== o.i) { o.i = i; o.el.src = plSrc(o.el.dataset.char, 'idle', i); }
    });
    requestAnimationFrame(idleLoop);
  }
  function flyIn(el, delay) {
    const [p0, p1, p2] = el.dataset.from.split(' ').map(s => s.split(',').map(Number));
    const DUR = PL_FLY / PL_FPS * 1000 * 1.0;
    const w = +el.style.getPropertyValue('--w'), h = +el.style.getPropertyValue('--h');
    const t0 = performance.now() + delay;
    let last = -1;
    el.src = plSrc(el.dataset.char, 'fly', 0);
    (function step(now) {
      const t = Math.max(0, Math.min(1, (now - t0) / DUR));
      const e = 1 - Math.pow(1 - t, 2.2);                     // swoops in fast, settles softly
      const x = bez(p0[0], p1[0], p2[0], 0, e), y = bez(p0[1], p1[1], p2[1], 0, e);
      const f = Math.round(t * (PL_FLY - 1));
      if (f !== last) { last = f; el.src = plSrc(el.dataset.char, 'fly', f); }
      el.style.opacity = Math.min(1, t * 6);
      el.style.transform = `translate(${x * u}px, ${y * u}px) scale(${0.7 + 0.3 * e})`;
      if (t < 1) return requestAnimationFrame(step);
      el.style.transform = ''; el.style.opacity = '';
      el.classList.add('landed');
      const x0 = +el.style.getPropertyValue('--x'), y0 = +el.style.getPropertyValue('--y');
      spark(x0 + w * 0.5, y0 + h * 0.4, true);               // a little pop as each one arrives
      idling.push({ el, t0: performance.now(), i: -1 });
      if (idling.length === 1) requestAnimationFrame(idleLoop);
    })(performance.now());
  }
  document.getElementById('sandbox').addEventListener('reveal', () => {
    plPreload();
    if (reduce) { plChars.forEach(c => c.classList.add('landed')); return; }
    plChars.forEach((c, i) => flyIn(c, 500 + i * 420));
  });

  // ---------- scroll: parallax, reveals, footprints ----------
  const reveals = [...document.querySelectorAll('.reveal')];

  // parallax: each shape glides toward its scroll target every frame (no stepping)
  let parallaxOn = false;
  function parallaxLoop() {
    const sy = scrollY, now = performance.now();
    for (const sh of shapes) {
      if (sh.settled && now < sh.settled) continue;
      if (sh.cur === undefined) { sh.cur = 0; sh.el.style.transition = 'none'; }
      const target = -sy * sh.par;
      sh.cur += (target - sh.cur) * 0.075;
      if (Math.abs(target - sh.cur) < 0.05) sh.cur = target;
      sh.el.style.transform = `translate3d(0, ${sh.cur.toFixed(2)}px, 0)`;
    }
    requestAnimationFrame(parallaxLoop);
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = innerHeight;
      body.classList.toggle('is-scrolled', scrollY > 40);
      if (!parallaxOn && body.classList.contains('is-ready') && !reduce) { parallaxOn = true; parallaxLoop(); }
      for (const el of reveals) {
        if (el.classList.contains('in')) continue;
        if (el.getBoundingClientRect().top < vh * 0.88) { el.classList.add('in'); el.dispatchEvent(new Event('reveal')); }
        else if (el === room && el.getBoundingClientRect().top < vh * 2) preloadRoom();
      }
      updateFlyby();
      updateGuide();
    });
  }

  // ---------- ending: the dashed line draws down with the scroll; pausing on the way glides to the button ----------
  const guide = document.getElementById('guide');
  const burst = document.getElementById('endBurst'), exploreBtn = document.querySelector('.explore-btn');
  let guideArmed = true, guideIdle = 0;
  function updateGuide() {
    const r = guide.getBoundingClientRect(), vh = innerHeight;
    const p = Math.max(0, Math.min(1, (vh * 0.8 - r.top) / r.height));
    guide.style.setProperty('--p', p.toFixed(4));
    const max = document.documentElement.scrollHeight - vh;
    // last stretch of the page: k 0→1 over the final 85% of a screen (long and gentle)
    const k = Math.max(0, Math.min(1, 1 - (max - scrollY) / (vh * 0.85)));
    const ke = k * k * (3 - 2 * k);
    const br = exploreBtn.getBoundingClientRect();
    burst.style.setProperty('--cy', (br.top + br.height / 2) + 'px');
    burst.style.setProperty('--k', ke.toFixed(4));
    exploreBtn.style.setProperty('--bs', (0.8 + 0.7 * ke).toFixed(4));   // grows smoothly from 80% to 150% (CSS eases each step)
    if (r.top > vh) guideArmed = true;                       // scrolled back up above the line: arm again
    clearTimeout(guideIdle);
    if (guideArmed && !reduce && p > 0.12 && scrollY < max - 40) {
      guideIdle = setTimeout(() => {                         // reader paused between the text and the button
        guideArmed = false;
        glideTo(document.documentElement.scrollHeight - innerHeight, 1300);
      }, 450);
    }
  }
  let glide = null;
  function glideTo(top, ms) {                                 // own eased tween (like the flyby auto-scroll)
    const from = scrollY, t0 = performance.now(), g = glide = {};
    (function step(now) {
      if (glide !== g) return;
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      scrollTo(0, from + (top - from) * e);
      if (t < 1) requestAnimationFrame(step); else glide = null;
    })(t0);
  }
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(ev => addEventListener(ev, () => { glide = null; }, { passive: true }));
  // → MATERIAL page: a white blob grows out of the button, then the page changes
  document.querySelector('.explore-btn').addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;          // let new-tab clicks through
    e.preventDefault();
    const href = e.currentTarget.getAttribute('href'), r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
    const veil = document.createElement('div'); veil.className = 'to-material';
    veil.style.cssText = `position:fixed;inset:0;z-index:999;background:#fff;pointer-events:none;clip-path:circle(0px at ${x}px ${y}px);transition:clip-path .75s cubic-bezier(.6,0,.3,1)`;
    document.body.appendChild(veil);
    requestAnimationFrame(() => requestAnimationFrame(() => { veil.style.clipPath = `circle(${R}px at ${x}px ${y}px)`; }));
    setTimeout(() => { location.href = href; }, 780);
  });
  addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('.to-material').forEach(v => v.remove()); });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { layout(); placeFly(flyE); prepVerbs(); if (!started) setState(3); onScroll(); });

  layout();
  placeFly(0);
  prepVerbs();
  if (document.fonts) document.fonts.ready.then(prepVerbs);  // letter widths change once the web font arrives
  setState(3);

  // preview switch for checking a single frame: ?state=4 or ?state=5
  const want = new URLSearchParams(location.search).get('state');
  if (want === '4' || want === '5') {
    started = true;
    document.documentElement.classList.add('no-anim');
    body.classList.add('is-lit');
    setState(4);
    if (want === '5') {
      body.classList.add('is-f5', 'is-ready'); body.classList.remove('is-intro');
      intro.remove(); setState(5); placeFly(1);
    }
    for (const sh of shapes) { sh.el.style.transition = 'none'; sh.settled = 0; }
    onScroll();
  }
})();
