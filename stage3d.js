// The circle stage as a real 3D space inside a glass bubble.
//  - room (cyclorama) and solid/clay pieces are modelled in Blender → assets/3d/stage_room.glb, pieces.glb
//  - a perspective grid on the floor, soft shadows, rigid-body physics (cannon-es)
//  - sand: grains that pile up on a height field; liquid: drops that merge (marching cubes);
//    solid/clay/drawing: rigid bodies (clay squashes and sticks, drawn lines become tubes)
//  - the six personalities change how everything moves
//  - the bubble itself wobbles, reaches for the mouse and grows out of the ring (expand / shrink)
// Exposes window.Sandbox {setMat, setPers, clear, start, stop} and window.Stage3D {expand, shrink}.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as CANNON from 'cannon-es';

const MT = window.MT;
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const PAL = ['#ff6949', '#dced62', '#54ffff', '#fa71d7', '#304cfc'];
const ACC = { sand: '#dced62', liquid: '#54ffff', solid: '#ff6949', clay: '#fa71d7', drawing: '#304cfc' };
const HINT = {
  sand: '꾹 누르고 있으면 모래가 쏟아져요', liquid: '꾹 누르고 있으면 액체가 흘러나와요', solid: '누를 때마다 조각이 떨어져요',
  clay: '눌러서 점토를 떨어뜨려 보세요', drawing: '허공에 드래그해서 선을 그려보세요',
};
const PAD = 1.18;                       // the canvas is bigger than the disc so the bubble can wobble and glow past its edge
const BOUND = { x: 2.1, zb: -2.15, zf: 1.45 };

const disc = $('.st-disc'), canvas = $('#stage3d'), stageEl = $('#stage'), hintEl = $('#stHint');

/* ---------- renderer, camera, light ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#fbfbfc');
scene.fog = new THREE.Fog('#f6f6f8', 10, 20);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .5;
scene.add(new THREE.HemisphereLight(0xffffff, 0xe4e5ee, .85));
const key = new THREE.DirectionalLight(0xffffff, 1.7);
key.position.set(-2.6, 8, 5); key.castShadow = true;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 22 });
key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -.0004; key.shadow.normalBias = .02;
scene.add(key, key.target);
const fill = new THREE.DirectionalLight(0xffffff, .35); fill.position.set(3, 2, 4); scene.add(fill);

const cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
const CAM0 = new THREE.Vector3(0, 2.5, 9.2), LOOK = new THREE.Vector3(0, 1.55, 0);
cam.position.copy(CAM0); cam.lookAt(LOOK);

/* ---------- floor grid: drawn in world space, so it has real perspective ---------- */
const grid = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uCol: { value: new THREE.Color('#3b3e4a') } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 uCol; varying vec3 vW;
    void main(){
      vec2 g = vW.xz / 0.42;
      vec2 d = abs(fract(g - 0.5) - 0.5) / fwidth(g);
      float line = 1.0 - min(min(d.x, d.y), 1.0);
      float far = smoothstep(16.0, 6.0, distance(vW, cameraPosition));
      float back = smoothstep(-3.0, -2.2, vW.z);
      gl_FragColor = vec4(uCol, line * 0.38 * far * back);
      #include <colorspace_fragment>
    }`,
}));
grid.rotation.x = -Math.PI / 2; grid.position.set(0, .003, 1.5); grid.renderOrder = 1; scene.add(grid);

/* ---------- physics ---------- */
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.8, 0) });
world.broadphase = new CANNON.SAPBroadphase(world); world.allowSleep = true;
world.defaultContactMaterial.friction = .45; world.defaultContactMaterial.restitution = .28;
const statics = [];
function plane(pos, axis, angle) {
  const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
  b.position.set(...pos); b.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), angle); world.addBody(b); statics.push(b);
}
plane([0, 0, 0], [1, 0, 0], -Math.PI / 2);                 // floor
plane([-BOUND.x, 0, 0], [0, 1, 0], Math.PI / 2);           // left
plane([BOUND.x, 0, 0], [0, 1, 0], -Math.PI / 2);           // right
plane([0, 0, BOUND.zb], [0, 1, 0], 0);                     // back
plane([0, 0, BOUND.zf], [0, 1, 0], Math.PI);               // front

/* ---------- state ---------- */
let cur = MT ? MT.cur : 'liquid', pers = MT ? MT.pers : 'none', running = false, ready = false, used = false;
const bodies = [];                       // { body, g (outer: position + world squash), m (inner: rotation), kind, r, sq, sv, perm, pulse }
let pieces = {}, clayGeos = [];
const ptr = new THREE.Vector3(); let ptrOn = false, holding = false, lastSpawn = 0;
let shake = 0, timeScale = 1;

/* ---------- the glass bubble (composited over the scene) ---------- */
const rt = new THREE.WebGLRenderTarget(16, 16, { samples: 4 });
rt.texture.colorSpace = THREE.SRGBColorSpace;
const bubble = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    tScene: { value: rt.texture }, uTint: { value: new THREE.Color(ACC[cur]) }, uTime: { value: 0 }, uWob: { value: 0 },
    uBulge: { value: 0 }, uBulgeA: { value: 0 }, uPad: { value: PAD }, uPop: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tScene; uniform vec3 uTint; uniform float uTime, uWob, uBulge, uBulgeA, uPad, uPop; varying vec2 vUv;
    float adiff(float a, float b){ float d = a - b; return atan(sin(d), cos(d)); }
    void main(){
      vec2 p = (vUv * 2.0 - 1.0) * uPad;
      float r = length(p), a = atan(p.y, p.x);
      float R = 1.0 + uWob * (0.05 * sin(3.0 * a + uTime * 2.3) + 0.032 * sin(5.0 * a - uTime * 1.7) + 0.02 * sin(8.0 * a + uTime * 3.1))
                + uBulge * 0.07 * exp(-pow(adiff(a, uBulgeA) / 0.55, 2.0));
      float q = r / R, aa = fwidth(q) * 1.5;
      vec2 ps = p / R;
      vec2 suv = clamp(ps * (1.0 - 0.09 * pow(q, 4.0)) * 0.5 + 0.5, 0.0, 1.0);     // a little lens squeeze at the rim
      vec3 col = texture2D(tScene, suv).rgb;
      col = mix(col, uTint, 0.015 + 0.2 * pow(q, 5.0));                           // tinted glass towards the rim
      col = mix(col, mix(uTint, vec3(1.0), 0.55), smoothstep(0.88, 1.0, q) * 0.3);
      col *= 1.0 - 0.10 * smoothstep(0.7, 1.0, q) * clamp(dot(normalize(ps + 1e-5), normalize(vec2(0.6, -0.8))), 0.0, 1.0);
      float h1 = 1.0 - smoothstep(0.0, 0.15, length((ps - vec2(-0.5, 0.56)) * vec2(1.0, 1.7)));
      float arc = smoothstep(0.90, 0.95, q) * (1.0 - smoothstep(0.965, 0.99, q)) * pow(max(dot(normalize(ps + 1e-5), normalize(vec2(-0.62, 0.78))), 0.0), 3.0);
      col = mix(col, vec3(1.0), clamp(h1 * 0.8 + arc * 0.7, 0.0, 1.0));
      float inside = 1.0 - smoothstep(1.0 - aa, 1.0, q);
      float glow = (1.0 - smoothstep(1.0, 1.06, q)) * 0.22;
      gl_FragColor = vec4(mix(uTint, col, inside), max(inside, glow * (1.0 - inside)) * uPop);
      #include <colorspace_fragment>
    }`,
});
const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bubble));
const wob = { a: 0, v: 0 }, bulge = { a: 0, t: 0 };
const kick = k => { wob.v += k; };

