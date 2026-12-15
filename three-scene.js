// Live 3D for the MATERIAL page (models exported from the project's Blender files → assets/3d/*.glb):
//  1. the five materials + centre sphere on the ring, each slowly turning on X, Y and Z
//  2. the box character as the mouse cursor — the tip of its shovel is the exact pointer
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MT = window.MT;
const loader = new GLTFLoader();
const load = url => new Promise((ok, no) => loader.load(url, g => ok(g.scene), undefined, no));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  return r;
}
function lights(scene, renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dbe6, .9));
  const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(-.6, .9, 1); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, .6); rim.position.set(.8, -.2, -.6); scene.add(rim);
}
// centre a model on its bounding box and scale it so its bounding sphere has radius 1
function normalise(obj) {
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), s = box.getBoundingSphere(new THREE.Sphere());
  obj.position.sub(c); const g = new THREE.Group(); g.add(obj); g.scale.setScalar(1 / s.radius);
  const w = new THREE.Group(); w.add(g); return w;
}
function tidyMaterials(obj, liquid) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    const m = o.material;
    if (liquid || m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .86); m.roughness = Math.min(m.roughness, .3); m.depthWrite = !liquid || m.opacity > .95; }
  });
}

/* ---------------- sand: thousands of tiny lime grains, built here (the Blender mesh is far too heavy) ---------------- */
function makeSand() {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75, metalness: 0, emissive: 0xc8dc3c, emissiveIntensity: .12 });
  const N = 9000, mesh = new THREE.InstancedMesh(geo, mat, N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const lime = new THREE.Color('#d6e64c'), light = new THREE.Color('#f1f8a8'), deep = new THREE.Color('#b5c82a'), c = new THREE.Color();
  const v = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    let size;
    if (i < 7000) {                               // the ball: a thick shell of grains
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(1 - Math.abs(Math.random() + Math.random() - 1) * .12);
      size = .028 + Math.random() * .02;
    } else {                                     // dust blowing off to the sides
      const side = Math.random() < .7 ? 1 : -1, t = Math.pow(Math.random(), 1.3), len = side > 0 ? 1.4 : .8;
      v.set(side * (.85 + len * t), .1 + .4 * t * (side > 0 ? 1 : .3), 0).add(new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(.12 + .45 * t));
      size = .012 + .02 * (1 - t);
    }
    e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); q.setFromEuler(e); s.setScalar(size);
    m4.compose(v, q, s); mesh.setMatrixAt(i, m4);
    const r = Math.random(); c.copy(lime).lerp(r < .3 ? light : deep, Math.random() * .6); mesh.setColorAt(i, c);
  }
  const g = new THREE.Group(); g.add(mesh); g.scale.setScalar(1 / 2.3);       // radius ~1 incl. the dust
  const w = new THREE.Group(); w.add(g); w.userData.sandBall = 1 / 2.3;
  return w;
}

