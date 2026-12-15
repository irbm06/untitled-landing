/* PLAY TO JOIN (HOW TO PLAY page, last section)
   1. the shapes swoosh up into the card, hang a moment, then swoosh on up and out
   2. "당신만의 놀이를 시작해보세요." — draw with the mouse in 3D; every stroke gets a random material + colour
   3. let go for 3 seconds: the drawing swooshes up into the menu's lamp and takes its place, then the sign-up shows */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const card = document.getElementById('pjCard'), box = document.getElementById('pjShapes');
const cv = document.getElementById('pjDraw'), tool = document.getElementById('pjTool');
const W0 = 5067, H0 = 3374;
const SH = [ // [image, x, y, size] in the Figma card's units
  ['sphere_orange', 236, -261, 1327], ['star_cyan', 3661, -404, 1190], ['dome_blue', -260, 1489, 960], ['sphere_blue', 4737, 1374, 411],
  ['star_pink', -353, 1743, 2287], ['roundcube_cyan', 3363, 2449, 1373], ['sphere_orange', 4583, 2660, 952],
];
const PAL = ['#ff6949', '#304cfc', '#dced62', '#fa71d7', '#54ffff'];
const PAL_KO = { '#ff6949': '주황', '#304cfc': '코발트', '#dced62': '라임', '#fa71d7': '핑크', '#54ffff': '시안' };
const MATS = [['SAND', '모래'], ['LIQUID', '액체'], ['SOLID', '고체'], ['CLAY', '점토'], ['DRAWING', '드로잉']];

function sparkle(host, x, y, n = 14) {
  const pop = document.createElement('div'); pop.className = 'pj-pop';
  const w = card.clientWidth;
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i'), a = Math.random() * Math.PI * 2, d = w * (.04 + Math.random() * .08);
    el.style.cssText = `left:${x}px;top:${y}px;--s:${w * (.006 + Math.random() * .014)}px;--c:${PAL[i % 5]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;animation-delay:${Math.random() * .08}s`;
    pop.appendChild(el);
  }
  host.appendChild(pop); setTimeout(() => pop.remove(), 1400);
}

