// CHARACTER — scroll down from the material stage: a title, then a big wheel of the five personalities.
// The wheel turns with the scroll; the face that arrives on the left is described, its 3D shapes float around it,
// a speech bubble shows solid + liquid behaving that way, and the big ring takes its personal colour.
// Faces: the box character with five expressions, modelled in Blender (assets/3d/char_<k>.glb).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const T = [
  { k: 'lazy', name: 'LAZY', ko: '게으름', prop: '중력', col: '#e0ef75', box: '#e0ef75', lines: ['바닥에 축 늘어져 안 움직여요.'] },
  { k: 'hyper', name: 'HYPER', ko: '신남', prop: '탄성', col: '#68ffff', box: '#68ffff', lines: ['놀이는 너무 신나!', '닿기만 해도 통통 튀어 올라요.'] },
  { k: 'clingy', name: 'CLINGY', ko: '집착', prop: '끈적임', col: '#fa82dc', box: '#fa82dc', lines: ['한번 닿으면 안 떨어져요.', '모래도 덩어리로 뭉쳐요.'] },
  { k: 'hot', name: 'HOT-TEMPERED', ko: '다혈질', prop: '온도', col: '#4961fc', box: '#4961fc', lines: ['화를 주체할 수 없어요.', '녹고 끓어요. 해제하면 굳어버려요.'] },
  { k: 'attention', name: 'ATTENTION', ko: '관심쟁이', prop: '발광', col: '#ff7b5f', box: '#ff7b5f', lines: ['스스로 빛나서 주변을 자기 색으로 물들여요.'] },
];
const N = T.length, STEP = 64, ACTIVE = 207;            // degrees; 0 = right, clockwise on screen
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const detail = $('#detail'), run = $('#chRun'), canvas = $('#ch3d'), ringEl = $('#chRing'), say = $('#chSay');
const textEl = $('#chText'), head = $('.ch-head'), sticky = $('.ch-sticky');
// box and body colour per personality (a lime box gets a cyan body, like the cursor)
const BODY = { lazy: '#68ffff' }, BODY0 = '#e0ef75';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- DOM: discs + small labels ---------- */
const discs = T.map((t, i) => {
  const d = document.createElement('button');
  d.className = 'ch-disc'; d.style.setProperty('--c', t.col); d.setAttribute('aria-label', `${t.name} ${t.ko}`);
  d.addEventListener('click', () => goTo(i));
  $('#chDiscs').append(d);
  const l = document.createElement('span'); l.className = 'ch-label'; l.textContent = t.name; $('#chDiscs').append(l);
  return { d, l };
});

/* title lines up with MATERIAL on the first screen */
function layoutHead() {
  const u = MT.ring._u || .16;
  head.style.setProperty('--u', u + 'px');
  head.style.paddingLeft = Math.max(32, (innerWidth - 7749 * u) / 2 + 803 * u - innerWidth * .06) + 'px';   // a touch left of MATERIAL so the crew has room
}
addEventListener('resize', layoutHead); layoutHead();

/* ---------- scroll → wheel position ---------- */
let f = 0, fs = 0, shown = -1;
function progress() {
  const top = run.offsetTop + run.offsetParent.offsetTop, span = run.offsetHeight - innerHeight;
  const p = clamp((detail.scrollTop - top) / span, 0, 1) * (N - 1);
  const i = Math.floor(p), fr = p - i;
  return Math.min(N - 1, i + sstep(.22, .78, fr));          // each personality rests a moment before the next turns in
}
function goTo(i) {
  const top = run.offsetTop + run.offsetParent.offsetTop, span = run.offsetHeight - innerHeight;
  detail.scrollTo({ top: top + span * i / (N - 1), behavior: reduce ? 'auto' : 'smooth' });
}
function setText(i) {
  const t = T[i];
  textEl.classList.remove('is-in'); void textEl.offsetWidth;
  textEl.style.setProperty('--c', t.col);
  $('#chName').textContent = t.name; $('#chKo').textContent = t.ko; $('#chProp').textContent = t.prop;
  $('#chDesc').innerHTML = t.lines.join('<br>');
  textEl.classList.add('is-in');
  discs.forEach((x, j) => x.d.setAttribute('aria-current', j === i ? 'true' : 'false'));
}