function size() {
  const w = canvas.clientWidth; if (!w) return;
  renderer.setSize(w, w, false);
  const px = Math.round(w / PAD * renderer.getPixelRatio()); rt.setSize(px, px);
}
addEventListener('resize', size);

/* ---------- assets ---------- */
const loader = new GLTFLoader();
const load = url => new Promise((ok, no) => loader.load(url, g => ok(g.scene), undefined, no));
Promise.all([load('assets/3d/stage_room.glb'), load('assets/3d/pieces.glb')]).then(([room, pc]) => {
  room.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .96, side: THREE.DoubleSide }); o.receiveShadow = true; } });
  scene.add(room);
  pc.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.computeBoundingSphere(); g.translate(...g.boundingSphere.center.clone().negate().toArray());
    if (o.name.startsWith('c_blob')) clayGeos.push(g); else pieces[o.name] = g;
  });
  ready = true; size();
  // warm up: compile every material the stage will use and draw it once, so the first open doesn't stall
  const warm = [
    new THREE.Mesh(pieces.p_cube, new THREE.MeshStandardMaterial({ flatShading: true })),
    new THREE.Mesh(pieces.p_torus, new THREE.MeshStandardMaterial({})),
    new THREE.Mesh(clayGeos[0], new THREE.MeshPhysicalMaterial({ sheen: .7, clearcoat: .15 })),
    new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true })),
  ];
  warm.forEach(w => { w.castShadow = true; w.position.y = -50; scene.add(w); });
  mc.visible = true; mc.reset(); mc.addBall(.5, .5, .5, .05, 12); mc.update(); sandMesh.count = 1;
  renderer.compile(scene, cam); renderer.compile(quadScene, quadCam);
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
  warm.forEach(w => scene.remove(w)); mc.visible = false; sandMesh.count = 0;}).catch(err => console.warn('3D stage could not load', err));

/* ---------- helpers ---------- */
function toConvex(geo, s) {
  let g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position.clone()); if (geo.index) g.setIndex(geo.index.clone());
  g = mergeVertices(g, 1e-3);
  const p = g.attributes.position, vertices = [], faces = [];
  for (let i = 0; i < p.count; i++) vertices.push(new CANNON.Vec3(p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s));
  for (let i = 0; i < g.index.count; i += 3) faces.push([g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)]);
  return new CANNON.ConvexPolyhedron({ vertices, faces });
}
function addBody(kind, body, mesh, r) {
  const g = new THREE.Group(); g.add(mesh); scene.add(g);
  mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const rec = { body, g, m: mesh, kind, r, sq: 0, sv: 0, perm: 0, pulse: 0 };
  body.rec = rec; body.sleepSpeedLimit = .15; body.sleepTimeLimit = .6;
  body.addEventListener('collide', e => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v > .7) {
      const k = kind === 'clay' ? .075 : kind === 'drawing' ? .03 : .02;
      rec.sv -= Math.min(kind === 'clay' ? 6 : 2.5, v * k * 14);
      if (kind === 'clay') rec.perm = Math.min(.3, rec.perm + v * .012);   // clay keeps the dent
      if (v > 3) kick(.04);
    }
    const o = e.body.rec;
    if (kind === 'clay' && o && o.kind === 'clay' && body.id < e.body.id) stick.push([body, e.body]);
  });
  world.addBody(body); bodies.push(rec);
  while (bodies.length > 60) removeBody(bodies[0]);
  return rec;
}
const stuck = new Set(), stick = [], locks = [];
function removeBody(rec) {
  world.removeBody(rec.body); scene.remove(rec.g);
  for (let i = locks.length - 1; i >= 0; i--) if (locks[i].bodyA === rec.body || locks[i].bodyB === rec.body) { world.removeConstraint(locks[i]); locks.splice(i, 1); }
  if (rec.kind === 'drawing') rec.m.traverse(o => o.geometry && o.geometry.dispose());
  bodies.splice(bodies.indexOf(rec), 1);
}

