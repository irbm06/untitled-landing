/* HOW TO PLAY play screen: what plays on it follows the tapped step (howto.js sets #htCard's data-step)
   0 / 4 (no step open): just the empty room — the scenes only play once you tap the screen
   ① 재료 고르기: empty room → the cursor taps 모래 in the left bar → sand pours into the room
   ② 성격 붙이기: the screen splits — the same sand, 게으름 slumps flat on the left, 신남 bounces on the right
   ③ 그냥 놀기: blocks stack up, a double click knocks them down, RESET → back to the empty room */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const screen = $('#htCard'), canvas = $('#ht3d'), cursor = $('#hsCursor');

/* ---------- scene: the same soft room as the play screen above ---------- */
const ren = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
ren.setClearColor(0, 0); ren.outputColorSpace = THREE.SRGBColorSpace; ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(ren).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42;
scene.add(new THREE.HemisphereLight(0xfff6ee, 0xe6dcd6, .85));
const key = new THREE.DirectionalLight(0xfff1e4, 1.4); key.position.set(-2, 5, 3); scene.add(key);
const cam = new THREE.PerspectiveCamera(30, 1.6, .1, 100);
const S = 2.4, room = new THREE.Group(); scene.add(room);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshStandardMaterial({ color: '#fbf3ec', roughness: .95 }));
floor.rotation.x = -Math.PI / 2; room.add(floor);
const grid = new THREE.GridHelper(S, 12, 0xd9cde6, 0xe6dcef); grid.position.y = .002; room.add(grid);
const cream = new THREE.MeshStandardMaterial({ color: '#f6e9df', emissive: '#f1e2d6', emissiveIntensity: .45, roughness: .9, side: THREE.DoubleSide });
const wallL = new THREE.Mesh(new THREE.PlaneGeometry(S, S * .9), cream); wallL.position.set(-S / 2, S * .45, 0); wallL.rotation.y = Math.PI / 2; room.add(wallL);
const wallR = new THREE.Mesh(new THREE.PlaneGeometry(S, S * .9), cream); wallR.position.set(0, S * .45, -S / 2); room.add(wallR);

/* ---------- sand: one batch of little grains ---------- */
const N = 900, SAND = ['#dced62', '#cfe04a', '#e6f285', '#c4d63a', '#eef6a8'];
const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .8, flatShading: true }), N);
grains.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grains.frustumCulled = false; scene.add(grains);
const G = [];                          // per grain: resting spot in a cone-shaped pile, size, phase
for (let i = 0; i < N; i++) {
  const r = .7 * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2, top = .78 * (1 - r / .7) ** 1.2;
  G.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: .025 + top * (1 - Math.random() ** 2 * .7), /* most grains near the heap's surface */ a, r, s: .022 + Math.random() * .014, ph: Math.random() * 7, hop: .5 + Math.random() * .8 });
}
G.sort((p, q) => p.y - q.y);           // pour bottom grains first, so the heap grows upward
G.forEach((g, i) => grains.setColorAt(i, new THREE.Color(SAND[i % SAND.length])));
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();
const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
function setGrain(i, x, y, z, s) { M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(i, i * 2, 0)), SC.setScalar(s)); grains.setMatrixAt(i, M4); }

// ① pour: grains fall from a stream above the room onto their spot in the heap
function sandPour(t, t0, dur) {
  for (let i = 0; i < N; i++) {
    const g = G[i], start = t0 + i / N * dur, k = (t - start) / .5;
    if (k <= 0) { setGrain(i, 0, 0, 0, 0); continue; }
    const f = Math.min(1, k), fall = f * f;                                       // speeding up as it falls
    const sx = Math.cos(g.a) * .05, sz = Math.sin(g.a) * .05;
    const y = 2.2 + (g.y - 2.2) * fall + (f >= 1 ? 0 : 0), bounce = f >= 1 ? Math.max(0, Math.sin(Math.min(1, (k - 1) * 3) * Math.PI)) * .03 * (1 - Math.min(1, k - 1)) : 0;
    setGrain(i, sx + (g.x - sx) * ease(f * 1.3), y + bounce, sz + (g.z - sz) * ease(f * 1.3), g.s);
  }
  grains.instanceMatrix.needsUpdate = true;
}
// ② 게으름: the heap slumps into a wide flat puddle and breathes slowly
function sandLazy(t) {
  const k = ease(t / 2.6), br = Math.sin(t * .9) * .03;
  for (let i = 0; i < N; i++) {
    const g = G[i], r = g.r * (1 + .75 * k + br), y = .025 + (g.y - .025) * (1 - .78 * k);
    setGrain(i, Math.cos(g.a) * r, y, Math.sin(g.a) * r, g.s * (1 + .1 * k));
  }
  grains.instanceMatrix.needsUpdate = true;
}
// ② 신남: every grain hops on its own beat, the whole heap jiggles
function sandHyper(t) {
  for (let i = 0; i < N; i++) {
    const g = G[i], h = Math.abs(Math.sin(t * (5 + g.hop * 3) + g.ph)) * (.06 + g.hop * .14) * (.4 + g.y * 1.6);
    setGrain(i, g.x + Math.sin(t * 7 + g.ph) * .015, g.y + h, g.z + Math.cos(t * 6 + g.ph) * .015, g.s);
  }
  grains.instanceMatrix.needsUpdate = true;
}
function sandOff() { for (let i = 0; i < N; i++) setGrain(i, 0, 0, 0, 0); grains.instanceMatrix.needsUpdate = true; }

