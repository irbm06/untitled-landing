/* HOW TO PLAY page, under "3가지 놀이 종류": a live 3D picture of the picked mode, all models made in Blender.
   ALONE    — one box character planting a shovel in the sandbox
   TOGETHER — three characters round the sandbox
   RANDOM   — a glowing orb with the materials' glass bubbles circling it; click to spin: a material, a personality and a keyword */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const cv = document.getElementById('hb3d'), stage = cv && cv.closest('.hb-stage');
const out = document.getElementById('hbResult'), hint = document.getElementById('hbHint');
if (cv) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
  scene.add(new THREE.HemisphereLight('#fff8f0', '#cfe9f2', 1.1));
  const sun = new THREE.DirectionalLight('#fff3e6', 1.6); sun.position.set(-4, 9, 5); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(35.4, 1, .1, 100);   // the canvas is 1.5x the stage so glows never hit its edges
  const loader = new GLTFLoader(), load = u => new Promise((ok, no) => loader.load(u, g => ok(g.scene), undefined, no));

  /* ---------- the sandbox (shared by ALONE and TOGETHER) ---------- */
  const grainTex = (() => {     // fine sand grain for colour + bump
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { const v = 90 + Math.random() * 90 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); return t;
  })();
  const box = new THREE.Group();      // sandbox + whoever is playing in it
  const sandbox = load('assets/3d/hm_sandbox.glb').then(s => {
    s.traverse(m => {
      if (!m.isMesh) return;
      if (/Tray/.test(m.name)) m.material = new THREE.MeshPhysicalMaterial({ color: '#f3f0ea', roughness: .38, clearcoat: .6, clearcoatRoughness: .3, sheen: .4, sheenColor: '#ffffff' });
      else if (/Sand/.test(m.name)) m.material = new THREE.MeshStandardMaterial({ color: '#f1e3b4', roughness: 1, bumpMap: grainTex, bumpScale: 1.6 });
      else { m.material = m.material.clone(); m.material.roughness = Math.min(m.material.roughness ?? .4, .4); }
    });
    box.add(s); return s;
  });

  /* ---------- the box characters (Blender GLBs), recoloured ---------- */
  const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
  async function character(file, boxCol, bodyCol) {
    const o = await load(`assets/3d/char_${file}.glb?v=3`);
    o.traverse(m => {
      if (!m.isMesh) return; m.material = m.material.clone(); const n = m.material.name;
      if (/주황_상자/.test(n)) m.material.color.set(boxCol);
      if (/진한주황/.test(n)) m.material.color.copy(shade(boxCol, .72));
      if (/연두_몸/.test(n)) m.material.color.set(bodyCol);
      if (/크림|피부/.test(n)) m.material.color.set('#fde6cf');
      if (/갈색_라인/.test(n)) { m.material.color.set('#8c3a22'); m.material.metalness = 0; }
    });
    const bb = new THREE.Box3().setFromObject(o), h = bb.max.y - bb.min.y, c = bb.getCenter(new THREE.Vector3());
    o.position.set(-c.x, -bb.min.y, -c.z);                // feet on y = 0, centred
    const turn = new THREE.Group(); turn.add(o); const g = new THREE.Group(); g.add(turn); g.scale.setScalar(1.75 / h);
    return g;
  }
  // copy the character's own short shovel out of its paw (just the shovel meshes, not what hangs under them) and plant it, blade down
  function plantShovel(ch) {
    const P = ch.parent, s0 = P.scale.clone(); P.scale.setScalar(1); P.updateMatrixWorld(true);   // work at full size (the mode may still be popped away)
    const parts = []; ch.traverse(m => { if (m.isMesh && /삽날|삽자루|삽손잡이/.test(m.name)) parts.push(m); });
    if (!parts.length) { P.scale.copy(s0); return null; }
    const inv = P.matrixWorld.clone().invert(), sh = new THREE.Group(); P.add(sh);
    for (const p of parts) {
      const c = new THREE.Mesh(p.geometry, p.material.clone()); c.name = p.name;
      c.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, p.matrixWorld)); sh.add(c);
      p.material = p.material.clone(); p.material.visible = false;     // hide the held one, keep anything parented to it
    }
    const ctr = re => new THREE.Box3().setFromObject(sh.children.find(c => re.test(c.name)) || sh).getCenter(new THREE.Vector3());
    const bc = ctr(/삽날/), gc = ctr(/삽손잡이/);
    const piv = new THREE.Group(); P.add(piv); piv.position.copy(bc); piv.attach(sh);
    piv.quaternion.setFromUnitVectors(gc.clone().sub(bc).normalize(), new THREE.Vector3(.18, 1, .1).normalize());
    P.scale.copy(s0);
    return piv;
  }
  const ALONE = new THREE.Group(), TOGETHER = new THREE.Group(), RANDOM = new THREE.Group();
  const modes = [ALONE, TOGETHER, RANDOM];
  modes.forEach(g => { g.visible = false; g.scale.setScalar(.001); scene.add(g); });
  let soloShovel = null, solo = null;
  const crew = [];
  Promise.all([sandbox, character('calm', '#ff6949', '#c8dc2e')]).then(([, c]) => {
    solo = c; ALONE.add(box.clone(true));          // a sandbox of its own
    ALONE.add(c); c.position.set(.85, .8, -.05); c.rotation.y = .62;
    soloShovel = plantShovel(c);
    if (soloShovel) { soloShovel.scale.setScalar(1.1); soloShovel.position.set(1.3, .74, .85); soloShovel.userData.y = .74;   // in the sand between the paw and the front wall
      soloShovel.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.1, 0, .16)));   // leaning, blade dug in
      soloShovel.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -.6);       // blade face toward the camera
    }
  });
  Promise.all([sandbox, character('happy', '#304cfc', '#c8dc2e'), character('calm', '#ff6949', '#c8dc2e'), character('clingy', '#fa71d7', '#54ffff')]).then(([, a, b, c]) => {
    TOGETHER.add(box);
    [[a, -2.0, .7, -.45, .62], [b, -.45, .7, 2.0, .9], [c, 2.0, .7, .35, .98]].forEach(([g, x, y, z, ry], i) => {
      g.position.set(x, y, z); g.rotation.y = ry; g.userData.y = y; g.userData.ph = i * 1.9; TOGETHER.add(g); crew.push(g);
    });
  });

  /* ---------- RANDOM PLAY: a glowing orb, with glass bubbles of the materials circling it like a roulette ---------- */
  const MATS = [['SAND', '모래', '#dced62', '#f4ffb0'], ['LIQUID', '액체', '#54ffff', '#c9ffff'], ['SOLID', '고체', '#ff6949', '#ffd2c6'], ['CLAY', '점토', '#fa71d7', '#ffd0f2'], ['DRAWING', '드로잉', '#8f95f5', '#dcdcff']];
  const PERS = [['LAZY', '게으름'], ['HYPER', '신남'], ['CLINGY', '집착'], ['HOT', '다혈질'], ['ATTENTION', '관심쟁이']];
  const KEYS = ['HAPPY', 'SAD', 'CALM', 'ANGRY', 'SLEEPY', 'LOVE', 'BORED', 'WOW'];
  const wheel = new THREE.Group(); RANDOM.add(wheel); wheel.scale.setScalar(.8);
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const halo = (col, s, op) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: col, transparent: true, opacity: op, depthWrite: false })); h.scale.setScalar(s); return h; };

  // the centre orb: a white pearl, lit from the top left, with a faint pink / blue sheen drifting through its shade
  const orbU = { uT: { value: 0 }, uHit: { value: 0 }, uA: { value: new THREE.Color('#ffffff') }, uB: { value: new THREE.Color('#ffd9f1') }, uC: { value: new THREE.Color('#dfe6ff') } };
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
    uniforms: orbU,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uHit; uniform vec3 uA, uB, uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        vec3 N = normalize(vN), V = normalize(vV), p = normalize(vP);
        float f = 1. - max(dot(N, V), 0.);
        vec3 L = normalize(vec3(-.5, .75, .6));
        float d = dot(N, L) * .5 + .5;                                     // soft wrap lighting: white on top, cool shade underneath
        vec3 col = mix(vec3(.74, .78, .9), vec3(1.), smoothstep(.12, .9, d));
        float w = .5 + .5 * sin(p.x * 3. + uT * .8) * cos(p.y * 2.5 - uT * .6);
        col = mix(col, col * uB, .45 * w * smoothstep(.2, 1., .5 - p.y * .5));   // a faint pearly pink drifting through the shade
        col = mix(col, col * uC, .5 * (1. - w) * smoothstep(.3, 1., .5 + p.x * .5));
        col = mix(col, vec3(.7, .96, 1.), pow(f, 2.4) * .6 * smoothstep(-1., .2, -p.y));   // the cyan room bouncing in at the rim
        float spec = pow(max(dot(reflect(-L, N), V), 0.), 28.);
        col += vec3(spec) * .55 + vec3(pow(max(dot(reflect(-L, N), V), 0.), 5.)) * .08;
        col *= 1. + uHit * .06;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  orb.add(halo('#ffffff', 3.4, .6)); orb.children[0].position.z = -.6;
  wheel.add(orb);
  // words on the orb's face (personality + keyword), redrawn while it spins
  const tc = document.createElement('canvas'); tc.width = 1024; tc.height = 512; const tx = tc.getContext('2d');
  const tTex = new THREE.CanvasTexture(tc); tTex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .78), new THREE.MeshBasicMaterial({ map: tTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));   // always on top: the orb never cuts into the words
  label.position.z = 1.01; label.renderOrder = 5; wheel.add(label);
  function words(big, small) {
    tx.clearRect(0, 0, 1024, 512); tx.textAlign = 'center'; tx.textBaseline = 'middle';
    tx.shadowBlur = 0; tx.fillStyle = '#26262e';
    tx.font = `800 ${big.length > 6 ? 136 : 168}px Pretendard, system-ui, sans-serif`; tx.fillText(big, 512, 215);
    tx.font = '600 64px Pretendard, system-ui, sans-serif'; tx.fillStyle = '#6b6b7c'; tx.fillText(small, 512, 368); tx.globalAlpha = 1;
    tTex.needsUpdate = true;
  }
  words('?', '눌러서 돌려 보세요');

  // the material bubbles: clear glass, tinted, a soft glow behind, the material page's own Blender model inside
  const bubbles = MATS.map(([k, , col, tint], i) => {
    const r = [.7, .62, .74, .64, .72][i];
    const b = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.MeshPhysicalMaterial({
      color: tint, transmission: 1, roughness: .06, thickness: .9, ior: 1.22, attenuationColor: col, attenuationDistance: 1.6,
      clearcoat: 1, clearcoatRoughness: .04, iridescence: .35, iridescenceIOR: 1.3, envMapIntensity: 1.3, specularIntensity: 1,
    }));
    const h = halo(col, r * 3.4, .5); h.position.z = -.35;
    const inner = new THREE.Group(); b.add(h, inner, glass);
    b.userData = { th: i / MATS.length * Math.PI * 2, R: 2.3 + [0, .12, -.05, .1, -.08][i], s: 1, inner, halo: h, r };
    wheel.add(b);
    (k === 'SAND' ? Promise.resolve(sandBall()) : load(`assets/3d/${k.toLowerCase()}.glb`).then(o => {
      const bb = new THREE.Box3().setFromObject(o), s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      const w = new THREE.Group(); o.position.sub(c); w.add(o); w.scale.setScalar(r * 1.25 / Math.max(s.x, s.y, s.z)); return w;
    })).then(o => { if (k === 'SAND') o.scale.setScalar(r / .5); inner.add(o); });
    return b;
  });
  function sandBall() {
    const n = 1600, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(.3 * Math.cbrt(Math.random())); p.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: '#d2e23a', size: .04 }));
  }

  let phi = 0, sel = -1, sp = null;
  function spin() {
    if (sp) return;
    if (out) out.classList.remove('on');
    const i = Math.floor(Math.random() * MATS.length), per = PERS[Math.random() * PERS.length | 0], key = KEYS[Math.random() * KEYS.length | 0];
    const th = bubbles[i].userData.th, turn = Math.PI * 2;
    let to = -th; to += Math.ceil((phi + turn * 2.5 - to) / turn) * turn;      // forward, at least 2.5 turns, bubble i lands on top
    sp = { from: phi, to, t0: performance.now(), dur: 3.4, i, per, key };
    sel = -1;
    // the words fade out while it turns (see frame) and fade back in with the result
  }
  function finish() {
    const { i, per, key } = sp; sp = null; sel = i; orbU.uHit.value = 1;
    words(key, `${MATS[i][1]} · ${per[1]}`);
    if (out) {
      out.innerHTML = `<b>${MATS[i][0]}<small>${MATS[i][1]}</small></b><i>+</i><b>${per[0]}<small>${per[1]}</small></b><i>+</i><b>${key}</b>`;
      out.classList.add('on');
    }
  }

  /* ---------- switching modes ---------- */
  let mode = Math.max(0, [...document.querySelectorAll('.hm-card')].findIndex(c => c.classList.contains('is-on')));
  const anim = modes.map((g, i) => ({ s: i === mode ? 1 : 0, v: 0 }));
  modes[mode].visible = true;
  function setMode(i) {
    mode = i; stage.parentNode.dataset.mode = ['alone', 'together', 'random'][i];
    if (hint) hint.textContent = i === 2 ? '눌러서 룰렛 돌리기' : '눌러서 같이 놀기';
    if (i === 2) setTimeout(() => spin(), 350);
  }
  addEventListener('hm-mode', e => setMode(e.detail));
  setMode(mode);
  let poke = 0;
  stage.addEventListener('click', () => { if (mode === 2) spin(); else poke = 1; });

  window.HB = { crew, get solo() { return solo; }, get shovel() { return soloShovel; }, cam, THREE };
  /* ---------- frame ---------- */
  let mx = 0, my = 0, on = false, last = performance.now();
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  function size() { const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  addEventListener('resize', size); size();
  const ease = t => 1 - Math.pow(1 - t, 4);
  function frame(now) {
    if (!on) return; requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; const t = reduce ? 0 : now / 1000;
    // camera: high corner view of the sandbox, drifting with the mouse
    const az = Math.PI / 4 + mx * .18 + Math.sin(t * .3) * .04, el = .58 - my * .06, d = 12.2;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d + .6, Math.cos(az) * Math.cos(el) * d); cam.lookAt(0, .6, 0);
    // modes pop in / out (springy)
    modes.forEach((g, i) => {
      const a = anim[i], target = i === mode ? 1 : 0;
      a.v += ((target - a.s) * 170 - a.v * 17) * dt; a.s += a.v * dt;
      if (a.s < .002 && target === 0) { a.s = 0; a.v = 0; }
      g.visible = a.s > .002; g.scale.setScalar(Math.max(.001, a.s));
    });
    poke = Math.max(0, poke - dt * 1.6);
    // ALONE: digging — the character leans in and the shovel bites into the sand
    if (solo) {
      const dig = Math.max(0, Math.sin(t * 2.4)) ** 3 + poke * .8;
      solo.position.y = .8 + Math.abs(Math.sin(t * 2.4)) * .05; solo.rotation.z = -dig * .08;
      if (soloShovel) soloShovel.position.y = soloShovel.userData.y - dig * .12;
    }
    // TOGETHER: everyone bobs to their own beat, a poke makes them hop
    crew.forEach(g => { g.position.y = g.userData.y + Math.abs(Math.sin(t * 2 + g.userData.ph)) * .07 + poke * Math.abs(Math.sin(t * 9 + g.userData.ph)) * .25; });
    // RANDOM: face the camera; bubbles circle the orb, ease to a stop with the picked one on top
    wheel.quaternion.copy(cam.quaternion); wheel.position.set(0, .6 + Math.sin(t * 1.1) * .05, 0);
    if (sp) { const k = Math.min(1, (now - sp.t0) / 1000 / sp.dur); phi = sp.from + (sp.to - sp.from) * ease(k); if (k >= 1) finish(); }
    else if (mode === 2) phi += dt * .1;
    bubbles.forEach((b, i) => {
      const u = b.userData, a = u.th + phi;
      b.position.set(Math.sin(a) * u.R, Math.cos(a) * u.R + Math.sin(t * 1.3 + i) * .05, Math.sin(t * .9 + i) * .08);
      const tg = i === sel ? 1.28 : sel >= 0 ? .9 : 1;
      u.s += (tg - u.s) * Math.min(1, dt * 7); b.scale.setScalar(u.s);
      u.halo.material.opacity = i === sel ? .85 : .45;
      u.inner.rotation.y = t * .5 + i; u.inner.rotation.x = Math.sin(t * .6 + i) * .25;
    });
    label.material.opacity += ((sp ? 0 : 1) - label.material.opacity) * Math.min(1, dt * (sp ? 9 : 3.5));
    orbU.uT.value = t; orbU.uHit.value = Math.max(0, orbU.uHit.value - dt * 1.2);
    orb.scale.setScalar(1 + orbU.uHit.value * .06 + Math.sin(t * 1.7) * .012);
    renderer.render(scene, cam);
  }
  new IntersectionObserver(([e]) => {
    const was = on; on = e.isIntersecting;
    if (on && !was) { size(); last = performance.now(); requestAnimationFrame(frame); }
  }).observe(cv);
}
