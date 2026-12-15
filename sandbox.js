// The circle stage is a little sandbox: click / hold / drag inside it and the chosen material appears
// under the mouse and falls onto the floor grid. The chosen personality changes how everything moves.
// World units: the circle is 1000 × 1000 (centre 500,500, radius 500); drawing scales that to the screen.
(() => {
  const disc = document.querySelector('.st-disc');
  const cv = document.getElementById('sbMain'), lq = document.getElementById('sbLiquid');
  const ctx = cv.getContext('2d'), lctx = lq.getContext('2d');
  const gooBlur = document.getElementById('gooBlur'), hint = document.getElementById('stHint');
  const W = 1000, R = 500, CX = 500, CY = 500, G = 1900, TR = 10;            // TR: half the drawing tube width
  const TAN = Math.tan(5.61 * Math.PI / 180);                                   // the floor picture is tilted 5.61°
  const floorY = x => 805 - (x - 595) * TAN;
  const circBot = x => { const d = x - CX; return Math.abs(d) >= R ? CY : CY + Math.sqrt(R * R - d * d); };
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];

  /* ---------- sand: a height field of 3-unit columns ---------- */
  const COLW = 3, NC = Math.ceil(W / COLW), GH = 1.35, LIM = 3.3;
  const H = new Float32Array(NC), OK = new Uint8Array(NC);
  const xc = c => (c + .5) * COLW;
  for (let i = 0; i < NC; i++) OK[i] = floorY(xc(i)) < circBot(xc(i)) - 4 ? 1 : 0;
  const colOf = x => Math.max(0, Math.min(NC - 1, Math.floor(x / COLW)));
  const topOf = c => floorY(xc(c)) - H[c];
  const ground = x => { const c = colOf(x); return OK[c] ? topOf(c) : circBot(x); };
  function settle(c) {
    for (let n = 0; n < 80; n++) {
      const t = topOf(c), cand = [];
      for (const j of [c - 1, c + 1]) if (j >= 0 && j < NC && OK[j] && topOf(j) > t + LIM) cand.push(j);
      if (!cand.length) return;
      const j = cand.length > 1 ? pick(cand) : cand[0];
      H[c] -= GH; H[j] += GH; c = j;
    }
  }
  function deposit(x) {
    let c = colOf(x);
    if (!OK[c]) { const s = c < NC / 2 ? 1 : -1; while (c >= 0 && c < NC && !OK[c]) c += s; if (c < 0 || c >= NC) return; }
    H[c] += GH; settle(c);
  }
  function lift(c) {                                // take one grain off a column (returns its world position)
    if (!OK[c] || H[c] < GH) return null;
    const y = topOf(c); H[c] -= GH;
    if (c > 0) settle(c - 1); if (c < NC - 1) settle(c + 1);
    return { x: xc(c) + rnd(-1, 1), y };
  }

  /* ---------- state ---------- */
  let bodies = [], drops = [], grains = [], strokes = [], statics = [], sgrid = new Map(), sDirty = false;
  let mat = 'liquid', pers = 'excited', evT = 0, running = false;
  const ptr = { x: 0, y: 0, in: false, down: false, t: 0 };
  let drawing = null;
  const SOLID_COLS = ['#ff6a4a', '#ddeb5e', '#f874d6', '#55f0ff'], TUBE_COLS = ['#ff6a4a', '#ddeb5e', '#334dff', '#f874d6', '#55f0ff'];
  const PP = {
    lazy:     { ts: .42, rest: .04, damp: .992 },
    excited:  { ts: 1,   rest: .72, damp: .999, every: .8 },
    obsess:   { ts: 1,   rest: .25, damp: .985 },
    friendly: { ts: 1,   rest: .2,  damp: .995 },
    hot:      { ts: 1.1, rest: .4,  damp: .999, every: 2.3 },
    show:     { ts: 1,   rest: .45, damp: .997, every: .55 },
  };

  /* ---------- spawning ---------- */
  function addSolid(x, y) {
    const small = Math.random() < .16, r = small ? rnd(15, 21) : rnd(30, 50);
    bodies.push({ t: 'solid', x, y, vx: rnd(-60, 60), vy: 0, r, m: r * r, rot: rnd(0, 6.28), vr: rnd(-3, 3),
                  col: small ? '#334dff' : pick(SOLID_COLS), shape: Math.random() < .62 ? 'cube' : 'octa', sx: 1, sy: 1, born: performance.now() });
  }
  function addClay(x, y) {
    const r = rnd(40, 58);
    bodies.push({ t: 'clay', x, y, vx: rnd(-40, 40), vy: 0, r, m: r * r * 1.3, rot: 0, vr: 0, sx: 1, sy: 1,
                  ph: [rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)], born: performance.now() });
  }
  function addDrops(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28), d = Math.sqrt(Math.random()) * spread;
      drops.push({ t: 'drop', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: rnd(-30, 30), vy: rnd(40, 120), r: 12, m: 60 });
    }
  }
  function addGrains(x, y, n, spread) {
    for (let i = 0; i < n; i++) grains.push({ x: x + rnd(-spread, spread), y: y + rnd(-spread, spread), vx: rnd(-45, 45), vy: rnd(0, 80), c: Math.random() * 3 | 0 });
  }
  function squiggle(x, y) {                                    // a click without dragging draws a little coil
    const pts = [], turns = rnd(1.4, 2.2), r0 = rnd(30, 45);
    for (let a = 0; a < turns * 6.28; a += .25) pts.push({ x: x + Math.cos(a) * r0 * (1 + a * .03), y: y + Math.sin(a) * r0 * .55 + a * 3 });
    return pts;
  }
  function addStroke(pts) { if (pts.length > 1) strokes.push({ pts, landed: false, vy: 0 }); }
  function limit() {
    while (bodies.length > 70) bodies.shift();
    if (drops.length > 650) drops.splice(0, drops.length - 650);
    if (grains.length > 4500) grains.splice(0, grains.length - 4500);
    while (strokes.length > 24) { unland(strokes[0]); strokes.shift(); }
  }
  let lastSpawn = 0;
  function spawnTick(now, first) {
    if (!ptr.down || !ptr.in) return;
    const { x, y } = ptr;
    if (mat === 'sand') addGrains(x, y, first ? 90 : 10, first ? 14 : 8);
    else if (mat === 'liquid') addDrops(x, y, first ? 26 : 3, first ? 34 : 10);
    else if (mat === 'solid') { if (first || now - lastSpawn > 230) { addSolid(x, y); lastSpawn = now; } }
    else if (mat === 'clay') { if (first || now - lastSpawn > 340) { addClay(x, y); lastSpawn = now; } }
    limit();
  }

  /* ---------- drawing strokes become solid tubes ---------- */
  function addStatics(s) { for (const p of s.pts) statics.push({ x: p.x, y: p.y, s }); sDirty = true; }
  function unland(s) { if (s.landed) { statics = statics.filter(q => q.s !== s); sDirty = true; } s.landed = false; }
  function staticGrid() {
    if (!sDirty) return; sDirty = false; sgrid = new Map();
    for (const q of statics) { const k = (q.x >> 5) * 4096 + (q.y >> 5); (sgrid.get(k) || sgrid.set(k, []).get(k)).push(q); }
  }
  function nearStatics(x, y, rad, f) {
    const x0 = (x - rad) >> 5, x1 = (x + rad) >> 5, y0 = (y - rad) >> 5, y1 = (y + rad) >> 5;
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const a = sgrid.get(i * 4096 + j); if (a) for (const q of a) f(q); }
  }

  /* ---------- physics ---------- */
  function hop(o, vy, vx) { o.vy = -vy; o.vx = vx; o.ground = false; }
  function personalityEvent() {
    const p = pers;
    if (p === 'excited') {                       // everything bounces on the spot
      for (const b of bodies) if (b.ground) hop(b, rnd(420, 760), rnd(-160, 160));
      for (const d of drops) if (d.ground && Math.random() < .3) hop(d, rnd(250, 520), rnd(-120, 120));
      for (let i = 0; i < 30; i++) { const g = lift(Math.random() * NC | 0); if (g) grains.push({ ...g, vx: rnd(-80, 80), vy: -rnd(200, 420), c: Math.random() * 3 | 0 }); }
      for (const s of strokes) if (s.landed && Math.random() < .5) { unland(s); s.vy = -rnd(300, 520); }
    } else if (p === 'hot') {                    // a tantrum: everything gets flung, the stage shakes
      for (const b of bodies) { hop(b, rnd(700, 1300), rnd(-520, 520)); b.vr = rnd(-14, 14); }
      for (const d of drops) hop(d, rnd(400, 950), rnd(-400, 400));
      for (let i = 0; i < 160; i++) { const g = lift(Math.random() * NC | 0); if (g) grains.push({ ...g, vx: rnd(-420, 420), vy: -rnd(400, 900), c: Math.random() * 3 | 0 }); }
      for (const s of strokes) { unland(s); s.vy = -rnd(500, 800); }
      disc.classList.remove('is-shake'); void disc.offsetWidth; disc.classList.add('is-shake');
    } else if (p === 'show' && ptr.in) {        // jumps towards the mouse to be seen
      for (const o of [...bodies, ...drops]) if (o.ground && Math.abs(o.x - ptr.x) < 300 && (o.t !== 'drop' || Math.random() < .35))
        hop(o, rnd(520, 820), Math.max(-420, Math.min(420, (ptr.x - o.x) * 1.6)));
      const c0 = colOf(ptr.x);
      for (let i = 0; i < 26; i++) { const g = lift(c0 + (rnd(-40, 40) | 0)); if (g) grains.push({ ...g, vx: (ptr.x - g.x) * 1.5, vy: -rnd(380, 640), c: Math.random() * 3 | 0 }); }
    }
  }
  function step(dt) {
    const P = PP[pers], e = P.rest, all = bodies.concat(drops);
    const pull = pers === 'obsess' && ptr.in, friendly = pers === 'friendly';
    staticGrid();
    // integrate
    for (const o of all) {
      o.vy += G * dt;
      if (pull) { const dx = ptr.x - o.x, dy = ptr.y - o.y, d = Math.hypot(dx, dy) + 1, a = Math.min(3400, d * 14); o.vx += dx / d * a * dt; o.vy += dy / d * a * dt; }
      if (pers === 'hot' && o.ground && o.t !== 'drop') o.vx += rnd(-25, 25);
      o.vx *= P.damp; o.vy *= P.damp;
      o.x += o.vx * dt; o.y += o.vy * dt;
      o.ground = false;
    }
    // pairs (grid)
    const grid = new Map(), CELL = 64;
    all.forEach((o, i) => { const k = (Math.floor(o.x / CELL) + 50) * 4096 + Math.floor(o.y / CELL) + 50; (grid.get(k) || grid.set(k, []).get(k)).push(i); });
    for (let i = 0; i < all.length; i++) {
      const a = all[i], gx = Math.floor(a.x / CELL) + 50, gy = Math.floor(a.y / CELL) + 50;
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) {
        const cell = grid.get(ix * 4096 + iy); if (!cell) continue;
        for (const j of cell) {
          if (j <= i) continue;
          const b = all[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          const both = a.t === 'drop' && b.t === 'drop', target = both ? 17 : a.r + b.r;
          if (friendly && d2 < 1e4 * (both ? .25 : 1.44) && d2 > 1) {        // friendly: they drift together
            const d = Math.sqrt(d2), f = (both ? 900 : 1400) * dt / d;
            a.vx += dx * f; a.vy += dy * f * .5; b.vx -= dx * f; b.vy -= dy * f * .5;
          }
          if (d2 >= target * target || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = target - d, ia = 1 / a.m, ib = 1 / b.m, s = ia + ib;
          a.x -= nx * ov * ia / s; a.y -= ny * ov * ia / s; b.x += nx * ov * ib / s; b.y += ny * ov * ib / s;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) {
            const jj = -(1 + (both ? 0 : e * .7)) * rv / s;
            a.vx -= jj * ia * nx; a.vy -= jj * ia * ny; b.vx += jj * ib * nx; b.vy += jj * ib * ny;
          }
          if (both) { const mx = (a.vx - b.vx) * .03, my = (a.vy - b.vy) * .03; a.vx -= mx; a.vy -= my; b.vx += mx; b.vy += my; }
          if (ny < -.5) b.ground = b.ground || a.ground; else if (ny > .5) a.ground = a.ground || b.ground;
        }
      }
    }
    // floor / sand, the circle wall, drawn tubes
    for (const o of all) {
      const gy = ground(o.x), rr = o.t === 'drop' ? 9 : o.r;
      if (o.y + rr > gy) {
        const imp = o.vy;
        o.y = gy - rr;
        if (o.vy > 0) { o.vy = -o.vy * (o.t === 'drop' ? 0 : o.t === 'clay' ? e * .5 : e); if (Math.abs(o.vy) < 60) o.vy = 0; }
        o.vx *= o.t === 'drop' ? .985 : .9; o.ground = true;
        const sl = (ground(o.x + 6) - ground(o.x - 6)) / 12; o.vx += sl * G * dt * .7;                 // slide down slopes
        if (o.t === 'clay' && imp > 200) { o.sy = Math.max(.6, o.sy - imp / 3200); o.sx = 1 / Math.sqrt(o.sy); o.wob = 1; }
      }
      const dx = o.x - CX, dy = o.y - CY, d = Math.hypot(dx, dy), lim = R - rr;
      if (d > lim) {
        const nx = dx / d, ny = dy / d; o.x = CX + nx * lim; o.y = CY + ny * lim;
        const vn = o.vx * nx + o.vy * ny; if (vn > 0) { o.vx -= (1 + e * .6) * vn * nx; o.vy -= (1 + e * .6) * vn * ny; }
        if (ny > .3) o.ground = true;
      }
      if (statics.length) nearStatics(o.x, o.y, rr + TR, q => {
        const qx = o.x - q.x, qy = o.y - q.y, qd = Math.hypot(qx, qy), t = rr + TR;
        if (qd < t && qd > 1e-6) {
          const nx = qx / qd, ny = qy / qd; o.x = q.x + nx * t; o.y = q.y + ny * t;
          const vn = o.vx * nx + o.vy * ny; if (vn < 0) { o.vx -= (1 + e * .5) * vn * nx; o.vy -= (1 + e * .5) * vn * ny; }
          if (ny < -.4) o.ground = true;
        }
      });
      if (o.t === 'solid') {
        if (o.ground) {
          o.vr = o.vx / o.r;
          if (Math.abs(o.vx) < 30) { const q = Math.PI / 2, tgt = Math.round(o.rot / q) * q; o.rot += (tgt - o.rot) * .12; o.vr = 0; }
        } else o.vr *= .995;
        o.rot += o.vr * dt;
      }
      if (o.t === 'clay') { o.wob = (o.wob || 0) * .94; if (pers !== 'lazy' && o.sy < 1 && !o.ground) { o.sy += (1 - o.sy) * .02; o.sx = 1 / Math.sqrt(o.sy); } }
    }
    // airborne sand
    const bgrid = new Map();
    bodies.forEach(b => { const k = Math.floor(b.x / CELL) * 4096 + Math.floor(b.y / CELL); (bgrid.get(k) || bgrid.set(k, []).get(k)).push(b); });
    const keep = [];
    for (const g of grains) {
      g.vy += G * dt;
      if (pull) { const dx = ptr.x - g.x, dy = ptr.y - g.y, d = Math.hypot(dx, dy) + 1, a = Math.min(4200, d * 18); g.vx += dx / d * a * dt; g.vy += dy / d * a * dt; g.vx *= .985; g.vy *= .985; }
      g.x += g.vx * dt; g.y += g.vy * dt; g.vx *= .995;
      const gx = Math.floor(g.x / CELL), gy = Math.floor(g.y / CELL);
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) {
        const cell = bgrid.get(ix * 4096 + iy); if (!cell) continue;
        for (const b of cell) {
          const dx = g.x - b.x, dy = g.y - b.y, d = Math.hypot(dx, dy);
          if (d < b.r && d > 1e-6) { const nx = dx / d, ny = dy / d; g.x = b.x + nx * b.r; g.y = b.y + ny * b.r; const vn = g.vx * nx + g.vy * ny; if (vn < 0) { g.vx -= vn * nx * 1.1; g.vy -= vn * ny * 1.1; } g.vx += nx * 30; }
        }
      }
      if (statics.length) nearStatics(g.x, g.y, TR, q => {
        const dx = g.x - q.x, dy = g.y - q.y, d = Math.hypot(dx, dy);
        if (d < TR && d > 1e-6) { const nx = dx / d, ny = dy / d; g.x = q.x + nx * TR; g.y = q.y + ny * TR; const vn = g.vx * nx + g.vy * ny; if (vn < 0) { g.vx -= vn * nx; g.vy -= vn * ny; } g.vx += nx * 40; }
      });
      const dx = g.x - CX, dy = g.y - CY, d = Math.hypot(dx, dy);
      if (d > R - 2) { g.x = CX + dx / d * (R - 2); g.y = CY + dy / d * (R - 2); g.vx *= -.3; if (dy > 0) g.vy = Math.min(g.vy, 40); }
      if (g.y >= ground(g.x) && !pull) deposit(g.x);
      else if (g.y >= ground(g.x)) { if (g.vy > 0) { deposit(g.x); continue; } keep.push(g); }
      else keep.push(g);
    }
    grains = keep;
    // obsess: sand under the mouse lifts off towards it
    if (pull && ptr.y < ground(ptr.x)) {
      const c0 = colOf(ptr.x);
      for (let i = 0; i < 6; i++) { const g = lift(c0 + (rnd(-28, 28) | 0)); if (g) grains.push({ ...g, vx: rnd(-40, 40), vy: -rnd(100, 300), c: Math.random() * 3 | 0 }); }
    }
    // falling tubes
    for (const s of strokes) {
      if (s.landed) continue;
      s.vy += G * dt; if (pull) s.vy *= .9;
      const dy = s.vy * dt; let allowed = Infinity;
      for (const p of s.pts) {
        allowed = Math.min(allowed, ground(p.x) - TR - p.y);
        if (statics.length && s.vy > 0) nearStatics(p.x, p.y + Math.max(0, dy), TR * 2, q => {
          if (q.s === s || q.y < p.y - 2) return; const ox = q.x - p.x; if (Math.abs(ox) >= TR * 2) return;
          allowed = Math.min(allowed, q.y - p.y - Math.sqrt(4 * TR * TR - ox * ox));
        });
      }
      if (s.vy > 0 && dy >= allowed) {
        const m = Math.max(0, allowed); for (const p of s.pts) p.y += m;
        if (pers === 'excited' && s.vy > 500) { s.vy = -s.vy * .45; continue; }
        s.vy = 0; s.landed = true; addStatics(s);
      } else for (const p of s.pts) p.y += dy;
    }
  }

  /* ---------- drawing ---------- */
  const shade = (hex, t) => {                     // t > 0 towards white, t < 0 towards black
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  };
  let sandPat = null;
  function makeSandPattern() {
    const c = document.createElement('canvas'); c.width = c.height = 120; const g = c.getContext('2d');
    g.fillStyle = '#d3e246'; g.fillRect(0, 0, 120, 120);
    const cols = ['#e9f47e', '#c2d332', '#f4fab4', '#b5c72a', '#dfee5e'];
    for (let i = 0; i < 1400; i++) { g.fillStyle = pick(cols); const s = rnd(1, 2.6); g.fillRect(rnd(0, 120), rnd(0, 120), s, s); }
    sandPat = ctx.createPattern(c, 'repeat');
  }
  function pulse(o) { return pers === 'show' && ptr.in ? 1 + .14 * Math.max(0, 1 - Math.hypot(o.x - ptr.x, o.y - ptr.y) / 260) : 1; }
  function drawSolid(b) {
    const s = b.r * 1.42 * pulse(b);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
    if (b.shape === 'cube') {
      const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      g.addColorStop(0, shade(b.col, .32)); g.addColorStop(.5, b.col); g.addColorStop(1, shade(b.col, -.2));
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * .2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.roundRect(-s * .38, -s * .38, s * .52, s * .3, s * .12); ctx.fill();
    } else {
      const h = s * .66, w = s * .55;
      ctx.fillStyle = b.col; ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(w, 0); ctx.lineTo(0, h); ctx.lineTo(-w, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(b.col, .25); ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(-w, 0); ctx.lineTo(0, h * .15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(b.col, -.18); ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w, 0); ctx.lineTo(0, h * .15); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function drawClay(b) {
    const r = b.r * pulse(b), wob = (b.wob || 0) * Math.sin(performance.now() / 45) * .06;
    ctx.save(); ctx.translate(b.x, b.y + b.r * (1 - b.sy)); ctx.scale(b.sx * (1 + wob), b.sy * (1 - wob));
    const g = ctx.createRadialGradient(-r * .35, -r * .4, r * .08, 0, 0, r * 1.1);
    g.addColorStop(0, '#ffc3f0'); g.addColorStop(.45, '#f874d6'); g.addColorStop(1, '#d64fb4');
    ctx.fillStyle = g; ctx.beginPath();
    for (let a = 0; a <= 6.3; a += .2) {
      const rr = r * (1 + .06 * Math.sin(2 * a + b.ph[0]) + .05 * Math.sin(3 * a + b.ph[1]) + .03 * Math.sin(5 * a + b.ph[2]));
      a ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(rr, 0);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawTube(pts, alpha = 1) {
    if (pts.length < 2) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = TR * 2;
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i]; len += Math.hypot(b.x - a.x, b.y - a.y);
      ctx.strokeStyle = TUBE_COLS[Math.floor(len / 85) % TUBE_COLS.length];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.lineWidth = TR * .55; ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x - 3, p.y - 4) : ctx.moveTo(p.x - 3, p.y - 4)); ctx.stroke();
    ctx.restore();
  }
  function render() {
    const k = scale * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(k, 0, 0, k, 0, 0);
    // sand pile
    let any = false; for (let i = 0; i < NC; i++) if (H[i] > .2) { any = true; break; }
    if (any) {
      if (!sandPat) makeSandPattern();
      ctx.beginPath(); let started = false;
      for (let i = 0; i < NC; i++) { if (!OK[i]) continue; const x = xc(i), y = topOf(i); started ? ctx.lineTo(x, y) : (ctx.moveTo(x, floorY(x)), ctx.lineTo(x, y), started = true); }
      for (let i = NC - 1; i >= 0; i--) if (OK[i]) ctx.lineTo(xc(i), floorY(xc(i)) + 2);
      ctx.closePath();
      ctx.fillStyle = sandPat; ctx.fill();
      ctx.strokeStyle = 'rgba(244,250,180,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    for (const s of strokes) drawTube(s.pts);
    if (drawing) drawTube(drawing, .85);
    for (const b of bodies) b.t === 'solid' ? drawSolid(b) : drawClay(b);
    // airborne grains
    const gc = ['#d3e246', '#e9f47e', '#b9cb2c'];
    for (let c = 0; c < 3; c++) { ctx.fillStyle = gc[c]; for (const g of grains) if (g.c === c) ctx.fillRect(g.x - 1.6, g.y - 1.6, 3.2, 3.2); }
    // liquid on its own canvas, merged by the goo filter
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, lq.width, lq.height); lctx.setTransform(k, 0, 0, k, 0, 0);
    lctx.fillStyle = '#3fd6f2';
    lctx.beginPath(); for (const d of drops) { const r = 16 * pulse(d); lctx.moveTo(d.x + r, d.y); lctx.arc(d.x, d.y, r, 0, 6.29); } lctx.fill();
  }

  /* ---------- size, loop, input ---------- */
  let scale = 1, dpr = 1;
  function resize() {
    const D = disc.offsetWidth; if (!D) return;
    dpr = Math.min(2, devicePixelRatio || 1); scale = D / W;
    for (const c of [cv, lq]) { c.width = Math.round(D * dpr); c.height = Math.round(D * dpr); }
    gooBlur.setAttribute('stdDeviation', Math.max(3, 9 * scale).toFixed(1));
    sandPat = null;
  }
  addEventListener('resize', resize);
  let last = 0;
  function loop(now) {
    if (!running) return;
    const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60); last = now;
    const P = PP[pers];
    spawnTick(now, false);
    if (P.every) { evT += dt; if (evT > P.every) { evT = 0; personalityEvent(); } }
    const sub = 3, h = dt * P.ts / sub;
    for (let i = 0; i < sub; i++) step(h);
    render();
    requestAnimationFrame(loop);
  }
  const toWorld = e => { const r = disc.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * W }; };
  const inside = p => Math.hypot(p.x - CX, p.y - CY) < R - 6;
  addEventListener('pointermove', e => {
    if (!running) return;
    const p = toWorld(e); ptr.x = p.x; ptr.y = p.y; ptr.in = inside(p);
    if (drawing && ptr.down) { const l = drawing[drawing.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 9 && ptr.in) drawing.push({ x: p.x, y: p.y }); }
  });
  disc.addEventListener('pointerdown', e => {
    const p = toWorld(e); if (!inside(p)) return;
    e.preventDefault(); disc.setPointerCapture(e.pointerId);
    ptr.x = p.x; ptr.y = p.y; ptr.in = true; ptr.down = true;
    hint.classList.add('is-used');
    if (mat === 'drawing') drawing = [{ x: p.x, y: p.y }];
    else spawnTick(performance.now(), true);
  });
  const up = () => {
    if (!ptr.down) return; ptr.down = false;
    if (drawing) { addStroke(drawing.length > 3 ? drawing : squiggle(drawing[0].x, drawing[0].y)); drawing = null; limit(); }
  };
  disc.addEventListener('pointerup', up); disc.addEventListener('pointercancel', up);
  disc.addEventListener('keydown', e => {                       // keyboard: Enter / Space drops some at a random spot
    if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault();
    const x = rnd(300, 700), y = rnd(180, 320); hint.classList.add('is-used');
    if (mat === 'sand') addGrains(x, y, 120, 20); else if (mat === 'liquid') addDrops(x, y, 30, 34);
    else if (mat === 'solid') addSolid(x, y); else if (mat === 'clay') addClay(x, y); else addStroke(squiggle(x, y));
    limit();
  });

  const HINT = { sand: '꾹 누르고 있으면 모래가 쏟아져요', liquid: '꾹 누르고 있으면 액체가 흘러나와요', solid: '클릭할 때마다 조각이 떨어져요',
                 clay: '클릭하면 점토가 철퍼덕 떨어져요', drawing: '드래그해서 선을 그리면 그대로 떨어져요' };
  window.Sandbox = {
    setMat(k) { mat = k; hint.textContent = HINT[k]; hint.classList.remove('is-used'); },
    setPers(p) { pers = p; evT = 0; if (p === 'lazy') for (const b of bodies) if (b.t === 'clay') b.sx = 1 / Math.sqrt(b.sy); },
    clear() { bodies = []; drops = []; grains = []; strokes = []; statics = []; sDirty = true; H.fill(0); hint.classList.remove('is-used'); },
    start() { if (running) return; running = true; resize(); last = performance.now(); requestAnimationFrame(loop); },
    stop() { running = false; ptr.down = false; drawing = null; },
  };
})();