/* ---------- ③ blocks: stack, knock down, reset ---------- */
const BC = ['#ff6949', '#304cfc', '#dced62', '#fa71d7', '#54ffff', '#ff6949', '#304cfc', '#fa71d7', '#54ffff'];
const B = 0.22, bGeo = new RoundedBoxGeometry(B, B, B, 3, .035);
const blocks = BC.map((c, i) => {
  const m = new THREE.Mesh(bGeo, new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: .5, clearcoatRoughness: .3 }));
  m.userData = { home: new THREE.Vector3((Math.random() - .5) * .05, B / 2 + i * B, (Math.random() - .5) * .05), ry: (Math.random() - .5) * .5, v: new THREE.Vector3(), w: new THREE.Vector3() };
  m.visible = false; scene.add(m); return m;
});
let knocked = false;
function knock() {
  knocked = true;
  blocks.forEach((m, i) => {
    const u = m.userData, a = Math.random() * Math.PI * 2, sp = .8 + Math.random() * 1.6;
    u.v.set(Math.cos(a) * sp, 1 + Math.random() * 2 * (i / blocks.length), Math.sin(a) * sp);
    u.w.set((Math.random() - .5) * 12, (Math.random() - .5) * 8, (Math.random() - .5) * 12);
  });
}
function blocksPhysics(dt) {
  const lim = S / 2 - B / 2;
  for (const m of blocks) {
    const u = m.userData;
    u.v.y -= 9.8 * dt; m.position.addScaledVector(u.v, dt);
    m.rotation.x += u.w.x * dt; m.rotation.y += u.w.y * dt; m.rotation.z += u.w.z * dt;
    if (m.position.y < B / 2) { m.position.y = B / 2; u.v.y *= -.35; u.v.x *= .7; u.v.z *= .7; u.w.multiplyScalar(.6); if (Math.abs(u.v.y) < .3) u.v.y = 0; }
    if (m.position.x < -lim) { m.position.x = -lim; u.v.x *= -.4; } if (m.position.x > lim) { m.position.x = lim; u.v.x *= -.4; }
    if (m.position.z < -lim) { m.position.z = -lim; u.v.z *= -.4; } if (m.position.z > lim) { m.position.z = lim; u.v.z *= -.4; }
  }
}
function blocksStack(t) {               // one block drops onto the tower every .38s
  blocks.forEach((m, i) => {
    const u = m.userData, k = (t - i * .38) / .42;
    m.visible = k > 0; if (k <= 0) return;
    const f = Math.min(1, k);
    m.position.set(u.home.x, u.home.y + (1 - f * f) * 2.4, u.home.z);
    m.rotation.set(0, u.ry, 0); m.scale.setScalar(1);
    if (k > 1 && k < 1.35) m.scale.set(1.08, .9, 1.08);                        // a little squash as it lands
  });
}
function blocksScale(s) { blocks.forEach((m) => { m.scale.setScalar(Math.max(.0001, s)); m.visible = s > .01; }); }

