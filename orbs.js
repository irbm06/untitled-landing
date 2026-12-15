// Detail screen: the chosen material's neighbours on the ring peek in from the top and bottom edge as big
// coloured glass bubbles (same rim, highlight and glow as the stage bubble), so the screen still reads as
// "zoomed into the ring". They slide in after the stage opens, bob slowly and drift a little with the mouse.
// Switching to a neighbour (click a bubble, the wheel, or a mini icon next door) turns the ring: everything rolls
// along one big circle — the neighbour rolls into the middle and grows into the stage, the stage rolls away to
// the other edge and shrinks into a bubble, a new neighbour rolls in behind.
import * as THREE from 'three';

const MT = window.MT;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ORDER = ['sand', 'liquid', 'solid', 'clay', 'drawing'];              // clockwise round the ring
const COL = { sand: '#dced62', liquid: '#54ffff', solid: '#ff6949', clay: '#fa71d7', drawing: '#304cfc' };

const canvas = document.getElementById('orbs'), detail = document.getElementById('detail');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));

// up to four bubbles at once (two at rest, four while the ring turns)
const P = [0, 1, 2, 3].map(() => new THREE.Vector3()), CC = [0, 1, 2, 3].map(() => new THREE.Color(COL.clay));
const mat = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    uP: { value: P },                                                  // centre x, y (GL px, y up), radius
    uCol: { value: CC }, uAl: { value: [0, 0, 0, 0] },
    uTime: { value: 0 }, uDpr: { value: 1 },
  },
  vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform vec3 uP[4]; uniform vec3 uCol[4]; uniform float uAl[4]; uniform float uTime, uDpr;
    vec4 orb(vec3 c, vec3 tint, float seed){
      if (c.z < 1.0) return vec4(0.0);
      vec2 p = (gl_FragCoord.xy / uDpr - c.xy) / c.z;
      float r = length(p), a = atan(p.y, p.x);
      float R = 1.0 + 0.018 * sin(3.0 * a + uTime * 0.9 + seed) + 0.012 * sin(5.0 * a - uTime * 0.7 + seed * 2.0);
      float q = r / R, aa = 1.5 / c.z;
      if (q > 1.1) return vec4(0.0);
      vec2 ps = p / R;
      // a soft, lit sphere of colour: deep and rich low down, milky light towards the top-left
      vec3 n = normalize(vec3(ps, sqrt(max(0.0, 1.0 - min(q, 1.0) * min(q, 1.0)))));
      float lit = dot(n, normalize(vec3(-0.4, 0.55, 0.75)));
      vec3 pastel = mix(tint, vec3(1.0), 0.45);
      vec3 deep = mix(tint, pastel, 0.35), light = mix(tint, vec3(1.0), 0.8);
      vec3 col = mix(deep, pastel, smoothstep(-0.6, 0.35, lit));
      col = mix(col, light, smoothstep(0.35, 1.0, lit) * 0.8);
      // glass: the same rim, shading, highlight and arc as the stage bubble
      col = mix(col, mix(tint, vec3(1.0), 0.55), smoothstep(0.84, 1.0, q) * 0.4);
      col *= 1.0 - 0.10 * smoothstep(0.7, 1.0, q) * clamp(dot(normalize(ps + 1e-5), normalize(vec2(0.6, -0.8))), 0.0, 1.0);
      float h1 = 1.0 - smoothstep(0.0, 0.15, length((ps - vec2(-0.5, 0.56)) * vec2(1.0, 1.7)));
      float arc = smoothstep(0.90, 0.95, q) * (1.0 - smoothstep(0.965, 0.99, q)) * pow(max(dot(normalize(ps + 1e-5), normalize(vec2(-0.62, 0.78))), 0.0), 3.0);
      col = mix(col, vec3(1.0), clamp(h1 * 0.75 + arc * 0.7, 0.0, 1.0));
      float inside = 1.0 - smoothstep(1.0 - aa, 1.0, q);
      float glow = (1.0 - smoothstep(1.0, 1.07, q)) * 0.25;
      return vec4(mix(tint, col, inside), max(inside * 0.82, glow * (1.0 - inside)));
    }
    void main(){
      vec4 o = vec4(0.0);
      for (int i = 0; i < 4; i++) {
        vec4 b = orb(uP[i], uCol[i], float(i) * 3.1);
        b.a *= uAl[i];
        o.rgb = mix(o.rgb, b.rgb, b.a / max(o.a + b.a * (1.0 - o.a), 1e-4)); o.a = o.a + b.a * (1.0 - o.a);
      }
      gl_FragColor = o;
      #include <colorspace_fragment>
    }`,
});
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

function size() { renderer.setSize(innerWidth, innerHeight * 1.5, false); mat.uniforms.uDpr.value = renderer.getPixelRatio(); }
addEventListener('resize', size); size();

let mx = 0, my = 0, pmx = 0, pmy = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });

// the circles start exactly where the zoomed ring's neighbours are, then settle into place with a little give
const A = { x: 0, y: 0, R: 0, vx: 0, vy: 0, vR: 0 }, B = { x: 0, y: 0, R: 0, vx: 0, vy: 0, vR: 0 };
let alpha = 0, wasDetail = false, shown = '', bump = 0, turn = null;
const tA = new THREE.Color(), tB = new THREE.Color(), cA = new THREE.Color(COL.clay), cB = new THREE.Color(COL.liquid);
function spring(o, x, y, R) {
  o.vx += ((x - o.x) * 70 - o.vx * 11) / 60; o.x += o.vx / 60;
  o.vy += ((y - o.y) * 70 - o.vy * 11) / 60; o.y += o.vy / 60;
  o.vR += ((R - o.R) * 70 - o.vR * 11) / 60; o.R += o.vR / 60;
}
// which neighbour bubble (if any) is under a screen point: 'top' (next on the ring) or 'bottom' (previous); material.js switches to it
MT.orbAt = (x, y) => {
  if (MT.mode !== 'detail' || !detail.classList.contains('is-on') || alpha < .5 || turn) return null;
  const sy = y + detail.scrollTop;
  if (Math.hypot(x - A.x, sy - A.y) < A.R) return 'top';
  if (Math.hypot(x - B.x, sy - B.y) < B.R) return 'bottom';
  return null;
};

/* ---------- turning the ring ---------- */
const DUR = 1000, FADE = 380;
const easeIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// dir -1: the bottom neighbour comes in (the previous material), +1: the top one (the next). swap() switches the content.
MT.turn = (dir, k, swap) => {
  const disc = document.querySelector('.st-disc');
  if (turn || reduce || MT.mode !== 'detail' || detail.scrollTop > 4 || !disc || alpha < .5) { swap(); return false; }
  const r = disc.getBoundingClientRect(), st = detail.scrollTop;
  const S = { x: r.left + r.width / 2, y: r.top + r.height / 2 + st, R: r.width / 2 };
  // the one circle through the stage and both neighbours
  const x1 = S.x, y1 = S.y, x2 = A.x, y2 = A.y, x3 = B.x, y3 = B.y;
  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(d) < 1e-3) { swap(); return false; }
  const s1 = x1 * x1 + y1 * y1, s2 = x2 * x2 + y2 * y2, s3 = x3 * x3 + y3 * y3;
  const ux = (s1 * (y2 - y3) + s2 * (y3 - y1) + s3 * (y1 - y2)) / d, uy = (s1 * (x3 - x2) + s2 * (x1 - x3) + s3 * (x2 - x1)) / d;
  const ang = (x, y) => Math.atan2(y - uy, x - ux);
  const thS = ang(S.x, S.y), thA = ang(A.x, A.y), thB = ang(B.x, B.y);
  const thFrom = dir < 0 ? thB : thA, thOther = dir < 0 ? thA : thB;
  const i = ORDER.indexOf(MT.cur), j = ORDER.indexOf(k);
  turn = {
    dir, disc, swap, S, ux, uy, Rc: Math.hypot(S.x - ux, S.y - uy), Ro: (A.R + B.R) / 2,
    thS, thFrom, thOther, D: wrap(thS - thFrom), t0: performance.now(), swapped: 0,
    cOld: COL[MT.cur], cNew: COL[k],
    cLeave: COL[dir < 0 ? ORDER[(i + 1) % 5] : ORDER[(i + 4) % 5]],   // the neighbour on the far side rolls off the screen
    cEnter: COL[dir < 0 ? ORDER[(j + 4) % 5] : ORDER[(j + 1) % 5]],   // and a new one rolls in behind the one coming in
  };
  disc.style.transition = 'none';
  return true;
};
MT.turning = () => !!turn;
function onCircle(th) { return [turn.ux + Math.cos(th) * turn.Rc, turn.uy + Math.sin(th) * turn.Rc]; }
function setOrb(n, x, y, R, col, al) { P[n].set(x, innerHeight * 1.5 - y, R); CC[n].set(col); mat.uniforms.uAl.value[n] = al; }
function turning(now) {
  const T = turn, p = Math.min(1, (now - T.t0) / DUR), e = easeIO(p), D = T.D;
  if (!T.swapped) {
    // 0 the one coming in: rolls to the middle and grows into the stage
    let [x, y] = onCircle(T.thFrom + D * e); setOrb(0, x, y, T.Ro + (T.S.R - T.Ro) * e, T.cNew, 1);
    // 1 the far neighbour rolls off; 2 a new neighbour rolls in behind
    [x, y] = onCircle(T.thOther + D * e); setOrb(1, x, y, T.Ro, T.cLeave, 1);
    [x, y] = onCircle(T.thFrom - D + D * e); setOrb(2, x, y, T.Ro, T.cEnter, 1);
    // 3 the old stage rolls to where the far neighbour was and shrinks into a bubble (the real stage fades into it)
    [x, y] = onCircle(T.thS + D * e); const R3 = T.S.R + (T.Ro - T.S.R) * e;
    setOrb(3, x, y, R3, T.cOld, sstep(.25, .7, p));
    T.disc.style.translate = `${x - T.S.x}px ${y - T.S.y}px`; T.disc.style.scale = String(R3 / T.S.R);
    T.disc.style.opacity = String(1 - sstep(.2, .65, p));
    if (p >= 1) {
      // the content switches while the stage is hidden; the neighbours become the resting pair
      T.swapped = now; T.swap();
      const end3 = onCircle(T.thS + D), end2 = onCircle(T.thFrom);
      const top = T.dir < 0 ? end3 : end2, bot = T.dir < 0 ? end2 : end3;
      Object.assign(A, { x: top[0], y: top[1], R: T.Ro, vx: 0, vy: 0, vR: 0 });
      Object.assign(B, { x: bot[0], y: bot[1], R: T.Ro, vx: 0, vy: 0, vR: 0 });
      cA.set(T.dir < 0 ? T.cOld : T.cEnter); cB.set(T.dir < 0 ? T.cEnter : T.cOld);
      shown = MT.cur;
      T.disc.style.translate = ''; T.disc.style.scale = ''; T.disc.style.opacity = '0';
    }
    return;
  }
  // the stage fades back in with the new material, over the bubble that grew into it
  const q = Math.min(1, (now - T.swapped) / FADE);
  const [x, y] = onCircle(T.thS); setOrb(2, x, y, T.S.R, T.cNew, 1 - q);
  mat.uniforms.uAl.value[3] = 0;
  T.disc.style.opacity = String(q);
  if (q >= 1) { T.disc.style.opacity = ''; T.disc.style.transition = ''; mat.uniforms.uAl.value[2] = 0; turn = null; }
}

(function frame(now) {
  requestAnimationFrame(frame);
  const mode = MT.mode, on = detail.classList.contains('is-on');
  if (!on) { alpha = 0; wasDetail = false; return; }
  const W = innerWidth, H = innerHeight, t = now / 1000;
  const leaving = detail.classList.contains('is-leaving');
  mat.uniforms.uTime.value = t;
  if (turn && !turn.swapped) { turning(now); renderer.render(scene, cam); return; }
  // neighbours of the chosen material: next one clockwise on top, previous one below
  const i = ORDER.indexOf(MT.cur), next = ORDER[(i + 1) % 5], prev = ORDER[(i + 4) % 5];
  if (shown && shown !== MT.cur && mode === 'detail') bump = 1;
  shown = MT.cur; bump *= .92;
  tA.set(COL[next]); tB.set(COL[prev]);
  pmx += (mx - pmx) * .04; pmy += (my - pmy) * .04;
  if (mode === 'detail' && !leaving) {
    if (!wasDetail && !A.R) {                                         // opened straight from a link: start in place
      A.x = W * .655; A.y = -H * .12; A.R = H * .3; B.x = W * .655 + 40; B.y = H * 1.12; B.R = H * .3;
    }
    wasDetail = true;
    const bob = reduce ? 0 : Math.sin(t * .6) * H * .012, R = H * .3 * (1 + bump * .04);
    spring(A, W * .655 - pmx * 30, -H * .12 + bob + pmy * 18 + bump * H * .03, R);
    spring(B, W * .655 + 40 - pmx * 22, H * 1.12 - bob + pmy * 14 - bump * H * .03, R * 1.02);
    alpha += (1 - alpha) * .12;
    cA.lerp(tA, .07); cB.lerp(tB, .07);
  } else {
    // handing over with the ring (in or out): sit exactly on the zoomed neighbours
    const f = MT.orbFrom();
    Object.assign(A, { x: f.a.x, y: f.a.y, R: f.a.R, vx: 0, vy: 0, vR: 0 });
    Object.assign(B, { x: f.b.x, y: f.b.y, R: f.b.R, vx: 0, vy: 0, vR: 0 });
    alpha = MT.handoff ?? 1;                                          // crossfades exactly with the ring bubbles
    cA.copy(tA); cB.copy(tB);
  }
  setOrb(0, A.x, A.y, A.R, cA, alpha);
  setOrb(1, B.x, B.y, B.R, cB, alpha);
  mat.uniforms.uAl.value[3] = 0;
  if (turn) turning(now); else mat.uniforms.uAl.value[2] = 0;
  renderer.render(scene, cam);
})(performance.now());