/* ---------- solid ---------- */
const SOLID_NAMES = ['p_cube', 'p_ico', 'p_cone', 'p_hex', 'p_torus', 'p_octa'];
function spawnSolid(at) {
  const name = SOLID_NAMES[Math.floor(Math.random() * SOLID_NAMES.length)], geo = pieces[name]; if (!geo) return;
  const s = rnd(.3, .42), col = PAL[Math.floor(Math.random() * PAL.length)];
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: .42, metalness: 0, flatShading: name !== 'p_torus' }));
  mesh.scale.setScalar(s);
  const shape = name === 'p_cube' ? new CANNON.Box(new CANNON.Vec3(.5 * s, .5 * s, .5 * s))
              : name === 'p_torus' ? new CANNON.Cylinder(.7 * s, .7 * s, .4 * s, 12) : toConvex(geo, s);
  const body = new CANNON.Body({ mass: 1, shape, linearDamping: .05, angularDamping: .12 });
  body.position.set(at.x, at.y, at.z + rnd(-.3, .3));
  body.quaternion.setFromEuler(rnd(0, 6), rnd(0, 6), rnd(0, 6));
  body.angularVelocity.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3));
  addBody('solid', body, mesh, (geo.boundingSphere.radius) * s);
}

/* ---------- clay ---------- */
const CLAY = ['#f874d6', '#ff8fe0', '#e85cc4', '#ffa6e6'];
function spawnClay(at) {
  if (!clayGeos.length) return;
  const geo = clayGeos[Math.floor(Math.random() * clayGeos.length)], s = rnd(.44, .58);
  const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: CLAY[Math.floor(Math.random() * CLAY.length)], roughness: .55, sheen: .7, sheenColor: new THREE.Color('#ffd0f2'), clearcoat: .15 }));
  mesh.scale.setScalar(s);
  const r = .45 * s;
  const body = new CANNON.Body({ mass: .8, shape: new CANNON.Sphere(r), linearDamping: .3, angularDamping: .7 });
  body.position.set(at.x, at.y, at.z + rnd(-.25, .25));
  addBody('clay', body, mesh, r);
}

/* ---------- drawing ---------- */
let stroke = null;   // { pts: Vector3[], mesh }
function tubeMesh(pts, closedLen) {
  const curve = new THREE.CatmullRomCurve3(pts), len = curve.getLength();
  const segs = Math.max(8, Math.round(len / .035)), radial = 10;
  const geo = new THREE.TubeGeometry(curve, segs, .055, radial, false);
  const colors = [], c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    c.set(PAL[Math.floor((i / segs) * len / .3) % PAL.length]);
    for (let j = 0; j <= radial; j++) colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35 });
  const mesh = new THREE.Mesh(geo, mat);
  // round caps
  const capGeo = new THREE.SphereGeometry(.055, 12, 8);
  for (const [t, p] of [[0, pts[0]], [1, pts[pts.length - 1]]]) {
    const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: PAL[Math.floor(t * len / .3) % PAL.length], roughness: .35 }));
    cap.position.copy(p); mesh.add(cap);
  }
  return { mesh, curve, len };
}
function finishStroke() {
  if (!stroke) return;
  let pts = stroke.pts;
  scene.remove(stroke.mesh); stroke.mesh.traverse(o => o.geometry && o.geometry.dispose());
  let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  if (len < .15) {                                                       // a click: a little spring coil
    const o = pts[0]; pts = [];
    for (let a = 0; a <= Math.PI * 8; a += .25) pts.push(new THREE.Vector3(o.x + a / (Math.PI * 2) * .2 - .4, o.y + .26 * Math.sin(a), o.z + .26 * Math.cos(a)));
  }
  stroke = null;
  const { mesh, curve, len: L } = tubeMesh(pts);
  const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length);
  mesh.geometry.translate(-c.x, -c.y, -c.z); mesh.children.forEach(k => k.position.sub(c));
  const body = new CANNON.Body({ mass: .3 + L * .25, linearDamping: .05, angularDamping: .2 });
  const n = Math.max(2, Math.ceil(L / .1));
  for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n).sub(c); body.addShape(new CANNON.Sphere(.07), new CANNON.Vec3(p.x, p.y, p.z)); }
  body.position.set(c.x, c.y, c.z);
  let r = 0; pts.forEach(p => { r = Math.max(r, p.distanceTo(c)); });
  addBody('drawing', body, mesh, r);
}