/* ---------------- 1. the ring ---------------- */
async function initRing() {
  const canvas = document.getElementById('ring3d');
  const renderer = makeRenderer(canvas), scene = new THREE.Scene(); lights(scene, renderer);
  const M = 600;                                               // canvas margin around the design canvas (Figma units)
  const cam = new THREE.OrthographicCamera(-M, 7749 + M, M, -(4400 + M), -5000, 5000);
  // each material floats inside a glass bubble (after angelo.so); BUB = bubble diameter, FIT = model size inside it (Figma units)
  const BUB = 940;
  const FIT = { sand: 1200, liquid: 1100, solid: 1100, clay: 1000, drawing: 1120 };
  const TINT = { sand: '#dced62', liquid: '#54ffff', solid: '#ff6949', clay: '#fa71d7', drawing: '#304cfc' };
  const names = ['liquid', 'solid', 'clay', 'drawing'];
  const loaded = await Promise.all(names.map(n => load(`assets/3d/${n}.glb`)));
  const models = {};
  names.forEach((n, i) => { tidyMaterials(loaded[i], n === 'liquid'); models[n] = normalise(loaded[i]); });
  models.sand = makeSand();
  const root = new THREE.Group(); scene.add(root);
  const spin = {};
  for (const it of MT.items) {
    const m = models[it.k]; m.userData.fit = FIT[it.k]; root.add(m);
    spin[it.k] = [(.10 + Math.random() * .08) * (Math.random() < .5 ? -1 : 1), (.14 + Math.random() * .08), (.07 + Math.random() * .06) * (Math.random() < .5 ? -1 : 1), Math.random() * 6];
    it.model = m; m.userData.hover = 1;
  }
  // glass bubbles: clear in the middle, a tinted rim, one bright highlight (works on a transparent canvas, no refraction pass)
  const bubbleGeo = new THREE.SphereGeometry(1, 64, 48);
  const bubbleMat = tint => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTint: { value: new THREE.Color(tint) }, uOp: { value: 1 } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTint; uniform float uOp; varying vec3 vN;
      void main(){
        vec3 n = normalize(vN); float facing = max(n.z, 0.0);
        float rim = pow(1.0 - facing, 2.4);
        float hi = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 70.0);
        float hi2 = pow(max(dot(n, normalize(vec3(-0.25, 0.35, 0.9))), 0.0), 9.0) * 0.10;
        float low = pow(max(dot(n, normalize(vec3(0.4, -0.7, 0.55))), 0.0), 6.0) * 0.18;
        vec3 edge = mix(vec3(0.62, 0.65, 0.74), uTint, 0.55);
        vec3 col = mix(edge, vec3(1.0), clamp(hi * 1.5 + hi2 * 2.0, 0.0, 1.0));
        col = mix(col, uTint, low);
        float a = 0.03 + rim * 0.52 + hi * 0.95 + hi2 + low * 0.6;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOp);
      }`,
  });
  for (const it of MT.items) {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat(TINT[it.k])); b.renderOrder = 2; root.add(b);
    it.bubble = b; b.userData.jelly = 0; b.userData.wasHover = false;
  }
  // centre: a soft, matte pearl — white in the light, blushing pink/lilac towards the edges
  const centre = new THREE.Group();
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uOp: { value: 1 } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uOp; varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        float d = dot(n, normalize(vec3(-0.45, 0.55, 0.7))) * 0.5 + 0.5;           // wrapped soft light
        float fr = pow(1.0 - max(n.z, 0.0), 1.8);
        vec3 shade = vec3(0.925, 0.86, 0.93);                                       // lilac-pink shadow side
        vec3 col = mix(shade, vec3(1.0, 0.995, 0.99), smoothstep(0.15, 0.95, d));
        col = mix(col, vec3(0.99, 0.87, 0.92), fr * 0.55);                          // pink blush at the rim
        col = mix(col, vec3(1.0, 0.93, 0.88), smoothstep(0.2, 0.9, -n.x * 0.6 - n.y * 0.5) * 0.35);  // warm bounce lower left
        float a = smoothstep(0.0, 0.16, n.z);                                       // soft edge, no hard outline
        gl_FragColor = vec4(col, a * uOp);
      }`,
  }));  centre.add(pearl); root.add(centre);
  const opac = (obj, a) => obj.traverse(o => { if (o.isMesh) { const mm = o.material; if (mm.userData.o0 === undefined) mm.userData.o0 = mm.opacity; mm.transparent = mm.transparent || a < 1; mm.opacity = mm.userData.o0 * a; } });
  // the SOLID button on the detail screen uses the same 3D model as the ring (rendered once into a picture)
  try {
    const c = document.createElement('canvas'), r = makeRenderer(c), sc = new THREE.Scene();
    r.setPixelRatio(1); r.setSize(320, 320, false); lights(sc, r);
    const m = models.solid.clone(); m.rotation.set(.3, .55, .08); sc.add(m);
    r.render(sc, new THREE.OrthographicCamera(-.86, .86, .86, -.86, -10, 10));
    const img = document.querySelector('.mini[data-k=solid] img');
    img.src = c.toDataURL('image/png'); img.style.cssText = 'left:0;top:0;width:100%;height:100%;object-fit:contain';
    r.dispose();
  } catch (err) { console.warn('solid icon', err); }
  document.body.classList.add('has-3d');

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return;
    renderer.setSize(w, h, false);
  }
  addEventListener('resize', size); size();
  let last = performance.now();
  (function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (MT.mode !== 'detail') {
      for (const it of MT.items) {
        const m = it.model, sp = spin[it.k], k = reduce ? 0 : 1;
        const hov = it.el.matches(':hover, :focus-visible') ? 1.1 : 1; m.userData.hover += (hov - m.userData.hover) * .12;
        sp[3] += dt * k;
        // slow turn on all three axes; the spin into the detail screen adds a fast turn round Z
        m.rotation.set(sp[3] * sp[0] + .3, sp[3] * sp[1], sp[3] * sp[2] - it.spin * Math.PI / 180);
        m.position.set(it.px, -it.py, 0);
        m.scale.setScalar(m.userData.fit / 2 * it.s * m.userData.hover);
        const mo = it.op * (it.mop ?? 1); opac(m, mo); m.visible = mo > .01;
        // the bubble: a soft jelly wobble when the mouse arrives
        const b = it.bubble, isH = hov > 1;
        if (isH && !b.userData.wasHover) b.userData.jelly = 1;
        b.userData.wasHover = isH; b.userData.jelly *= .94;
        const j = b.userData.jelly * Math.sin(now / 55) * .06, bs = BUB / 2 * it.s * m.userData.hover;
        b.position.set(it.px, -it.py, 600); b.scale.set(bs * (1 + j), bs * (1 - j), bs);
        const bo = it.op * (it.bop ?? 1); b.material.uniforms.uOp.value = bo; b.visible = bo > .01;
      }
      // zoom: the point P (ring units) is drawn at F (ring units), everything scaled by Z around it
      const z = MT.zoom;
      if (z) { root.scale.setScalar(z.Z); root.position.set(z.Fx - z.Z * z.Px, -(z.Fy - z.Z * z.Py), 0); }
      else { root.scale.setScalar(1); root.position.set(0, 0, 0); }
      const spun = document.body.classList.contains('is-spin');
      centre.userData.s = (centre.userData.s ?? 1) + ((spun ? .4 : 1) - (centre.userData.s ?? 1)) * .08;
      // hover: grows a little with a jelly wobble
      const hovC = document.body.classList.contains('is-centre') && !spun ? 1.08 : 1;
      centre.userData.v = ((centre.userData.v ?? 0) + (hovC - (centre.userData.h ?? 1)) * .12) * .78; centre.userData.h = (centre.userData.h ?? 1) + centre.userData.v;
      centre.position.set(MT.C.x, -MT.C.y, -400); centre.scale.setScalar(380 * centre.userData.s * centre.userData.h * (1 + Math.sin(now / 1400) * .015));
      pearl.rotation.set(now / 9000, now / 7000, 0);
      const co = Math.max(0, (centre.userData.s - .4) / .6); pearl.material.uniforms.uOp.value = co;
      renderer.render(scene, cam);
    }
    requestAnimationFrame(frame);
  })(last);
}