/* ---------- 3D ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false;
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture;
function lit(sc) {
  sc.environment = env; sc.environmentIntensity = .32;
  sc.add(new THREE.HemisphereLight(0xfff6ee, 0xe9dcd2, .75));
  const key = new THREE.DirectionalLight(0xfff1e4, 1.25); key.position.set(-.6, .9, 1); sc.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, .5); rim.position.set(.8, -.2, -.6); sc.add(rim);
}
const scene = new THREE.Scene(); lit(scene);
const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -4000, 4000);

// the personal shapes, all real 3D
function starShape(n, r1, r2) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / n - Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return s;
}
const GEO = {
  lazy: new THREE.SphereGeometry(1, 48, 32),
  hyper: new THREE.CylinderGeometry(.62, .62, 1.3, 48, 1).translate(0, 0, 0),
  clingy: new THREE.TorusGeometry(.78, .3, 28, 64, Math.PI).translate(0, -.35, 0),
  hot: new THREE.ConeGeometry(.95, 1.55, 3).translate(0, -.1, 0),
  attention: new THREE.ExtrudeGeometry(starShape(5, 1, .48), { depth: .38, bevelEnabled: true, bevelThickness: .12, bevelSize: .1, bevelSegments: 4, curveSegments: 4 }).center(),
};
// where each personality's shapes sit around its face (in face diameters) and how big they are
const SPOTS = [];                                            // no floating shapes
const shapeMat = col => new THREE.MeshPhysicalMaterial({ color: col, roughness: .32, clearcoat: .6, clearcoatRoughness: .25, flatShading: false });

const faces = T.map((t, i) => {
  const g = new THREE.Group(); scene.add(g);
  const clip = { value: new THREE.Vector3(0, 0, 0) };
  const shapes = SPOTS.map((sp, j) => {
    const m = new THREE.Mesh(GEO[t.k], shapeMat(t.col)); scene.add(m);
    if (t.k === 'hot') m.material.flatShading = true;
    m.userData = { sp, spin: [.3 + Math.random() * .4, .4 + Math.random() * .4, Math.random() * 6], ph: Math.random() * 6 };
    return m;
  });
  return { t, g, clip, gray: { value: 0 }, shapes, char: null, x: 0, y: 0, D: 0, a: 0 };
});

// clip the character's lower half to the disc, so it sits inside the circle while the box pokes out on top
function clipTo(obj, uni, gray) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    const mode = { value: /몸통|상자_Box/.test(o.name) ? 1 : 0 };      // body and the cup it sits in are cropped by the circle
    const skin = /크림|피부/.test(o.material.name);
    o.material.onBeforeCompile = sh => {
      sh.uniforms.uClip = uni; sh.uniforms.uMode = mode; sh.uniforms.uGray = gray;
      if (skin) {
        // the drawings' skin: warm peach on top fading to cream, a peach rim, softly self-lit
        Object.assign(sh.uniforms, obj.userData.skin);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vON;')
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvON = normalize(objectNormal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vON; uniform vec3 uTop, uBot, uRim;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            diffuseColor.rgb = mix(uBot, uTop, smoothstep(-0.2, 0.95, vON.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, uRim, pow(1.0 - abs(normalize(vNormal).z), 2.2) * 0.6);`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.28;');
      }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uClip; uniform float uMode, uGray;')
        .replace('void main() {', 'void main() {\n  if (uMode > .5 && length(vWP.xy - uClip.xy) > uClip.z) discard;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float lum = dot(gl_FragColor.rgb, vec3(.299, .587, .114));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(lum), vec3(1.0), .18), uGray);`);
    };
    o.material.customProgramCacheKey = () => skin ? 'chskin' : 'chclip';
  });
}
// pose rig: arms, head and box each turn round their own pivot
const HEAD = new THREE.Vector3(0, 1.606, .308);
function rig(inner) {
  const byName = re => inner.children.filter(o => re.test(o.name));
  const group = (nodes, pivot) => {
    const p = new THREE.Group(); p.position.copy(pivot); inner.add(p);
    nodes.forEach(n => { p.attach(n); });
    p.userData.rest = p.position.clone(); return p;
  };
  const centre = nodes => { const b = new THREE.Box3(); nodes.forEach(n => b.expandByObject(n)); return b.getCenter(new THREE.Vector3()); };
  inner.traverse(o => { if (/꼬리|삽날|삽자루|Grip/.test(o.name)) o.visible = false; });   // like the drawings: no tail, no shovel
  inner.updateMatrixWorld(true);
  const Ln = byName(/Paw_L|Claw_L/), Rn = byName(/Paw_R|Claw_R|Grip/);
  const box = byName(/뚜껑/);                                     // the box on its head turns with the head; the cup stays put
  const face = inner.children.filter(o => !/꼬리|몸통|발|삽|상자|Claw|Grip|Paw/.test(o.name));
  return { L: group(Ln, centre(Ln)), R: group(Rn, centre(Rn)), head: group(face, HEAD), box: group(box, HEAD) };
}
// each personality's resting pose: paws nudged, head (with its box) tilted — no part is resized or pulled apart
const POSE = {
  lazy:      { L: [[0, -.18, 0], [0, 0, .2]],     R: [[0, -.22, 0], [0, 0, -.3]],   head: [.1, 0, .18] },
  hyper:     { L: [[-.05, .32, 0], [0, 0, .4]],   R: [[.04, .26, 0], [0, 0, -.35]], head: [-.06, 0, -.08] },
  clingy:    { L: [[.18, -.1, .08], [0, 0, -.2]], R: [[-.2, -.2, .1], [0, 0, .25]], head: [.04, 0, .14] },
  hot:       { L: [[-.06, .16, .04], [0, 0, .25]], R: [[.04, .06, .04], [0, 0, -.25]], head: [.1, 0, 0] },
  attention: { L: [[-.08, .38, 0], [0, 0, .4]],   R: [[.06, -.14, 0], [0, 0, 0]],   head: [-.04, 0, -.12] },
};
function pose(fc) {
  const P = POSE[fc.t.k], rig = fc.pose; if (!rig) return;
  for (const part of ['L', 'R']) {
    const [p, r] = P[part], g = rig[part];
    g.position.set(g.userData.rest.x + p[0], g.userData.rest.y + p[1], g.userData.rest.z + p[2]); g.rotation.set(r[0], r[1], r[2]);
  }
  rig.head.position.copy(rig.head.userData.rest); rig.box.position.copy(rig.box.userData.rest);
  rig.head.rotation.set(...P.head); rig.box.rotation.set(...P.head);
}
// one big move when a personality arrives in the slot, then it just holds its pose (u = seconds since it arrived)
function burst(k, u, D) {
  const o = { bx: 0, by: 0, rz: 0, ry: 0, sc: 1 };
  if (u > 1.6 || reduce) return o;
  const env = Math.exp(-u * 3.2), q = Math.min(1, u / .9);
  if (k === 'lazy') { o.rz = Math.sin(u * 5) * .3 * env; o.sc = 1 + Math.sin(u * 6) * .1 * env; o.by = -Math.sin(Math.min(Math.PI, u * 4)) * D * .05; }
  if (k === 'hyper') { o.by = Math.abs(Math.sin(u * 6)) * D * .24 * env; o.rz = Math.sin(u * 6) * .12 * env; }
  if (k === 'clingy') { o.sc = 1 + Math.sin(u * 8) * .1 * env; o.rz = Math.sin(u * 4) * .25 * env; }
  if (k === 'hot') { o.bx = Math.sin(u * 45) * D * .035 * env; o.rz = Math.sin(u * 37) * .1 * env; }
  if (k === 'attention') { o.ry = Math.PI * 2 * (1 - Math.pow(1 - q, 3)); o.sc = 1 + Math.sin(q * Math.PI) * .14; }
  return o;
}// a soft blush between the eyes (drawn, like the picture)
function blush(inner) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 32, 0, 64, 32, 32); g.addColorStop(0, 'rgba(255,120,140,.75)'); g.addColorStop(1, 'rgba(255,120,140,0)');
  x.setTransform(2, 0, 0, 1, 0, 0); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 32, 0, 7); x.fill();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.42, .2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  const n = new THREE.Vector3(0, -.31, .6).normalize(); m.position.copy(HEAD).addScaledVector(n, .69);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  (fc => fc)(inner); const head = inner.children.find(o => /머리/.test(o.name)) || inner; head.attach ? inner.add(m) : inner.add(m);
  m.name = '볼_Blush';
}
let loaded = false;
async function loadChars() {
  if (loaded) return; loaded = true;
  const L = new GLTFLoader();
  const dress = (fc, g) => {
    const inner = g.scene; inner.position.set(0, -1.606, -.308);           // head centre → origin
    const hot = fc.t.k === 'hot';
    inner.userData.skin = { uTop: { value: new THREE.Color(hot ? '#f4876a' : '#f7c39c') }, uBot: { value: new THREE.Color('#fdf2d8') }, uRim: { value: new THREE.Color(hot ? '#f0907a' : '#f3b48e') } };
    fc.pose = rig(inner);
    if (fc.t.k === 'clingy') blush(inner);
    clipTo(inner, fc.clip, fc.gray);
    const col = new THREE.Color(fc.t.box), dark = col.clone().multiplyScalar(.72), body = new THREE.Color(BODY[fc.t.k] || BODY0);
    inner.traverse(o => {
      if (!o.isMesh) return; const m = o.material;
      if (/주황_상자/.test(m.name)) m.color.copy(col);
      if (/진한주황/.test(m.name)) m.color.copy(dark);
      if (/연두_몸/.test(m.name)) m.color.copy(body);
      if (/콧방울/.test(m.name)) { m.transparent = true; m.opacity = .6; m.depthWrite = false; fc.bubble = o; }
    });
    const w = new THREE.Group(); w.add(inner); fc.g.add(w); fc.char = w;
  };
  const get = k => new Promise(ok => L.load(`assets/3d/char_${k}.glb?v=3`, ok, undefined, () => ok(null)));
  await Promise.all([...faces, ...crew].map(fc => get(fc.t.k).then(g => g && dress(fc, g))));
}

/* ---------- the title's pop-in: the five pop up beside CHARACTER one after another, then the page rolls on ---------- */
const titleEl = $('.ch-title');
const CREW = [[.1, .03], [.185, -.035], [.24, .027], [.315, -.035], [.38, .015]];   // offset from the title's right edge / middle, in screen widths
const crew = T.map(t => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  return { t, g, clip: { value: new THREE.Vector3(0, 0, 1e6) }, gray: { value: 0 }, popped: false };
});
const popHost = document.createElement('div'); popHost.className = 'ch-pop'; head.append(popHost);
const PAL = ['#ff6949', '#304cfc', '#dced62', '#fa71d7', '#54ffff'];
function sparkle(x, y, col) {
  if (reduce) return;
  const hr = head.getBoundingClientRect();
  for (let k = 0; k < 9; k++) {
    const p = document.createElement('i'), sz = 7 + Math.random() * 20, ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 120;
    const c = k % 3 === 0 ? PAL[Math.floor(Math.random() * 5)] : k % 3 === 1 ? col : hex(new THREE.Color(col).lerp(new THREE.Color('#ffffff'), .45));
    p.style.cssText = `left:${x - hr.left + (Math.random() - .5) * 30}px;top:${y - hr.top + (Math.random() - .5) * 30}px;--s:${sz.toFixed(0)}px;--c:${c};` +
      `--tx:${(Math.cos(ang) * dist).toFixed(1)}px;--ty:${(Math.sin(ang) * dist - 30).toFixed(1)}px;animation-delay:${(Math.random() * .12).toFixed(2)}s`;
    p.addEventListener('animationend', () => p.remove());
    popHost.append(p);
  }
}
const backOut = x => { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
let introT0 = -1, rolled = false, cursor = null;
const CUR = { lazy: { k: 'lazy', box: '#c8dc2e', body: '#36cfdc' }, hyper: { k: 'hyper', box: '#54ffff', body: '#c8dc2e' }, clingy: { k: 'clingy', box: '#fa71d7', body: '#c8dc2e' },
  hot: { k: 'hot', box: '#304cfc', body: '#c8dc2e' }, attention: { k: 'attention', box: '#ff6949', body: '#c8dc2e' } };
function crewFrame(t) {
  const r = titleEl.getBoundingClientRect(), H0 = innerHeight;
  if (r.top > H0) { introT0 = -1; rolled = false; crew.forEach(c => { c.popped = false; c.g.visible = false; }); return false; }   // scrolled back up: reset
  if (introT0 < 0 && r.top + r.height / 2 < H0 * .62) introT0 = t;
  if (r.bottom < -H0 * .3 || introT0 < 0) { crew.forEach(c => c.g.visible = false); return r.bottom > -H0 * .3; }
  const xr = r.right, yc = r.top + r.height * .5, Wv = innerWidth, s0 = Wv * .048 / 1.364;
  crew.forEach((c, i) => {
    const u = reduce ? 9 : t - introT0 - .25 - i * .2;
    const x = xr + Wv * CREW[i][0], y = yc + Wv * CREW[i][1];
    c.g.visible = u > 0 && !!c.char;
    if (u <= 0 || !c.char) return;
    if (!c.popped) { c.popped = true; sparkle(x, y, c.t.col); }
    const q = Math.min(1, u / .5), env = Math.exp(-u * 4);
    pose(c);
    c.g.position.set(x, -y + Math.sin(Math.min(1, u / .5) * Math.PI) * Wv * .02 + Math.sin(t * 1.6 + i) * Wv * .002, 0);
    c.g.scale.setScalar(s0 * Math.max(.001, backOut(q)));
    c.g.rotation.set(.1 - my * .06, -.25 + mx * .12, Math.sin(u * 14) * .35 * env);
  });
  // once all five are out, roll on down to the wheel (unless the reader already moved on)
  if (!rolled && !reduce && t - introT0 > .25 + .2 * N + 1.1) {
    rolled = true;
    if (r.top > -H0 * .2 && r.bottom < H0 * 1.1) goTo(0);
  }
  return true;
}

/* ---------- the bubble: solid + liquid acting out the personality ---------- */
const demo = new THREE.Scene(); lit(demo);
const dcam = new THREE.PerspectiveCamera(28, 2, .1, 50); dcam.position.set(0, 1.25, 4.3); dcam.lookAt(0, .72, 0);
const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, transparent: true, opacity: .55 }));
floor.rotation.x = -Math.PI / 2; floor.visible = false; demo.add(floor);
const cube = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 4, .16), new THREE.MeshPhysicalMaterial({ color: '#ff6949', roughness: .35, clearcoat: .5, emissive: '#ff3b10', emissiveIntensity: 0 }));
const liq = new THREE.Mesh(new THREE.SphereGeometry(.55, 48, 32), new THREE.MeshPhysicalMaterial({ color: '#54ffff', roughness: .06, clearcoat: 1, transparent: true, opacity: .9 }));
const strand = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1, 16), liq.material);
const fizz = Array.from({ length: 7 }, () => { const b = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), liq.material); b.userData.o = Math.random(); demo.add(b); return b; });
const smokeM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
const smoke = Array.from({ length: 9 }, (_, j) => { const b = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 10), smokeM.clone()); b.userData.o = j / 9; demo.add(b); return b; });
const glow = new THREE.PointLight('#ff6949', 0, 6, 1.4); glow.position.set(-.7, .9, .8);
demo.add(cube, liq, strand, glow);
function acting(k, t) {
  cube.rotation.set(0, -.45, 0); cube.scale.set(1, 1, 1); cube.position.set(-.75, .5, 0);
  liq.scale.set(1, 1, 1); liq.position.set(.75, .55, 0); strand.visible = false;
  cube.material.emissiveIntensity = 0; glow.intensity = 0; fizz.forEach(b => b.visible = false); smoke.forEach(b => b.visible = false);
  const me = T.find(x => x.k === k) || T[0], liqCol = BODY[k] || BODY0;
  floor.material.color.set('#ffffff'); cube.material.color.set(me.box); cube.material.emissive.set(me.box); liq.material.color.set(liqCol);
  if (k === 'lazy') {                                         // flopped on the floor, barely breathing
    const br = Math.sin(t * 1.2) * .03;
    cube.scale.set(1.28 + br, .52 - br, 1.2); cube.position.y = .26; cube.rotation.z = .05;
    liq.scale.set(1.9 + br, .2, 1.5); liq.position.set(.8, .1, .1);
  } else if (k === 'hyper') {                                 // can't stop bouncing
    const b1 = Math.abs(Math.sin(t * 4.2)), b2 = Math.abs(Math.sin(t * 4.2 + 1.6));
    const sq1 = b1 < .2 ? 1 - (.2 - b1) * 1.6 : 1, sq2 = b2 < .2 ? 1 - (.2 - b2) * 1.8 : 1;
    cube.position.y = .5 + b1 * .9; cube.scale.set(2 - sq1, sq1, 2 - sq1); cube.rotation.z = Math.sin(t * 2.1) * .25;
    liq.position.y = .55 + b2 * 1.05; liq.scale.set(2 - sq2, sq2, 2 - sq2);
  } else if (k === 'clingy') {                                // stuck together, swaying as one
    const s = Math.sin(t * 1.6) * .12;
    cube.position.set(-.38 + s, .5, 0); cube.rotation.z = s * .8;
    liq.position.set(.36 + s * 1.3, .62 + Math.sin(t * 1.6 + .5) * .05, .05); liq.scale.set(1.15, .9, 1);
    strand.visible = true; const ln = .55 + Math.abs(s) * 1.2;
    strand.position.set(s * 1.1, .28, .2); strand.scale.set(1 - Math.abs(s), ln, 1 - Math.abs(s)); strand.rotation.z = Math.PI / 2;
  } else if (k === 'hot') {                                   // glowing, melting, the liquid boils
    // a 4.2s loop: shakes hot → slumps into a puddle with smoke pouring off → sets hard again
    const p = (t / 4.2) % 1, ss = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };
    const melt = ss(.14, .62, p) * (1 - ss(.86, 1, p)), heat = 1 - ss(.7, .9, p);
    const h = 1 - melt * .88, w = 1 + melt * .85;
    cube.scale.set(w, h, w); cube.position.y = h * .5; cube.rotation.y = -.45 + melt * .15;
    cube.position.x += Math.sin(t * 40) * .02 * (1 - melt) * heat;
    cube.material.emissiveIntensity = .25 + .45 * heat;
    smoke.forEach(b => {
      const q = (t * .55 + b.userData.o) % 1, on = ss(.12, .3, p) * (1 - ss(.72, .86, p));
      b.visible = on > .01;
      b.position.set(-.75 + Math.sin(b.userData.o * 17 + q * 3) * (.25 + q * .3), h + q * 1.25, Math.cos(b.userData.o * 11) * .2);
      b.scale.setScalar(.5 + q * 1.6); b.material.opacity = on * .55 * Math.sin(Math.PI * q);
    });
    liq.scale.set(1.3, .55 + Math.sin(t * 9) * .05, 1.2); liq.position.y = .3;
    fizz.forEach((b, j) => { const q = (t * .7 + b.userData.o) % 1; b.visible = true; b.position.set(.75 + Math.sin(j * 2.3) * .35, .45 + q * 1.3, Math.cos(j * 1.7) * .25); b.scale.setScalar(1 - q); });
  } else if (k === 'attention') {                             // lights up and tints everything around
    const pu = .6 + .4 * Math.sin(t * 2.4);
    cube.material.emissiveIntensity = .35 + pu * .5; cube.position.y = .55 + Math.sin(t * 1.5) * .08; cube.rotation.y = t * .6;
    glow.intensity = 6 * pu; floor.material.color.set('#ffe2c4'); liq.material.color.lerpColors(new THREE.Color(liqCol), new THREE.Color(me.box), .45 * pu);
  }
}