/* ---------- sand: grains that pile up on a height field ---------- */
const CS = .07, NX = Math.ceil(BOUND.x * 2 / CS), NZ = Math.ceil((BOUND.zf - BOUND.zb) / CS), MAXG = 7000, GR = .03, DH = .02;
const H = new Float32Array(NX * NZ), stacks = Array.from({ length: NX * NZ }, () => []);
const gPos = new Float32Array(MAXG * 3), gVel = new Float32Array(MAXG * 3), gState = new Uint8Array(MAXG), gCell = new Int32Array(MAXG);
let gN = 0; const flying = new Set();
const sandMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .8, flatShading: true }), MAXG);
sandMesh.count = 0; sandMesh.castShadow = true; sandMesh.receiveShadow = true; sandMesh.frustumCulled = false; scene.add(sandMesh);
{ const c = new THREE.Color(); for (let i = 0; i < MAXG; i++) { c.set(['#d6e64c', '#c4d633', '#e4ef7c', '#b8ca2a'][i % 4]); sandMesh.setColorAt(i, c); } }
const cellOf = (x, z) => {
  const i = Math.min(NX - 1, Math.max(0, Math.floor((x + BOUND.x) / CS))), j = Math.min(NZ - 1, Math.max(0, Math.floor((z - BOUND.zb) / CS)));
  return j * NX + i;
};
const groundAt = (x, z) => H[cellOf(x, z)];
const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), vv = new THREE.Vector3(), ss = new THREE.Vector3();
function spawnGrain(x, y, z, vx = 0, vy = 0, vz = 0) {
  if (gN >= MAXG) return;
  const i = gN++;
  ee.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); qq.setFromEuler(ee); ss.setScalar(rnd(.75, 1.25) * GR); vv.set(x, y, z);
  m4.compose(vv, qq, ss); sandMesh.setMatrixAt(i, m4); sandMesh.count = gN;
  gPos.set([x, y, z], i * 3); gVel.set([vx, vy, vz], i * 3); gState[i] = 1; flying.add(i);
}
function settle(i) {
  let c = cellOf(gPos[i * 3], gPos[i * 3 + 2]);
  for (let step = 0; step < 24; step++) {                                 // roll down while the slope is steeper than the angle of repose
    const ci = c % NX, cj = (c / NX) | 0; let best = c, bh = H[c];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ || (!di && !dj)) continue;
      const n = nj * NX + ni; if (H[n] < bh - .001) { bh = H[n]; best = n; }
    }
    if (best === c || H[c] - bh < CS * .8) break;
    c = best;
  }
  const x = -BOUND.x + (c % NX + .5 + rnd(-.35, .35)) * CS, z = BOUND.zb + (((c / NX) | 0) + .5 + rnd(-.35, .35)) * CS;
  gPos[i * 3] = x; gPos[i * 3 + 1] = H[c] + GR * .8; gPos[i * 3 + 2] = z;
  H[c] += DH; stacks[c].push(i); gCell[i] = c; gState[i] = 2; flying.delete(i);
  writeGrain(i);
}
function writeGrain(i) { const a = sandMesh.instanceMatrix.array, o = i * 16; a[o + 12] = gPos[i * 3]; a[o + 13] = gPos[i * 3 + 1]; a[o + 14] = gPos[i * 3 + 2]; }
function relaunch(c, vx, vy, vz) {
  const st = stacks[c]; if (!st.length) return false;
  const i = st.pop(); H[c] = Math.max(0, H[c] - DH);
  gVel[i * 3] = vx; gVel[i * 3 + 1] = vy; gVel[i * 3 + 2] = vz; gPos[i * 3 + 1] += .02; gState[i] = 1; flying.add(i);
  return true;
}
const randomTopCell = () => { for (let k = 0; k < 30; k++) { const c = (Math.random() * NX * NZ) | 0; if (stacks[c].length) return c; } return -1; };