/* ---------- the screen's own UI: cursor, highlights, captions ---------- */
let step = 0, t0 = performance.now(), last = performance.now(), loopN = -1, tapped = 0;
const sandBtn = screen.querySelector('.ht-bar i'), resetBtn = screen.querySelector('.ht-reset');
function at(el) {                       // centre of an element, in % of the screen
  const r = el.getBoundingClientRect(), s = screen.getBoundingClientRect();
  return [(r.left + r.width / 2 - s.left) / s.width * 100, (r.top + r.height / 2 - s.top) / s.height * 100];
}
function moveCursor(from, to, k, show = true) {
  const e = ease(k);
  cursor.style.left = from[0] + (to[0] - from[0]) * e + '%'; cursor.style.top = from[1] + (to[1] - from[1]) * e + '%';
  cursor.classList.toggle('on', show);
}
function click() { cursor.classList.remove('click'); void cursor.offsetWidth; cursor.classList.add('click'); }
function setSub() {}
const fired = new Set();                // one-off events inside a loop (clicks)
const once = (k, fn) => { if (!fired.has(k)) { fired.add(k); fn(); } };
function enter(n) {                     // n: the scene, 1 / 2 / 3
  step = n; t0 = performance.now(); knocked = false; fired.clear(); loopN = -1;
  screen.dataset.scene = n;
  sandBtn.classList.remove('on'); resetBtn.classList.remove('on'); cursor.classList.remove('on');
  blocks.forEach((m) => { m.visible = false; }); sandOff();
}
// follow the taps: steps 1–3 play their scene; with no step open the room stays empty
function follow() { const s = +screen.dataset.step || 0; tapped = s >= 1 && s <= 3 ? s : 0; enter(tapped); }
new MutationObserver(follow).observe(screen, { attributes: true, attributeFilter: ['data-step'] });
follow();
/* ---------- frame ---------- */
let W = 0, H = 0;
function view(x, w, h, split) {
  const a = w / h; cam.aspect = a; cam.fov = split ? 40 : 28; cam.updateProjectionMatrix();
  const az = Math.PI / 4 + (split ? 0 : Math.sin(performance.now() / 4000) * .05), d = split ? 6.4 : 6.2;
  cam.position.set(Math.sin(az) * d, split ? 3.6 : 3.5, Math.cos(az) * d); cam.lookAt(0, split ? .3 : .55, 0);
  ren.setViewport(x, 0, w, h); ren.setScissor(x, 0, w, h);
}
(function frame(now) {
  requestAnimationFrame(frame);
  const r = screen.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  if (canvas.clientWidth !== W || canvas.clientHeight !== H) { W = canvas.clientWidth; H = canvas.clientHeight; if (!W) return; ren.setSize(W, H, false); }
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  let t = reduce ? 99 : (now - t0) / 1000;
  ren.setScissorTest(true);

  const newLoop = (len) => { const n = Math.floor(t / len); if (n !== loopN) { loopN = n; fired.clear(); knocked = false; resetBtn.classList.remove('on'); return true; } return false; };
  if (step === 0) {                     // the empty room
    cursor.classList.remove('on'); view(0, W, H, false); ren.render(scene, cam);
  } else if (step === 1) {              // loop: 8.5s
    newLoop(8.5);
    const lt = reduce ? 7 : t % 8.5, mid = [58, 58], sb = at(sandBtn);
    if (lt < 1.2) { setSub(0); moveCursor(mid, mid, 0, lt > .4); sandOff(); sandBtn.classList.remove('on'); }
    else if (lt < 2.2) { setSub(1); moveCursor(mid, sb, (lt - 1.2) / .75); if (lt > 1.95) once('c1', () => { click(); sandBtn.classList.add('on'); }); sandOff(); }
    else if (lt < 7.8) { setSub(2); moveCursor(sb, [sb[0] + 4, sb[1] + 3], (lt - 2.2) / .4, lt < 3.2); sandPour(lt, 2.3, 2.4); }
    else { const k = (lt - 7.8) / .7; for (let i = 0; i < N; i++) { const g = G[i]; setGrain(i, g.x, g.y, g.z, g.s * (1 - ease(k))); } grains.instanceMatrix.needsUpdate = true; }
    view(0, W, H, false); ren.render(scene, cam);
  } else if (step === 2) {              // split: the same heap, two personalities, side by side
    setSub(0); cursor.classList.remove('on');
    view(0, W / 2, H, true); sandLazy(reduce ? 9 : t); ren.render(scene, cam);
    view(W / 2, W - W / 2, H, true); sandHyper(reduce ? 0 : t); ren.render(scene, cam);
  } else {                              // loop: 10s
    newLoop(10);
    const lt = reduce ? 9.5 : t % 10, top = [58, 44], rb = at(resetBtn);
    sandOff();
    if (lt < 3.9) {
      setSub(0); blocksStack(lt); moveCursor([70, 70], top, (lt - 2.6) / 1, lt > 2.4);
    } else if (lt < 6.3) {
      setSub(1); moveCursor(top, top, 0);
      once('dbl', () => { click(); setTimeout(click, 160); blocks.forEach((m) => { m.visible = true; m.scale.setScalar(1); }); knock(); });
      blocksPhysics(dt);
    } else if (lt < 7.6) {
      setSub(2); blocksPhysics(dt); moveCursor(top, rb, (lt - 6.3) / .8);
      if (lt > 7.2) once('rst', () => { click(); resetBtn.classList.add('on'); });
      if (lt > 7.25) blocksScale(1 - (lt - 7.25) / .3);
    } else {
      setSub(3); blocksScale(0); moveCursor(rb, [rb[0] - 6, rb[1] + 10], (lt - 7.6) / .5, lt < 8.3);
      if (lt > 8) resetBtn.classList.remove('on');
    }
    view(0, W, H, false); ren.render(scene, cam);
  }
  ren.setScissorTest(false);
})(performance.now());