/* ---------- frame ---------- */
let W = 0, H = 0;
function size() {
  W = canvas.clientWidth; H = canvas.clientHeight; if (!W) return;
  renderer.setSize(W, H, false);
  cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = -H; cam.updateProjectionMatrix();
}
addEventListener('resize', size);
const cA = new THREE.Color(), cB = new THREE.Color(), cM = new THREE.Color();
const hex = c => '#' + c.getHexString();
let mx = 0, my = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
let last = performance.now(), drawn = false;
(function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!detail.classList.contains('is-on')) { cursor = null; if (introT0 >= 0) { introT0 = -1; rolled = false; crew.forEach(c => { c.popped = false; c.g.visible = false; }); } return; }
  loadChars();
  const r = run.getBoundingClientRect(), crewOn = crewFrame(now / 1000);
  if (!crewOn && (r.bottom < -innerHeight * .3 || r.top > innerHeight * 1.3)) { cursor = null; if (drawn) { renderer.setScissorTest(false); renderer.clear(); drawn = false; } return; }
  drawn = true; const OY = sticky.getBoundingClientRect().top;   // sticky → viewport
  if (!W || canvas.clientWidth !== W || canvas.clientHeight !== H) size();
  const t = now / 1000;
  f = progress(); fs += (f - fs) * Math.min(1, dt * 9);
  const idx = Math.round(fs);
  if (idx !== shown) { shown = idx; setText(idx); }
  // the cursor takes the colours of the one in the slot while the wheel fills the screen (paint a shade deeper: the cursor's light is bright)
  cursor = r.top < innerHeight * .5 && r.bottom > innerHeight * .5 ? CUR[T[idx].k] : null;

  // the wheel
  const R = H * .46, cx = W * .765, cy = H * .55, Dbig = H * .335 / .86, Dsm = H * .15 / .86;   // D: whole glow; the white face is .86 D
  sticky.style.setProperty('--rw', (H * .024).toFixed(1) + 'px'); sticky.style.setProperty('--fs', (H * .052).toFixed(1) + 'px'); sticky.style.setProperty('--hs', H / 900 * .9);
  ringEl.style.cssText = `left:${cx - R}px;top:${cy - R}px;width:${R * 2}px;height:${R * 2}px`;
  const i0 = Math.floor(fs), i1 = Math.min(N - 1, i0 + 1), fr = fs - i0;
  cA.set(T[i0].col); cB.set(T[i1].col); cM.copy(cA).lerp(cB, fr);
  const C = hex(cM), soft = hex(cM.clone().lerp(new THREE.Color('#ffffff'), .55)), pale = hex(cM.clone().lerp(new THREE.Color('#eeeef2'), .82));
  ringEl.style.background = `conic-gradient(from ${ACTIVE + 90}deg, ${C} 0deg, ${soft} 70deg, ${pale} 180deg, ${soft} 290deg, ${C} 360deg)`;
  detail.style.setProperty('--chc', C);

  for (let i = 0; i < N; i++) {
    const fc = faces[i];
    let d = i - fs; d = ((d + N / 2) % N + N) % N - N / 2;      // wrap round the circle
    const a = Math.max(0, 1 - Math.abs(d)), th = (ACTIVE - d * STEP) * Math.PI / 180;
    const D = lerp(Dsm, Dbig, sstep(0, 1, a)), fade = 1 - sstep(2, 2.45, Math.abs(d));
    fc.x = cx + Math.cos(th) * R; fc.y = cy + Math.sin(th) * R; fc.D = D; fc.a = a;
    const { d: el, l } = discs[i];
    el.style.cssText = `--c:${fc.t.col};left:${fc.x - D * .6}px;top:${fc.y - D * .6}px;width:${D * 1.2}px;height:${D * 1.2}px;opacity:${fade}`;
    fc.g.visible = fade > .02;
    const gr = 1 - sstep(.35, .9, a); fc.gray.value = gr; el.style.filter = `grayscale(${gr})`;
    l.style.cssText = `left:${fc.x - D * .5}px;top:${fc.y - D * .5}px;opacity:${(1 - sstep(.2, .8, a)) * .9 * fade}`;
    // character: head in the disc, the box sticking out above
    const s = D * .86 * .53 / 1.364, k = reduce ? 0 : 1;          // head ≈ half the white face, like the reference
    if (a > .85 && !fc.on) { fc.on = true; fc.t0 = t; } else if (a < .4) fc.on = false;
    const b = fc.on ? burst(fc.t.k, t - fc.t0, D) : burst('', 9, D);
    pose(fc);
    fc.g.position.set(fc.x + b.bx, -(fc.y + OY + D * .02) + b.by, 0);
    if (fc.bubble) fc.bubble.scale.setScalar(.9);
    fc.g.scale.setScalar(s * b.sc); fc.g.rotation.set(.1 - my * .1 * a, -.2 + mx * .2 * a + b.ry, b.rz);    fc.clip.value.set(fc.x, -(fc.y + OY), D * .43);
    // shapes float around their face
    fc.shapes.forEach((m, j) => {
      const [ox, oy, ss] = m.userData.sp, u = m.userData, bob = Math.sin(t * 1.1 + u.ph) * D * .03 * k;
      const big = lerp(.75, 1, a);
      m.position.set(fc.x + ox * D * lerp(.85, 1, a) * 1.25, -(fc.y + OY + oy * D * lerp(.85, 1, a) * 1.25) + bob, 300);
      m.scale.setScalar(D * ss * big * (fc.t.k === 'attention' ? .9 : 1));
      m.rotation.set(t * u.spin[0] * k + u.spin[2], t * u.spin[1] * k + d * 1.2, .3 + d * .5);
    });
  }

  // the text and the bubble sit to the left of whichever face is in the slot
  const act = faces[idx];
  const tx = act.x - act.D * .43 - H * .13;
  // text + bubble sit together in the vertical middle of the screen
  const bw = H * .34, bh = H * .138, gap = H * .065, tH = textEl.offsetHeight, tTop = (H - (tH + gap + bh)) / 2;
  textEl.style.right = (W - tx) + 'px'; textEl.style.top = tTop + 'px';
  const bl = tx + H * .01 - bw, bt = tTop + tH + gap;
  say.style.cssText = `left:${bl}px;top:${bt}px;width:${bw}px;height:${bh}px`;

  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.clear();
  renderer.render(scene, cam);
  // the little scene inside the speech bubble
  acting(T[idx].k, t * (reduce ? 0 : 1));
  const vx = bl + bw * .04, vy = bt + OY + bh * .08, vw = bw * .92, vh = bh * .84;
  dcam.aspect = vw / vh; dcam.updateProjectionMatrix();
  renderer.setScissorTest(true); renderer.setScissor(vx, H - vy - vh, vw, vh); renderer.setViewport(vx, H - vy - vh, vw, vh);
  renderer.clearDepth(); renderer.render(demo, dcam);
  renderer.setScissorTest(false);
})(last);