/* ---------- liquid: drops that merge into one body ---------- */
const MAXD = 900, dP = new Float32Array(MAXD * 3), dV = new Float32Array(MAXD * 3); let dN = 0, recyc = 0;
const liquidMat = new THREE.MeshPhysicalMaterial({ color: '#36d6e6', roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, transparent: true, opacity: .93, envMapIntensity: 1.3 });
const MC_HALF = 2.35, MC_C = new THREE.Vector3(0, 2.25, -.35);
const mc = new MarchingCubes(46, liquidMat, false, false, 160000);
mc.position.copy(MC_C); mc.scale.setScalar(MC_HALF); mc.castShadow = true; mc.visible = false; scene.add(mc);
function spawnDrop(x, y, z, vx = 0, vy = 0, vz = 0) {
  // once the pool is full, keep pouring by reusing the oldest drops, so the stream never just stops
  let i = dN; if (dN < MAXD) dN++; else { i = recyc; recyc = (recyc + 1) % MAXD; }
  dP.set([x, y, z], i * 3); dV.set([vx, vy, vz], i * 3);
}
const DR = .075, HH = .2;
function stepLiquid(dt) {
  // neighbour forces through a hash grid: push apart when too close, pull together a little, share velocity (viscosity)
  const cellsz = HH, map = new Map();
  for (let i = 0; i < dN; i++) {
    const k = ((dP[i * 3] / cellsz) | 0) + 1000 * ((dP[i * 3 + 1] / cellsz) | 0) + 1e6 * ((dP[i * 3 + 2] / cellsz + 50) | 0);
    let a = map.get(k); if (!a) map.set(k, a = []); a.push(i);
  }
  const coh = pers === 'friendly' ? 26 : 9;
  for (let i = 0; i < dN; i++) {
    const x = dP[i * 3], y = dP[i * 3 + 1], z = dP[i * 3 + 2];
    const cx = (x / cellsz) | 0, cy = (y / cellsz) | 0, cz = (z / cellsz + 50) | 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const arr = map.get(cx + a + 1000 * (cy + b) + 1e6 * (cz + c)); if (!arr) continue;
      for (const j of arr) {
        if (j <= i) continue;
        const dx = dP[j * 3] - x, dy = dP[j * 3 + 1] - y, dz = dP[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > HH * HH || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), q = 1 - d / HH, nx = dx / d, ny = dy / d, nz = dz / d;
        const f = (d < HH * .55 ? -60 * q * q : coh * q) * dt;
        dV[i * 3] += nx * f; dV[i * 3 + 1] += ny * f; dV[i * 3 + 2] += nz * f;
        dV[j * 3] -= nx * f; dV[j * 3 + 1] -= ny * f; dV[j * 3 + 2] -= nz * f;
        const vis = q * .06;
        for (let k = 0; k < 3; k++) { const m = (dV[j * 3 + k] - dV[i * 3 + k]) * vis; dV[i * 3 + k] += m; dV[j * 3 + k] -= m; }
      }
    }
  }
  for (let i = 0; i < dN; i++) {
    const o = i * 3;
    dV[o + 1] -= 9.8 * dt;
    personalityPoint(dP, dV, o, dt, 1);
    dP[o] += dV[o] * dt; dP[o + 1] += dV[o + 1] * dt; dP[o + 2] += dV[o + 2] * dt;
    const gy = groundAt(dP[o], dP[o + 2]) + DR;
    if (dP[o + 1] < gy) { dP[o + 1] = gy; if (dV[o + 1] < 0) dV[o + 1] *= pers === 'excited' ? -.5 : -.1; dV[o] *= .97; dV[o + 2] *= .97; }
    walls(dP, dV, o, DR);
    for (const rec of bodies) {                                         // flow around bodies
      const b = rec.body.position, dx = dP[o] - b.x, dy = dP[o + 1] - b.y, dz = dP[o + 2] - b.z, rr = rec.r + DR;
      const d2 = dx * dx + dy * dy + dz * dz; if (d2 >= rr * rr || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), k = (rr - d) / d;
      dP[o] += dx * k; dP[o + 1] += dy * k; dP[o + 2] += dz * k;
      const vn = (dV[o] * dx + dV[o + 1] * dy + dV[o + 2] * dz) / d; if (vn < 0) { dV[o] -= vn * dx / d; dV[o + 1] -= vn * dy / d; dV[o + 2] -= vn * dz / d; }
    }
  }
}
function drawLiquid() {
  mc.visible = dN > 0; if (!dN) return;
  mc.reset();
  for (let i = 0; i < dN; i++) {
    const u = (dP[i * 3] - MC_C.x) / (2 * MC_HALF) + .5, v = (dP[i * 3 + 1] - MC_C.y) / (2 * MC_HALF) + .5, w = (dP[i * 3 + 2] - MC_C.z) / (2 * MC_HALF) + .5;
    mc.addBall(u, v, w, .055, 12);
  }
  mc.update();
}

/* ---------- shared particle helpers ---------- */
function walls(P, V, o, r) {
  if (P[o] < -BOUND.x + r) { P[o] = -BOUND.x + r; V[o] = Math.abs(V[o]) * .3; }
  if (P[o] > BOUND.x - r) { P[o] = BOUND.x - r; V[o] = -Math.abs(V[o]) * .3; }
  if (P[o + 2] < BOUND.zb + r) { P[o + 2] = BOUND.zb + r; V[o + 2] = Math.abs(V[o + 2]) * .3; }
  if (P[o + 2] > BOUND.zf - r) { P[o + 2] = BOUND.zf - r; V[o + 2] = -Math.abs(V[o + 2]) * .3; }
}
// per-frame personality pull on a particle (obsess: drawn to the mouse; friendly: towards the middle of the pile)
function personalityPoint(P, V, o, dt, k) {
  if (pers === 'obsess' && ptrOn) {
    const dx = ptr.x - P[o], dy = ptr.y - P[o + 1], dz = ptr.z - P[o + 2];
    V[o] += dx * 14 * k * dt; V[o + 1] += (dy * 14 + 9.8 * .85) * k * dt; V[o + 2] += dz * 14 * k * dt;
    V[o] *= .985; V[o + 1] *= .985; V[o + 2] *= .985;
  }
}