/* ---------------- 2. the 3D cursor ---------------- */
async function initCursor() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const canvas = document.getElementById('cur3d');
  const renderer = makeRenderer(canvas), scene = new THREE.Scene(); lights(scene, renderer);
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
  const HEIGHT = 150;                                          // on-screen character height in px
  const COL = { default: '#ff6949', sand: '#c8dc2e', liquid: '#54ffff', solid: '#ff6949', clay: '#fa71d7', drawing: '#304cfc' };
  // body (the ball in the box) is the same on every face for a given box colour; lime everywhere except on the lime box
  const BODY = { default: '#c8dc2e', sand: '#36cfdc', liquid: '#c8dc2e', solid: '#c8dc2e', clay: '#c8dc2e', drawing: '#c8dc2e' };
  const exprs = ['calm', 'happy', 'wow'];
  const raw = await Promise.all(exprs.map(e => load(`assets/3d/char_${e}.glb`)));
  const chars = {};
  exprs.forEach((e, i) => {
    const obj = raw[i]; const box = [], shade = [], bodyM = [];
    obj.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map(m => { const c = m.clone(); if (/크림|피부/.test(m.name)) c.color.multiply(new THREE.Color('#fde6cf')); if (/갈색_라인/.test(m.name)) { c.color.set('#8c3a22'); if (c.metalness !== undefined) c.metalness = 0; c.envMapIntensity = .2; } if (/주황_상자/.test(m.name)) box.push(c); if (/진한주황/.test(m.name)) shade.push(c); if (/연두_몸/.test(m.name)) bodyM.push(c); return c; });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    // the shovel tip: the shaft vertex farthest from the grip
    obj.updateMatrixWorld(true);
    let shaft = null, grip = null;
    obj.traverse(o => { if (o.isMesh && /Shaft/.test(o.name)) shaft = o; if (o.isMesh && /Grip/.test(o.name)) grip = o; });
    const gc = grip ? new THREE.Box3().setFromObject(grip).getCenter(new THREE.Vector3()) : new THREE.Vector3();
    let tip = new THREE.Vector3(), best = -1;
    if (shaft) {
      const p = shaft.geometry.attributes.position, v = new THREE.Vector3();
      for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j).applyMatrix4(shaft.matrixWorld); const d = v.distanceToSquared(gc); if (d > best) { best = d; tip.copy(v); } }
    }
    // normalise: character height → HEIGHT px, origin at the shovel tip
    const bb = new THREE.Box3().setFromObject(obj), h = bb.max.y - bb.min.y;
    obj.position.sub(tip);
    const s = new THREE.Group(); s.add(obj); s.scale.setScalar(HEIGHT / h);
    const pivot = new THREE.Group(); pivot.add(s); pivot.visible = false; scene.add(pivot);
    chars[e] = { pivot, box, shade, bodyM };
  });
  let shownCol = '';
  function colour(k) {
    // on the CHARACTER wheel the cursor wears the personality in the slot
    const ch = MT.mode === 'detail' && window.Character && Character.cursor;
    const key = ch ? 'ch:' + ch.k : k;
    if (key === shownCol) return; shownCol = key;
    const c = new THREE.Color(ch ? ch.box : COL[k]), d = c.clone().multiplyScalar((ch ? ch.k === 'lazy' : k === 'sand') ? .7 : .55);
    const bc = new THREE.Color(ch ? ch.body : BODY[k]);
    for (const e of exprs) { chars[e].box.forEach(m => m.color.copy(c)); chars[e].shade.forEach(m => m.color.copy(d)); chars[e].bodyM.forEach(m => m.color.copy(bc)); }
  }
  function size() { renderer.setSize(innerWidth, innerHeight, false); cam.right = innerWidth; cam.bottom = -innerHeight; cam.updateProjectionMatrix(); }
  addEventListener('resize', size); size();

  let x = -500, y = -500, vx = 0, vy = 0, lastMove = 0, hot = null, overStage = false, overCentre = false, down = false;
  addEventListener('pointermove', e => {
    vx += (e.clientX - x) * .5; vy += (e.clientY - y) * .5; x = e.clientX; y = e.clientY; lastMove = performance.now();
    document.body.classList.add('has-cur');
    const tg = e.target instanceof Element ? e.target : null;
    overCentre = !!(tg && tg.closest('#centre'));
    hot = tg && tg.closest('.mat, .mini, .chip, .mt-back, .dt-clear, button, a');
    if (!hot && window.MT && MT.orbAt && MT.orbAt(e.clientX, e.clientY)) hot = document.getElementById('detail');   // the neighbour bubbles are clickable too
    if (hot && hot.classList.contains('st-disc')) hot = null;
    overStage = !!(tg && tg.closest('.st-disc'));
  });
  document.addEventListener('pointerleave', () => document.body.classList.remove('has-cur'));
  addEventListener('pointerdown', () => { down = true; }); addEventListener('pointerup', () => { down = false; });
  let yaw = 0, pitch = 0, roll = 0, sc = 1, shownEx = '';
  (function frame(now) {
    const t = now / 1000, mode = MT.mode, inDetail = mode === 'detail', p = MT.pers;
    vx *= .82; vy *= .82;
    // ring screen: always the default orange; detail screen: the chosen material (or the mini under the mouse)
    const col = inDetail ? (hot && hot.classList.contains('mini') ? hot.dataset.k : MT.cur) : 'default';
    colour(col);
    const ex = overCentre && mode === 'idle' ? 'happy' : hot ? 'wow' : inDetail && overStage ? MT.EXPR[p] : now - lastMove > 2200 ? 'calm' : 'happy';
    if (ex !== shownEx) { for (const e of exprs) chars[e].pivot.visible = e === ex; shownEx = ex; }
    // turns towards where it is going, leans with speed; the personality adds its own motion on the stage
    let tyaw = -.55 + Math.max(-.9, Math.min(.9, vx * .02)), tpitch = .32 + Math.max(-.4, Math.min(.4, vy * .015)), troll = -Math.max(-.5, Math.min(.5, vx * .012));
    let ts = (hot ? 1.15 : 1) * (down ? .9 : 1);
    if (inDetail && overStage && !reduce) {
      if (p === 'lazy') { troll += Math.sin(t * 1.3) * .18; tpitch += .15; }
      else if (p === 'excited') { tpitch += Math.sin(t * 14) * .15; ts *= 1 + Math.abs(Math.sin(t * 7)) * .08; }
      else if (p === 'obsess') { tpitch += .35; tyaw += Math.sin(t * 2) * .1; }
      else if (p === 'friendly') { troll += Math.sin(t * 3.2) * .14; tyaw += Math.sin(t * 1.6) * .25; }
      else if (p === 'hot') { troll += (Math.random() - .5) * .16; tpitch += (Math.random() - .5) * .1; }
      else if (p === 'show') { tyaw += (t * 3) % (Math.PI * 2); ts *= 1.08; }
    } else if (!reduce) { tyaw += Math.sin(t * 1.1) * .12; troll += Math.sin(t * 1.7) * .05; }
    const k = p === 'show' && inDetail && overStage ? 1 : .18;
    yaw += (tyaw - yaw) * k; pitch += (tpitch - pitch) * .18; roll += (troll - roll) * .18; sc += (ts - sc) * .25;
    const piv = chars[ex].pivot;
    // the mouse point sits just above-right of the character's head (not on the shovel): shift the character down-left
    piv.position.set(x - 19 * sc, -(y + 38 * sc), 0); piv.rotation.set(pitch, yaw, roll, 'YXZ'); piv.scale.setScalar(sc);   // rotates around the shovel tip
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  })(performance.now());
}

initRing().catch(err => console.warn('3D ring could not load — keeping the flat pictures', err));
initCursor().catch(err => console.warn('3D cursor could not load', err));