window.Character = { goTo, T, get cursor() { return cursor; } };

/* ---------- the end of the detail: warm light rises, the HOW TO PLAY button grows, a white circle opens onto the page ---------- */
const endEl = $('#chEnd'), goBtn = $('#chGo'), burstEl = $('#chBurst');
if (endEl && goBtn) {
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) endEl.classList.add('in'); }), { root: detail, threshold: .4 }).observe(endEl);
  (function endFrame() {
    requestAnimationFrame(endFrame);
    if (!detail.classList.contains('is-on')) { burstEl.style.setProperty('--k', 0); return; }
    const max = detail.scrollHeight - detail.clientHeight;
    const k = clamp(1 - (max - detail.scrollTop) / (innerHeight * .85), 0, 1), ke = k * k * (3 - 2 * k);
    burstEl.style.setProperty('--k', ke.toFixed(4));
    goBtn.style.setProperty('--bs', (.85 + .45 * ke).toFixed(4));
  })();
  goBtn.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const r = goBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
    const veil = document.createElement('div'); veil.className = 'to-howto';
    veil.style.cssText = `position:fixed;inset:0;z-index:9995;background:#fff;pointer-events:none;clip-path:circle(0px at ${x}px ${y}px);transition:clip-path .75s cubic-bezier(.6,0,.3,1)`;
    document.body.appendChild(veil);
    requestAnimationFrame(() => requestAnimationFrame(() => { veil.style.clipPath = `circle(${R}px at ${x}px ${y}px)`; }));
    setTimeout(() => { location.href = goBtn.getAttribute('href'); }, reduce ? 100 : 780);
  });
  addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('.to-howto').forEach(v => v.remove()); });
}