/* ---------- personalities: events ---------- */
let evT = 0;
function personalityEvents(dt) {
  evT += dt;
  if (pers === 'excited' && evT > .8) {
    evT = 0;
    for (const rec of bodies) if (Math.random() < .45) { const b = rec.body; b.wakeUp(); b.applyImpulse(new CANNON.Vec3(rnd(-.6, .6) * b.mass, rnd(3, 4.5) * b.mass, rnd(-.6, .6) * b.mass)); b.angularVelocity.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); rec.pulse = 1; }
    for (let k = 0; k < 25; k++) { const c = randomTopCell(); if (c < 0) break; relaunch(c, rnd(-.6, .6), rnd(2, 3.4), rnd(-.6, .6)); }
    for (let i = 0; i < dN; i++) if (Math.random() < .25) dV[i * 3 + 1] += rnd(2, 3.5);
    kick(.05);
  } else if (pers === 'hot' && evT > 2.3) {
    evT = 0; shake = .28; kick(.55);
    const cx = rnd(-1.2, 1.2), cz = rnd(-1, .8);
    for (const rec of bodies) {
      const b = rec.body, dx = b.position.x - cx, dz = b.position.z - cz, d = Math.hypot(dx, dz) + .4;
      b.wakeUp(); b.applyImpulse(new CANNON.Vec3(dx / d * 4 * b.mass, rnd(4, 7) * b.mass, dz / d * 4 * b.mass)); b.angularVelocity.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
    }
    for (let k = 0; k < 260; k++) { const c = randomTopCell(); if (c < 0) break; relaunch(c, rnd(-3, 3), rnd(2.5, 5), rnd(-2, 2)); }
    for (let i = 0; i < dN; i++) { dV[i * 3] += rnd(-3, 3); dV[i * 3 + 1] += rnd(2, 5); dV[i * 3 + 2] += rnd(-2, 2); }
  } else if (pers === 'show' && evT > .55) {
    evT = 0;
    const tx = ptrOn ? ptr.x : 0, tz = ptrOn ? Math.min(ptr.z + .8, BOUND.zf - .3) : .6;      // hop towards the mouse / the front
    const list = bodies.filter(r => r.body.position.y < r.r + .25);
    const rec = list[Math.floor(Math.random() * list.length)];
    if (rec) { const b = rec.body; b.wakeUp(); b.applyImpulse(new CANNON.Vec3((tx - b.position.x) * 1.3 * b.mass, 4.8 * b.mass, (tz - b.position.z) * 1.3 * b.mass)); rec.pulse = 1; }
    if (ptrOn) { let n = 0; for (let k = 0; k < 400 && n < 30; k++) { const c = randomTopCell(); if (c < 0) break; const x = -BOUND.x + (c % NX) * CS, z = BOUND.zb + ((c / NX) | 0) * CS; if (Math.abs(x - ptr.x) < 1) { relaunch(c, (ptr.x - x) * 1.5, rnd(3, 4.5), (ptr.z - z) * .8); n++; } } }
    for (let i = 0; i < dN; i++) if (Math.random() < .15) { dV[i * 3] += (tx - dP[i * 3]) * 1.2; dV[i * 3 + 1] += rnd(2.5, 4); }
  }
  if (pers === 'obsess' && ptrOn) {                                       // lift the sand right under the mouse
    let n = 0; for (let k = 0; k < 80 && n < 6; k++) { const c = randomTopCell(); if (c < 0) break; const x = -BOUND.x + (c % NX) * CS; if (Math.abs(x - ptr.x) < .6) { relaunch(c, 0, rnd(1.5, 3), 0); n++; } }
  }
}
function personalityForces() {
  if (pers === 'obsess' && ptrOn) {
    for (const rec of bodies) {
      const b = rec.body, m = b.mass; b.wakeUp();
      b.applyForce(new CANNON.Vec3((ptr.x - b.position.x) * 7 * m - b.velocity.x * 1.6 * m, (ptr.y - b.position.y) * 7 * m + 9.8 * .8 * m - b.velocity.y * 1.6 * m, (ptr.z - b.position.z) * 7 * m - b.velocity.z * 1.6 * m));
    }
  } else if (pers === 'friendly') {
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i].body, b = bodies[j].body, dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, d = Math.hypot(dx, dz);
      if (d < .05 || d > 3) continue;
      const f = 2.2 / (d + .4), fx = dx / d * f, fz = dz / d * f;
      a.wakeUp(); b.wakeUp(); a.applyForce(new CANNON.Vec3(fx * a.mass, 0, fz * a.mass)); b.applyForce(new CANNON.Vec3(-fx * b.mass, 0, -fz * b.mass));
    }
  }
}