/* ---------- 1. swoosh ---------- */
let started = false;
function intro() {
  if (started) return; started = true;
  const H = card.clientHeight;
  const imgs = SH.map(([src, x, y, s]) => {
    const img = new Image(); img.src = `assets/shapes/${src}.png`; img.alt = '';
    img.style.cssText = `left:${x / W0 * 100}%;top:${y / H0 * 100}%;width:${s / W0 * 100}%;opacity:0`;
    box.appendChild(img); return img;
  });
  if (reduce) { imgs.forEach((m) => m.remove()); return ready(); }
  imgs.forEach((m, i) => m.animate([
    { transform: `translateY(${H * 1.25}px) rotate(${i % 2 ? 30 : -30}deg)`, opacity: 1 },
    { transform: 'none', opacity: 1 },
  ], { duration: 950, delay: i * 85, easing: 'cubic-bezier(.2, 1.25, .4, 1)', fill: 'both' }));
  setTimeout(() => {
    imgs.forEach((m, i) => m.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translateY(${-H * 1.5}px) rotate(${i % 2 ? -25 : 25}deg)`, opacity: 1 },
    ], { duration: 800, delay: i * 70, easing: 'cubic-bezier(.55, 0, .8, .25)', fill: 'forwards' }));
    setTimeout(() => { imgs.forEach((m) => m.remove()); ready(); }, 800 + SH.length * 70);
  }, 950 + SH.length * 85 + 650);
}
new IntersectionObserver(([e], o) => { if (e.intersectionRatio > .55) { o.disconnect(); setTimeout(intro, 250); } }, { threshold: [0, .55, .8] }).observe(card);

/* ---------- 2. drawing in 3D ---------- */
const ren = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
ren.setClearColor(0, 0); ren.outputColorSpace = THREE.SRGBColorSpace;
ren.toneMapping = THREE.NoToneMapping;   // keep the palette as saturated as it is in the design
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(ren).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .3;
scene.add(new THREE.HemisphereLight('#ffffff', '#8a80a8', .95));
const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(-.5, .8, 1); scene.add(sun);
const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000); cam.position.z = 1000;
const ink = new THREE.Group(); scene.add(ink);
let W = 1, H = 1, dirty = true;
function size() {
  W = card.clientWidth; H = card.clientHeight;
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); ren.setSize(W, H, false);
  cam.right = W; cam.bottom = -H; cam.updateProjectionMatrix(); dirty = true;
}
addEventListener('resize', size); size();
(function loop() { if (dirty) { ren.render(scene, cam); dirty = false; } requestAnimationFrame(loop); })();
const U = () => W / 1000;              // brush sizes scale with the card
const P = (x, y, z = 0) => new THREE.Vector3(x, -y, z);

// shared pieces: every grain / ball / block is one instance of a big batch
const sphereHi = new THREE.SphereGeometry(1, 24, 16), sphereLo = new THREE.IcosahedronGeometry(1, 1);
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
const batches = [];
function batch(geo, mat, cap) {
  const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); ink.add(m); batches.push(m); return m;
}
let sand, clay, solid;
function freshBatches() {
  batches.splice(0).forEach((m) => { ink.remove(m); m.dispose(); m.material.dispose(); });
  sand = batch(sphereLo, new THREE.MeshStandardMaterial({ roughness: .85, flatShading: true }), 40000);
  clay = batch(sphereHi, new THREE.MeshStandardMaterial({ roughness: .55 }), 6000);
  solid = batch(cubeGeo, new THREE.MeshStandardMaterial({ roughness: .3, metalness: .02 }), 3000);
}
freshBatches();
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color();
function put(m, pos, sc, rot, col) {
  if (m.count >= m.instanceMatrix.count) return;
  Q.setFromEuler(E.set(rot[0], rot[1], rot[2])); M4.compose(pos, Q, S.set(sc[0], sc[1], sc[2]));
  m.setMatrixAt(m.count, M4); m.setColorAt(m.count, C.set(col)); m.count++;
  m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
}
const tint = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(k > 0 ? '#ffffff' : '#1a1430'), Math.abs(k)).getHexString();

// a tube along the stroke (LIQUID: thick and glossy, DRAWING: thin, cycling through the palette)
let tube = null, pts = [];
function tubeOf(kind, col) {
  const mat = kind === 'LIQUID'
    ? new THREE.MeshPhysicalMaterial({ color: col, roughness: .25, clearcoat: .6, clearcoatRoughness: .15 })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); ink.add(m); return m;
}
function rebuildTube() {
  if (!tube || pts.length < 2) return;
  const u = U(), liquid = brush.k === 'LIQUID', r = (liquid ? 12 : 3.4) * u;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => P(p.x, p.y, r)));
  const seg = Math.min(1600, Math.max(4, pts.length * 3)), rad = liquid ? 14 : 8;
  const g = new THREE.TubeGeometry(curve, seg, r, rad, false);
  if (!liquid) {                     // colour bands along the length
    const n = g.attributes.position.count, cols = new Float32Array(n * 3), len = curve.getLength();
    for (let i = 0; i < n; i++) { const t = Math.floor(i / (rad + 1)) / seg; C.set(PAL[Math.floor(t * len / (40 * u)) % 5]); C.toArray(cols, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  tube.geometry.dispose(); tube.geometry = g;
  // round end caps
  tube.clear();
  for (const e of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.Mesh(sphereHi, tube.material); cap.scale.setScalar(r); cap.position.copy(P(e.x, e.y, r)); tube.add(cap);
  }
}

let drawing = false, inked = false, last = null, travel = 0, idle = 0, bb = null, brush = null;
function ready() { size(); card.classList.add('can-draw'); pickBrush(); }
function pickBrush() {
  const m = MATS[Math.random() * MATS.length | 0], c = PAL[Math.random() * PAL.length | 0];
  brush = { k: m[0], c };
  tool.style.setProperty('--c', m[0] === 'DRAWING' ? 'conic-gradient(#ff6949, #304cfc, #dced62, #fa71d7, #54ffff, #ff6949)' : c);
  tool.innerHTML = `<i></i>${m[0]} <small>${m[1]}${m[0] === 'DRAWING' ? '' : ' · ' + PAL_KO[c]}</small>`;
}
const grow = (x, y, r) => { if (!bb) bb = { x0: x - r, y0: y - r, x1: x + r, y1: y + r }; else { bb.x0 = Math.min(bb.x0, x - r); bb.y0 = Math.min(bb.y0, y - r); bb.x1 = Math.max(bb.x1, x + r); bb.y1 = Math.max(bb.y1, y + r); } };

function paint(a, b) {
  const u = U(), c = brush.c, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (brush.k === 'SAND') {            // a heap of chunky grains, piling up where you linger
    const n = Math.max(1, d / (3 * u) | 0);
    for (let i = 0; i < n; i++) {
      const t = i / n, x = a.x + dx * t, y = a.y + dy * t;
      for (let j = 0; j < 4; j++) {
        const rr = Math.random() ** .7 * 15 * u, q = Math.random() * 7, s = (2.6 + Math.random() * 2.2) * u;
        put(sand, P(x + Math.cos(q) * rr, y + Math.sin(q) * rr, (15 * u - rr) * .5 + Math.random() * 3 * u), [s, s * .85, s],
          [Math.random() * 3, Math.random() * 3, 0], tint(c, (Math.random() - .5) * .45));
      }
    }
    grow(b.x, b.y, 20 * u);
  } else if (brush.k === 'CLAY') {     // squished clay balls
    const n = Math.max(1, d / (4 * u) | 0);
    for (let i = 0; i < n; i++) { const t = i / n; put(clay, P(a.x + dx * t, a.y + dy * t, 0), [15 * u, 15 * u, 11 * u], [0, 0, 0], c); }
    grow(b.x, b.y, 17 * u);
  } else if (brush.k === 'SOLID') {    // tumbling blocks along the path
    travel += d;
    while (travel > 22 * u) {
      travel -= 22 * u; const t = Math.min(1, Math.max(0, 1 - travel / Math.max(d, 1e-3))), s = (15 + Math.random() * 9) * u;
      put(solid, P(a.x + dx * t, a.y + dy * t, s), [s, s, s], [.5 + Math.random() * .5, .6 + Math.random() * .6, Math.random()], c);
    }
    grow(b.x, b.y, 28 * u);
  } else {                             // LIQUID / DRAWING: one tube per stroke
    if (d > 2 * u || pts.length < 2) pts.push({ x: b.x, y: b.y });
    rebuildTube();
    grow(b.x, b.y, (brush.k === 'LIQUID' ? 14 : 5) * u);
  }
  dirty = true;
}
const at = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener('pointerdown', (e) => {
  if (!card.classList.contains('can-draw')) return;
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  clearTimeout(idle); card.classList.remove('waiting');
  if (inked) pickBrush();              // a new stroke, a new material
  drawing = true; last = at(e); travel = 22 * U() + .01; pts = [last];   /* just enough for one block right under the pen */
  tube = (brush.k === 'LIQUID' || brush.k === 'DRAWING') ? tubeOf(brush.k, brush.c) : null;
  paint(last, { x: last.x + .5, y: last.y + .5 });
  inked = true; card.classList.add('has-ink');
});
cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = at(e); paint(last, p); last = p; });
const up = () => {
  if (!drawing) return; drawing = false; tube = null;
  card.classList.remove('waiting'); void card.offsetWidth; card.classList.add('waiting');
  clearTimeout(idle); idle = setTimeout(finish, 3000);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

function clearInk() {
  ink.children.slice().forEach((m) => { if (!batches.includes(m)) { ink.remove(m); m.geometry.dispose(); m.material.dispose(); } });
  freshBatches(); dirty = true;
}

/* ---------- 3. the drawing swooshes into the menu's lamp ---------- */
let art = null;
const logo = card.querySelector('.pj-logo'), LOGO = logo.getAttribute('src');
const lamp = () => document.querySelector('.site-nav .nav-lamp');
function finish() {
  if (!bb) return;
  card.classList.remove('waiting', 'can-draw', 'has-ink');
  ren.render(scene, cam);
  const dpr = ren.getPixelRatio(), cr = card.getBoundingClientRect();
  const x0 = Math.max(0, bb.x0), y0 = Math.max(0, bb.y0), x1 = Math.min(W, bb.x1), y1 = Math.min(H, bb.y1), bw = x1 - x0, bh = y1 - y0;
  const crop = document.createElement('canvas'); crop.width = Math.round(bw * dpr); crop.height = Math.round(bh * dpr);
  crop.getContext('2d').drawImage(cv, x0 * dpr, y0 * dpr, bw * dpr, bh * dpr, 0, 0, crop.width, crop.height);
  const src = crop.toDataURL();
  clearInk();

  // the flying copy lives on top of everything, in screen coordinates
  const fly = new Image(); fly.src = src; fly.alt = '';
  fly.style.cssText = `position:fixed;left:${cr.left + x0}px;top:${cr.top + y0}px;width:${bw}px;height:${bh}px;z-index:300;pointer-events:none;transform-origin:50% 50%;filter:drop-shadow(0 12px 18px rgba(0,0,0,.25))`;
  document.body.appendChild(fly);
  const L = lamp(), lr = L.getBoundingClientRect();
  const k = Math.min(lr.width * 1.9 / bw, lr.height * 1.9 / bh);
  const sx = cr.left + x0 + bw / 2, sy = cr.top + y0 + bh / 2, ex = lr.left + lr.width / 2, ey = lr.top + lr.height / 2;
  const mid = `translate(${(ex - sx) * .35}px, ${(ey - sy) * .2 - 60}px) scale(${Math.max(k, 1.08)}) rotate(-8deg)`;
  const anim = fly.animate([
    { transform: 'none' },
    { transform: `translate(0, 12px) scale(1.06)`, offset: .12 },
    { transform: mid, offset: .45 },
    { transform: `translate(${ex - sx}px, ${ey - sy}px) scale(${k}) rotate(0deg)` },
  ], { duration: reduce ? 1 : 1150, easing: 'cubic-bezier(.5, 0, .25, 1)', fill: 'forwards' });
  anim.onfinish = () => {
    fly.remove();
    // it takes the lamp's place in the menu (until 다시 그리기)
    art = new Image(); art.src = src; art.alt = '내가 그린 그림'; art.className = 'nav-art';
    art.style.cssText = 'position:absolute;left:50%;top:50%;width:190%;height:190%;translate:-50% -50%;object-fit:contain;pointer-events:none';
    L.querySelector('svg').style.visibility = 'hidden'; L.appendChild(art);
    art.animate([{ scale: 1.35 }, { scale: .9 }, { scale: 1 }], { duration: 500, easing: 'ease-out' });
    sparkle(document.body, ex, ey, 16);
    logo.src = src; logo.alt = '내가 그린 그림'; logo.classList.add('is-art');   // the card's logo is the drawing too
    png.href = src; png.tabIndex = 0;                                              // and it can be saved as a PNG
    setTimeout(() => card.classList.add('is-done'), 250);
  };
}
const png = document.getElementById('pjPng');
document.getElementById('pjAgain').addEventListener('click', () => {
  card.classList.remove('is-done');
  png.removeAttribute('href'); png.tabIndex = -1;
  setTimeout(() => { logo.src = LOGO; logo.alt = 'UNTITLED'; logo.classList.remove('is-art'); }, 400);
  if (art) { const a = art, L = lamp(); a.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = () => { a.remove(); L.querySelector('svg').style.visibility = ''; }; art = null; }
  bb = null; inked = false;
  setTimeout(ready, 350);
});

// 다운로드 받기: just a button for now, nothing downloads
document.getElementById('pjForm').addEventListener('submit', (e) => e.preventDefault());