/* ---------- pointer ---------- */
const ray = new THREE.Raycaster(), zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ndc = new THREE.Vector2();
let pIn = false, pDist = 9;
function readPointer(e) {
  const r = canvas.getBoundingClientRect(), R = r.width / 2 / PAD;
  const px = (e.clientX - r.left - r.width / 2) / R, py = (e.clientY - r.top - r.height / 2) / R;
  pDist = Math.hypot(px, py); pIn = pDist < 1;
  bulge.a = Math.atan2(-py, px); bulge.t = pDist < 1.3 ? Math.min(1, Math.max(0, (1.3 - pDist) / .3)) * (pIn ? .55 : 1) : 0;
  ndc.set(px, -py); ray.setFromCamera(ndc, cam);
  if (ray.ray.intersectPlane(zPlane, ptr)) { ptr.x = Math.max(-BOUND.x + .2, Math.min(BOUND.x - .2, ptr.x)); ptr.y = Math.max(.35, Math.min(3.6, ptr.y)); }
  ptrOn = pIn;
}
addEventListener('pointermove', e => {
  if (!running) return; readPointer(e);
  if (stroke && holding) {
    const last = stroke.pts[stroke.pts.length - 1];
    if (ptr.distanceTo(last) > .05) {
      stroke.pts.push(ptr.clone());
      if (stroke.pts.length > 1) { scene.remove(stroke.mesh); stroke.mesh && stroke.mesh.traverse(o => o.geometry && o.geometry.dispose()); stroke.mesh = tubeMesh(stroke.pts).mesh; scene.add(stroke.mesh); }
    }
  }
}, { passive: true });
disc.addEventListener('pointerdown', e => {
  if (!running || !ready) return; readPointer(e); if (!pIn) return;
  e.preventDefault(); holding = true; lastSpawn = 0; kick(.22);
  if (!used) { used = true; hintEl.classList.add('is-used'); }
  if (cur === 'drawing') { stroke = { pts: [ptr.clone()], mesh: new THREE.Group() }; scene.add(stroke.mesh); }
  else burst();
});
addEventListener('pointerup', () => { if (!holding) return; holding = false; if (stroke) finishStroke(); });
disc.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault();
  ptr.set(rnd(-.6, .6), 2.6, 0); if (cur === 'drawing') { stroke = { pts: [ptr.clone()], mesh: new THREE.Group() }; finishStroke(); } else burst(true);
});
function burst(big) {
  const at = ptr;
  if (cur === 'sand') for (let i = 0; i < (big ? 160 : 70); i++) spawnGrain(at.x + rnd(-.12, .12), at.y + rnd(-.1, .1), at.z + rnd(-.12, .12), rnd(-.3, .3), rnd(-.5, 0), rnd(-.3, .3));
  if (cur === 'liquid') for (let i = 0; i < (big ? 30 : 12); i++) spawnDrop(at.x + rnd(-.08, .08), at.y + rnd(-.08, .08), at.z + rnd(-.08, .08), rnd(-.3, .3), rnd(-.4, 0), rnd(-.3, .3));
  if (cur === 'solid') spawnSolid(at);
  if (cur === 'clay') spawnClay(at);
}
function whileHolding(now) {
  if (!holding || cur === 'drawing') return;
  if (cur === 'sand') for (let i = 0; i < 12; i++) spawnGrain(ptr.x + rnd(-.07, .07), ptr.y + rnd(-.05, .05), ptr.z + rnd(-.07, .07), rnd(-.2, .2), rnd(-.6, -.2), rnd(-.2, .2));
  if (cur === 'liquid') for (let i = 0; i < 4; i++) spawnDrop(ptr.x + rnd(-.06, .06), ptr.y, ptr.z + rnd(-.06, .06), rnd(-.2, .2), -.8, rnd(-.2, .2));
  const gap = cur === 'solid' ? 230 : cur === 'clay' ? 340 : 1e9;
  if (now - lastSpawn > gap) { if (lastSpawn) { cur === 'solid' ? spawnSolid(ptr) : spawnClay(ptr); } lastSpawn = now; }
}

/* ---------- main loop ---------- */
let last = performance.now(), camX = 0, camY = 0;
const tint = new THREE.Color(ACC[cur]);
const anim = { on: false };
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.05, (now - last) / 1000); last = now;
  if (!running && !anim.on) return;
  timeScale = pers === 'lazy' ? .38 : 1;
  const dt = rdt * timeScale;
  if (running && ready) {
    whileHolding(now);
    personalityEvents(dt); personalityForces();
    world.defaultContactMaterial.restitution = pers === 'excited' ? .62 : pers === 'lazy' ? .1 : .28;
    for (const [a, b] of stick.splice(0)) {                              // clay sticks to clay
      const k = a.id + '-' + b.id; if (stuck.has(k) || locks.length > 40) continue; stuck.add(k);
      const c = new CANNON.LockConstraint(a, b, { maxForce: 60 }); world.addConstraint(c); locks.push(c);
    }
    world.step(1 / 60, dt, 4);
    // sand
    for (const i of flying) {
      const o = i * 3;
      gVel[o + 1] -= 9.8 * dt;
      personalityPoint(gPos, gVel, o, dt, 1);
      gPos[o] += gVel[o] * dt; gPos[o + 1] += gVel[o + 1] * dt; gPos[o + 2] += gVel[o + 2] * dt;
      walls(gPos, gVel, o, GR);
      for (const rec of bodies) {
        const b = rec.body.position, dx = gPos[o] - b.x, dy = gPos[o + 1] - b.y, dz = gPos[o + 2] - b.z, rr = rec.r + GR, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2), k = (rr - d) / d; gPos[o] += dx * k; gPos[o + 1] += dy * k; gPos[o + 2] += dz * k; gVel[o] = dx / d * 1.2 + gVel[o] * .3; gVel[o + 2] = dz / d * 1.2 + gVel[o + 2] * .3; gVel[o + 1] *= .2; }
      }
      if (gPos[o + 1] <= groundAt(gPos[o], gPos[o + 2]) + GR && gVel[o + 1] <= 0) settle(i); else writeGrain(i);
    }
    sandMesh.instanceMatrix.needsUpdate = true;
    // liquid
    if (dN) { const sub = 2; for (let s = 0; s < sub; s++) stepLiquid(dt / sub); }
    drawLiquid();
    // bodies → meshes, with squash & stretch
    for (const rec of [...bodies]) {
      const b = rec.body;
      if (b.position.y < -3) { removeBody(rec); continue; }
      rec.sv += (-rec.sq * 170 - rec.sv * 11) * rdt; rec.sq += rec.sv * rdt; rec.pulse *= .9;
      const s = rec.sq + rec.perm, p = 1 + rec.pulse * .22 + (pers === 'show' ? Math.sin(now / 160 + b.id) * .04 : 0);
      rec.g.position.copy(b.position); rec.g.scale.set((1 - s * .5) * p, (1 + s) * p, (1 - s * .5) * p);
      rec.m.quaternion.copy(b.quaternion);
    }
  }
  // bubble jelly + camera
  wob.v += (-wob.a * 60 - wob.v * 4.5) * rdt; wob.a += wob.v * rdt;
  const u = bubble.uniforms;
  u.uTime.value = now / 1000; u.uWob.value = .1 + Math.abs(wob.a) * 3 + (pers === 'excited' ? .08 : pers === 'hot' ? .15 : 0);
  u.uBulge.value += (bulge.t - u.uBulge.value) * .12; u.uBulgeA.value = bulge.a;
  tint.set(ACC[cur]); u.uTint.value.lerp(tint, .08);
  shake *= .9;
  camX += ((pIn ? ndc.x : 0) * .45 - camX) * .05; camY += ((pIn ? ndc.y : 0) * .25 - camY) * .05;
  cam.position.set(CAM0.x + camX + (Math.random() - .5) * shake, CAM0.y + camY + (Math.random() - .5) * shake, CAM0.z);
  cam.lookAt(LOOK);
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
}
requestAnimationFrame(frame);

/* ---------- the bubble grows out of the ring / shrinks back ---------- */
function stageRect() {
  const prev = stageEl.style.transform; stageEl.style.transform = 'none';
  const r = disc.getBoundingClientRect(); stageEl.style.transform = prev;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width };
}
function expand(from) {
  const get = typeof from === 'function' ? from : () => from;
  return new Promise(done => {
    const to = stageRect(); anim.on = true;
    const D = reduce ? 300 : 1250;
    wob.a = 0; wob.v = 2.6;
    const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let t0 = 0;
    (function f(now) {
      if (!t0) t0 = now;                                   // the clock starts on the first drawn frame, so nothing is skipped
      const t = Math.min(1, (now - t0) / D), fr = get(), s0 = fr.d / to.d, e = inOut(t);
      const s = s0 + (1 - s0) * e + .035 * Math.sin(Math.PI * Math.max(0, (t - .5) / .5));   // a soft jelly swell near the end
      stageEl.style.transform = `translate(${(fr.x - to.x) * (1 - e)}px, ${(fr.y - to.y) * (1 - e)}px) scale(${s})`;
      bubble.uniforms.uPop.value = Math.min(1, t / .2);
      if (t < 1) requestAnimationFrame(f);
      else { stageEl.style.transform = ''; anim.on = false; done(); }
    })(0);
  });
}function shrink(to) {
  return new Promise(done => {
    const from = stageRect(); anim.on = true; const t0 = performance.now(), s1 = to.d / from.d;
    wob.v += 6;
    (function f(now) {
      const t = Math.min(1, (now - t0) / (reduce ? 300 : 900)), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const s = 1 + (s1 - 1) * e;
      stageEl.style.transform = `translate(${(to.x - from.x) * e}px, ${(to.y - from.y) * e}px) scale(${s})`;
      bubble.uniforms.uPop.value = 1 - Math.max(0, (t - .7) / .3);
      if (t < 1) requestAnimationFrame(f);
      else { anim.on = false; done(); requestAnimationFrame(() => { stageEl.style.transform = ''; bubble.uniforms.uPop.value = 1; }); }
    })(t0);
  });
}

/* ---------- API ---------- */
function clear() {
  for (const rec of [...bodies]) removeBody(rec);
  locks.splice(0).forEach(c => world.removeConstraint(c)); stuck.clear(); stick.length = 0;
  H.fill(0); stacks.forEach(s => { s.length = 0; }); flying.clear(); gN = 0; sandMesh.count = 0;
  dN = 0; recyc = 0; mc.visible = false;
  if (stroke) { scene.remove(stroke.mesh); stroke = null; }
  kick(.4);
}
window.Sandbox = {
  setMat(k) { cur = k; hintEl.textContent = HINT[k]; if (stroke) { scene.remove(stroke.mesh); stroke = null; } },
  setPers(p) { pers = p; evT = 0; kick(.3); },
  clear, start() { running = true; size(); }, stop() { running = false; holding = false; },
};
// fade the whole bubble in or out where it stands (used by the ring zoom)
function fade(to, ms) {
  anim.on = true; stageEl.style.transform = '';
  const from = to > 0 ? 0 : bubble.uniforms.uPop.value; let t0 = 0;
  if (to > 0) { wob.v += 1.2; }
  (function f(now) {
    if (!t0) t0 = now;
    const t = Math.min(1, (now - t0) / Math.max(1, ms)), e = t * t * (3 - 2 * t);
    bubble.uniforms.uPop.value = from + (to - from) * e;
    if (t < 1) requestAnimationFrame(f); else { anim.on = false; if (!to) bubble.uniforms.uPop.value = 0; }
  })(0);
}
window.Stage3D = { expand, shrink, fade, get counts() { return { drops: dN, grains: gN, bodies: bodies.length }; } };
window.Sandbox.setMat(cur);
if (MT && MT.mode === 'detail') window.Sandbox.start();
