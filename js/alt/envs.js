// Five brand universes. Each builder returns { group, accent, lights, update(t, dt, ptr) }.
// Every material is created through the helpers below so a single setOpacity() can fade a whole universe in and out.
// Lights are NOT created here (the scene owns a fixed set, so no shader recompiles): each env only describes how to drive them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const COL = (h) => new THREE.Color(h);
const END = '#include <colorspace_fragment>';
const VS_UV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

function shader(env, vs, fs, uniforms = {}, extra = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, ...uniforms }, transparent: true, depthWrite: false, ...extra });
  env.shaders.push(m); return m;
}
const std = (o) => { const m = new THREE.MeshStandardMaterial({ transparent: true, ...o }); m.userData.base = m.opacity; return m; };
const lineMat = (color, opacity = 1, additive = true) => { const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }); m.userData.base = opacity; return m; };

export function setOpacity(group, v) {
  group.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) { if (m.uniforms && m.uniforms.uOpacity) m.uniforms.uOpacity.value = v; else if (m.userData.base !== undefined) m.opacity = m.userData.base * v; }
  });
  group.visible = v > 0.003;
}
const newEnv = (accent) => ({ group: new THREE.Group(), shaders: [], accent, lights: { a: null, b: null }, update() {} });
function tick(env, t) { for (const s of env.shaders) s.uniforms.uTime.value = t; }

function backdrop(env, top, bot, glow, gp) {
  const m = shader(env, VS_UV, `uniform vec3 uTop,uBot,uGlow; uniform vec2 uGP; uniform float uOpacity; varying vec2 vUv;
    void main(){ vec3 c=mix(uBot,uTop,vUv.y); float g=smoothstep(.75,0.,distance(vUv*vec2(1.6,1.),uGP*vec2(1.6,1.))); c+=uGlow*g*.6;
      c*=.6+.4*smoothstep(1.15,.3,distance(vUv,vec2(.5))); gl_FragColor=vec4(c,uOpacity); ${END} }`,
    { uTop: { value: COL(top) }, uBot: { value: COL(bot) }, uGlow: { value: COL(glow) }, uGP: { value: new THREE.Vector2(...gp) } });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 180), m); mesh.position.z = -48; mesh.renderOrder = -10; mesh.frustumCulled = false; env.group.add(mesh);
}

// ============================================================================================ McKinsey
// Deep navy, electric-blue / cyan parallel ribbon lines that twist (width shrinks edge-on, widens face-on), as in the brief.
export function buildMcKinsey() {
  const env = newEnv('#2bd6ff'); const g = env.group;
  backdrop(env, 0x020716, 0x08205a, 0x0a3cff, [0.72, 0.45]);
  const S = 40, N = 320, geo = new THREE.BufferGeometry(), aT = new Float32Array(S * N), aK = new Float32Array(S * N), idx = [];
  for (let s = 0; s < S; s++) for (let i = 0; i < N; i++) { const v = s * N + i; aT[v] = i / (N - 1); aK[v] = (s / (S - 1)) * 2 - 1; if (i < N - 1) idx.push(v, v + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * N * 3), 3)); geo.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); geo.setAttribute('aK', new THREE.BufferAttribute(aK, 1)); geo.setIndex(idx);
  const vs = `uniform float uTime,uPhase,uY,uTwist; attribute float aT; attribute float aK; varying float vK; varying float vA;
    void main(){ float tw=aT*uTwist+uTime*.32+uPhase; float width=3.1+1.3*sin(aT*4.+uTime*.2+uPhase);
      vec3 c=vec3(mix(-22.,22.,aT), uY+3.2*sin(aT*3.1+uTime*.21+uPhase)+1.4*sin(aT*7.+uTime*.14), -11.+4.*sin(aT*2.+uPhase));
      float o=aK*width; vec3 p=c+vec3(0.,o*cos(tw),o*sin(tw)*1.7); vK=aK; vA=smoothstep(0.,.1,aT)*smoothstep(1.,.9,aT);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
  const fs = `uniform vec3 uC1,uC2; uniform float uOpacity; varying float vK; varying float vA;
    void main(){ vec3 c=mix(uC1,uC2,smoothstep(-1.,1.,vK)); float a=vA*(.22+.6*(1.-abs(vK)))*uOpacity; gl_FragColor=vec4(c,a); ${END} }`;
  [[0.0, 2.0, 7.0, 0x2a5cff, 0x25d9ff], [2.4, -2.6, 6.0, 0x1237c8, 0x7fe9ff], [4.6, 0.2, 8.2, 0x2bd6ff, 0xffffff]].forEach(([ph, y, tw, c1, c2], i) => {
    const m = shader(env, vs, fs, { uPhase: { value: ph }, uY: { value: y }, uTwist: { value: tw }, uC1: { value: COL(c1) }, uC2: { value: COL(c2) } }, { blending: THREE.AdditiveBlending });
    const l = new THREE.LineSegments(geo, m); l.frustumCulled = false; l.renderOrder = -5 + i; g.add(l);
  });
  env.update = (t) => { tick(env, t); env.lights.a = { color: 0x2bd6ff, intensity: 90, x: 5 + Math.sin(t * 0.4) * 3, y: 2, z: 2 }; env.lights.b = { color: 0x2a5cff, intensity: 60, x: -6, y: -3, z: 3 }; };
  return env;
}

// ============================================================================================ Maersk
// Ocean blue, white flowing wave contours, dashed maritime routes, a compass / navigation rose and a bobbing container ship.
export function buildMaersk() {
  const env = newEnv('#7fd4f0'); const g = env.group;
  backdrop(env, 0x7fd0ee, 0x0a5a8c, 0xffffff, [0.5, 0.78]);
  const wave = `float hgt(vec2 p,float t){ return sin(p.x*.33+t*.8)*.5+sin(p.y*.5-t*.6+p.x*.2)*.35+sin((p.x+p.y)*.8+t*1.3)*.15; }`;
  const wm = shader(env, `uniform float uTime; varying float vH; varying vec2 vUv; ${wave}
      void main(){ vUv=uv; vec3 p=position; float h=hgt(p.xy,uTime); p.z+=h*1.1; vH=h; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    `uniform float uOpacity; uniform float uTime; varying float vH; varying vec2 vUv;
      void main(){ float f=vH*5.5+uTime*.15; float d=abs(fract(f)-.5)/max(fwidth(f),1e-4); float line=1.-min(d,1.);
        vec3 deep=vec3(.02,.2,.42), mid=vec3(.06,.42,.68); vec3 c=mix(deep,mid,vH*.5+.5); c=mix(c,vec3(.55,.8,.95),smoothstep(.55,1.,vH));
        c+=vec3(1.)*line*.7; float fade=smoothstep(1.,.55,vUv.y); gl_FragColor=vec4(c,uOpacity*(.25+.75*fade)); ${END} }`);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(150, 80, 220, 120), wm); sea.rotation.x = -1.22; sea.position.set(0, -9, -16); sea.frustumCulled = false; g.add(sea);

  // maritime routes (dashed, flowing) + port nodes
  const dashVS = `attribute float aD; varying float vD; void main(){ vD=aD; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  const dashFS = `uniform float uTime,uOpacity; varying float vD; void main(){ float d=fract((vD-uTime*1.4)/1.1); if(d>.55) discard; gl_FragColor=vec4(1.,1.,1.,.85*uOpacity); ${END} }`;
  const ports = [[-12, 1.5], [-5, 5.2], [2, 2.6], [9, 6], [14, 0.8], [-9, -1.2]];
  const routes = [[0, 1], [1, 3], [0, 2], [2, 4], [3, 4], [5, 2]];
  routes.forEach(([a, b], i) => {
    const A = ports[a], B = ports[b], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + (i % 2 ? 2.4 : -2.2)];
    const pts = new THREE.QuadraticBezierCurve3(new THREE.Vector3(A[0], A[1], -7), new THREE.Vector3(mid[0], mid[1], -7), new THREE.Vector3(B[0], B[1], -7)).getPoints(90);
    const geo = new THREE.BufferGeometry().setFromPoints(pts), d = new Float32Array(pts.length); let acc = 0;
    pts.forEach((p, k) => { if (k) acc += p.distanceTo(pts[k - 1]); d[k] = acc; }); geo.setAttribute('aD', new THREE.BufferAttribute(d, 1));
    const l = new THREE.Line(geo, shader(env, dashVS, dashFS)); l.frustumCulled = false; g.add(l);
  });
  const nodeMat = std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.4 });
  const ringMat = lineMat(0xffffff, 0.8, false);
  const ringGeo = new THREE.RingGeometry(0.34, 0.38, 40);
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }); ringM.userData.base = 0.7;
  ports.forEach(([x, y]) => { const n = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), nodeMat); n.position.set(x, y, -7); const r = new THREE.Mesh(ringGeo, ringM); r.position.set(x, y, -7); g.add(n, r); });

  // navigation rose: concentric circles, ticks, rotating needle
  const rose = new THREE.Group(); rose.position.set(9.5, 1.2, -9); g.add(rose);
  [3.2, 4.2, 5.4].forEach((r, i) => { const c = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.03, 128), ringM); rose.add(c); });
  const tp = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, r0 = 5.4, r1 = i % 6 === 0 ? 6.2 : 5.75; tp.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); rose.add(new THREE.LineSegments(tg, ringMat));
  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.28, 4.6, 4), std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.3 })); rose.add(needle);

  // container ship
  const ship = new THREE.Group(); ship.position.set(-6.5, -2.6, -5); ship.scale.setScalar(0.9); g.add(ship);
  const hullM = std({ color: 0x0b2d52, roughness: 0.5, metalness: 0.3 }), redM = std({ color: 0xe8e8ea, roughness: 0.6 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(7, 0.8, 1.5), hullM); ship.add(hull);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.02, 0.18, 1.52), redM); stripe.position.y = 0.2; ship.add(stripe);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.8, 3), hullM); bow.rotation.y = Math.PI / 2; bow.position.set(3.9, 0, 0); ship.add(bow);
  const palette = [0x42b0d5, 0xffffff, 0x1d6d8d, 0xa9dff0, 0x2a8fb5]; const cm = std({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
  const boxes = []; for (let x = 0; x < 9; x++) for (let z = 0; z < 3; z++) for (let y = 0; y < 1 + ((x + z) % 3); y++) boxes.push([x, y, z]);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.38, 0.42), cm, boxes.length); const mtx = new THREE.Matrix4();
  boxes.forEach(([x, y, z], i) => { mtx.makeTranslation(-3 + x * 0.66, 0.6 + y * 0.4, (z - 1) * 0.46); inst.setMatrixAt(i, mtx); inst.setColorAt(i, COL(palette[(x * 3 + z + y) % palette.length])); }); ship.add(inst);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 1.3), redM); bridge.position.set(-3.4, 0.95, 0); ship.add(bridge);

  env.update = (t) => {
    tick(env, t); rose.rotation.z = -t * 0.03; needle.rotation.z = Math.sin(t * 0.5) * 0.7 - 1.0;
    ship.position.y = -2.6 + Math.sin(t * 0.9) * 0.14; ship.rotation.z = Math.sin(t * 0.7) * 0.03; ship.rotation.x = Math.sin(t * 0.5) * 0.02; ship.position.x = -6.5 + Math.sin(t * 0.12) * 0.6;
    env.lights.a = { color: 0xcfeeff, intensity: 70, x: -4, y: 6, z: 4 }; env.lights.b = { color: 0x2a8fb5, intensity: 40, x: 7, y: -2, z: 2 };
  };
  return env;
}

// ============================================================================================ Accenture
// Dark purple, violet light, angular geometry built from the greater-than chevron.
export function buildAccenture() {
  const env = newEnv('#c58bff'); const g = env.group;
  backdrop(env, 0x12001f, 0x2a0050, 0x8a1cff, [0.7, 0.5]);
  const sh = new THREE.Shape(); [[-1, 1.2], [-0.45, 1.2], [1, 0], [-0.45, -1.2], [-1, -1.2], [0.45, 0]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 }); geo.translate(0, 0, -0.25);
  const edges = new THREE.EdgesGeometry(geo, 20);
  const mats = [std({ color: 0x7a1fff, metalness: 0.45, roughness: 0.3, emissive: 0x2a0066, emissiveIntensity: 0.6 }), std({ color: 0xa100ff, metalness: 0.3, roughness: 0.35, emissive: 0x4a0090, emissiveIntensity: 0.5 }), std({ color: 0x4b12a8, metalness: 0.6, roughness: 0.25, emissive: 0x1a0044, emissiveIntensity: 0.5 })];
  const items = [];
  const place = [[6.5, 1.2, -9, 3.4], [2.2, -3.4, -6, 1.5], [10.5, -3.2, -12, 2.6], [-7.5, 3.2, -14, 3.8], [13, 5, -15, 2.2], [-3.5, -5.2, -9, 1.7], [0.5, 4.8, -11, 1.4], [-11, -1.5, -16, 2.8], [7.5, 6.5, -18, 4.6]];
  place.forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(geo, mats[i % 3]); const e = new THREE.LineSegments(edges, lineMat(0xd9a8ff, 0.9)); const grp = new THREE.Group(); grp.add(m, e); grp.position.set(x, y, z); grp.scale.setScalar(s);
    grp.userData = { bx: x, by: y, sp: 0.15 + (i % 4) * 0.07, ph: i * 1.3 }; g.add(grp); items.push(grp);
  });
  const big = new THREE.LineSegments(edges, lineMat(0x9a4dff, 0.35)); big.scale.setScalar(11); big.position.set(5, 0, -22); g.add(big);
  const shardM = std({ color: 0x5d1bb8, flatShading: true, metalness: 0.5, roughness: 0.3, emissive: 0x240052, emissiveIntensity: 0.5 }), shardG = new THREE.IcosahedronGeometry(1, 0), shards = [];
  for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(shardG, shardM), k = 0.18 + ((i * 37) % 10) / 24; s.scale.set(k, k * 1.6, k); s.position.set(-12 + ((i * 53) % 29), -6 + ((i * 31) % 13), -4 - ((i * 17) % 12)); s.userData = { r: 0.2 + (i % 5) * 0.12, y0: s.position.y }; g.add(s); shards.push(s); }
  env.update = (t) => {
    tick(env, t);
    items.forEach((o) => { const u = o.userData; o.rotation.y = Math.sin(t * u.sp + u.ph) * 0.7; o.rotation.x = Math.sin(t * u.sp * 0.7 + u.ph) * 0.18; o.position.y = u.by + Math.sin(t * 0.4 + u.ph) * 0.35; });
    shards.forEach((s) => { s.rotation.x += 0.004 * s.userData.r * 5; s.rotation.y += 0.006 * s.userData.r * 5; s.position.y = s.userData.y0 + Math.sin(t * 0.5 + s.userData.r * 9) * 0.3; });
    big.rotation.y = Math.sin(t * 0.1) * 0.35;
    env.lights.a = { color: 0xa100ff, intensity: 130, x: 6 + Math.sin(t * 0.5) * 4, y: 2 + Math.cos(t * 0.4) * 2, z: 1 }; env.lights.b = { color: 0xff5ad9, intensity: 50, x: -5, y: -3, z: 3 };
  };
  return env;
}

// ============================================================================================ Viasat
// Deep blue, cyan orbital curves, a wire globe, satellites with panels / dish, signal pulses. The existing aircraft GLB flies through
// (in-flight connectivity). The GLB is loaded lazily, only the first time Viasat is opened.
export function buildViasat() {
  const env = newEnv('#35e0ff'); const g = env.group;
  backdrop(env, 0x020a22, 0x0a2a78, 0x1488ff, [0.75, 0.35]);
  const rnd = (i, k) => Math.abs((Math.sin(i * k) * 43758.5453) % 1);
  const stars = new Float32Array(900); for (let i = 0; i < 300; i++) { stars[i * 3] = (rnd(i, 12.9898) - 0.5) * 50; stars[i * 3 + 1] = (rnd(i, 78.233) - 0.5) * 28; stars[i * 3 + 2] = -30 - rnd(i, 3.1) * 6; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(stars, 3)); const sm = new THREE.PointsMaterial({ color: 0xbfe9ff, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false }); sm.userData.base = 0.8; g.add(new THREE.Points(sg, sm));
  const globe = new THREE.Group(); globe.position.set(7.5, -6.2, -12); g.add(globe);
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(7, 48, 32), std({ color: 0x06204f, roughness: 0.8, metalness: 0.1, emissive: 0x031433, emissiveIntensity: 0.8 })));
  const wf = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(7.04, 28, 18)), lineMat(0x35e0ff, 0.22)); globe.add(wf);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(7.9, 48, 32), shader(env, 'varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    'uniform float uOpacity; varying vec3 vN; void main(){ float f=pow(max(0.,.62-dot(vN,vec3(0.,0.,1.))),2.2); gl_FragColor=vec4(.2,.75,1.,f*1.6*uOpacity); ' + END + ' }', {}, { side: THREE.BackSide, blending: THREE.AdditiveBlending })); globe.add(atmo);

  const orbits = [], sats = [];
  const satModel = () => {
    const s = new THREE.Group(), gold = std({ color: 0xd9b45a, metalness: 0.9, roughness: 0.3 }), panel = std({ color: 0x1b4fd8, metalness: 0.6, roughness: 0.25, emissive: 0x0a2a88, emissiveIntensity: 0.6 }), white = std({ color: 0xe9eef6, metalness: 0.5, roughness: 0.3 });
    s.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), gold));
    [-1, 1].forEach((k) => { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), white); arm.rotation.z = Math.PI / 2; arm.position.x = k * 0.5; const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.7), panel); p.position.x = k * 1.35; s.add(arm, p); });
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), white); dish.rotation.x = Math.PI / 2; dish.position.z = 0.45; s.add(dish);
    return s;
  };
  [[9.5, 0.4, 0.2, 0.28, 0.0], [12.5, 1.0, -0.5, 0.2, 2.1], [15, 0.2, 0.9, 0.15, 4.0], [11, 1.4, 0.5, 0.22, 5.2]].forEach(([R, tilt, rot, sp, ph], i) => {
    const pts = []; for (let k = 0; k <= 160; k++) { const a = (k / 160) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R * 0.38, 0)); }
    const o = new THREE.Group(); o.rotation.set(tilt * 0.6, rot, tilt * 0.3); o.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0x35e0ff, 0.65))); globe.add(o); orbits.push(o);
    if (i < 3) { const s = satModel(); s.scale.setScalar(0.85); o.add(s); sats.push({ s, R, sp, ph }); }
  });
  // signal beams from the satellites down to the globe: pulses travelling along each beam
  const beamVS = 'attribute float aD; varying float vD; void main(){ vD=aD; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  const beamFS = 'uniform float uTime,uOpacity; varying float vD; void main(){ float p=fract(vD*2.-uTime*.6); gl_FragColor=vec4(.2,.9,1.,uOpacity*smoothstep(.0,.3,p)*(1.-smoothstep(.3,.5,p))); ' + END + ' }';
  const beams = sats.map(() => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); geo.setAttribute('aD', new THREE.BufferAttribute(new Float32Array([0, 1]), 1)); const l = new THREE.Line(geo, shader(env, beamVS, beamFS)); l.frustumCulled = false; g.add(l); return l; });

  // the supplied aircraft GLB, scaled down, flying a loop in front of the globe
  const plane = new THREE.Group(); plane.visible = false; g.add(plane); let planeLoaded = false;
  env.onShow = () => {
    if (planeLoaded) return; planeLoaded = true;
    new GLTFLoader().load('./assets/models/aircraft.glb', (gltf) => {
      const m = gltf.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      m.position.sub(c); const holder = new THREE.Group(); holder.add(m); holder.scale.setScalar(2.2 / Math.max(size.x, size.z));
      m.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((mm) => { mm.transparent = true; mm.userData.base = mm.opacity ?? 1; }); } });
      plane.add(holder); plane.visible = true;
    }, undefined, (e) => console.warn('Aircraft GLB unavailable for the Viasat scene:', e));
  };
  const _w = new THREE.Vector3(), _g = new THREE.Vector3();
  env.update = (t) => {
    tick(env, t); globe.rotation.y = t * 0.025; wf.rotation.y = t * 0.01;
    sats.forEach(({ s, R, sp, ph }, i) => { const a = t * sp + ph; s.position.set(Math.cos(a) * R, Math.sin(a) * R * 0.38, 0); s.rotation.z = a + Math.PI / 2; s.updateWorldMatrix(true, false); s.getWorldPosition(_w); g.worldToLocal(_w);
      _g.copy(_w).sub(globe.position).normalize().multiplyScalar(7.05).add(globe.position); const pa = beams[i].geometry.attributes.position; pa.setXYZ(0, _w.x, _w.y, _w.z); pa.setXYZ(1, _g.x, _g.y, _g.z); pa.needsUpdate = true; });
    if (plane.visible) { const a = t * 0.16, rx = 5.5, rz = 3; plane.position.set(-1 + Math.cos(a) * rx, 2.6 + Math.sin(a * 2) * 0.3, -5 + Math.sin(a) * rz);
      const vx = -Math.sin(a) * rx, vz = Math.cos(a) * rz; plane.rotation.set(0, Math.atan2(vz, -vx), 0); plane.rotateX(0.25 * Math.sin(a * 2)); }
    env.lights.a = { color: 0x35e0ff, intensity: 80, x: 4, y: 4, z: 1 }; env.lights.b = { color: 0x2a5cff, intensity: 50, x: -6, y: -2, z: 3 };
  };
  return env;
}

// ============================================================================================ Garrett
// Graphite black, signature red, metallic silver: a spinning compressor wheel + counter-rotating turbine and helical airflow trails.
export function buildGarrett() {
  const env = newEnv('#ff3b2f'); const g = env.group;
  backdrop(env, 0x050506, 0x1a1a1f, 0xe5231a, [0.18, 0.12]);
  const silver = std({ color: 0xc9ced6, metalness: 1, roughness: 0.22, envMapIntensity: 1.5 }), dark = std({ color: 0x25262b, metalness: 0.9, roughness: 0.35, envMapIntensity: 1.2 }), red = std({ color: 0xe5231a, metalness: 0.5, roughness: 0.3, emissive: 0xe5231a, emissiveIntensity: 0.7 });
  const rig = new THREE.Group(); rig.position.set(5.2, -0.2, -5); rig.rotation.set(0.35, -0.55, 0); rig.scale.setScalar(1.15); g.add(rig);
  const wheel = new THREE.Group(); rig.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.7, 0.9, 40), silver); hub.rotation.x = Math.PI / 2; wheel.add(hub);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), red); cap.rotation.x = Math.PI / 2; cap.position.z = 0.45; wheel.add(cap);
  const bladeG = new THREE.BoxGeometry(1.75, 0.62, 0.035); bladeG.translate(1.15, 0, 0);
  for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(bladeG, silver), a = (i / 13) * Math.PI * 2; const holder = new THREE.Group(); b.rotation.x = 0.7; b.position.z = 0.05; holder.add(b); holder.rotation.z = a; holder.position.z = 0.1 - i * 0.004; wheel.add(holder); }
  const turb = new THREE.Group(); turb.position.z = -1.5; rig.add(turb);
  const th = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 32), dark); th.rotation.x = Math.PI / 2; turb.add(th);
  const tbG = new THREE.BoxGeometry(1.35, 0.4, 0.05); tbG.translate(0.95, 0, 0);
  for (let i = 0; i < 15; i++) { const h = new THREE.Group(), b = new THREE.Mesh(tbG, dark); b.rotation.x = -0.6; h.add(b); h.rotation.z = (i / 15) * Math.PI * 2; turb.add(h); const tip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.06), red); tip.position.set(1.62, 0, 0); h.add(tip); }
  rig.add(new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.1, 16, 96), dark));
  const redRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.04, 12, 128), red); rig.add(redRing);
  const volute = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.5, 24, 96, Math.PI * 1.55), dark); volute.position.z = -0.6; rig.add(volute);
  const gauge = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.025, 8, 160, Math.PI * 1.2), red); gauge.position.z = -0.2; rig.add(gauge);

  // airflow trails: each streak is a short segment sliding along a helix around the axis; length fades towards the tail
  const N = 260, pos = new Float32Array(N * 6), seed = new Float32Array(N * 2), end = new Float32Array(N * 2), kind = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const s = (Math.sin(i * 91.7) * 0.5 + 0.5), r = 0.8 + ((i * 29) % 100) / 100 * 2.2; for (let k = 0; k < 2; k++) { seed[i * 2 + k] = s + r * 0.37; end[i * 2 + k] = k; kind[i * 2 + k] = r; } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); fg.setAttribute('aS', new THREE.BufferAttribute(seed, 1)); fg.setAttribute('aE', new THREE.BufferAttribute(end, 1)); fg.setAttribute('aR', new THREE.BufferAttribute(kind, 1));
  const flow = new THREE.LineSegments(fg, shader(env, `uniform float uTime; attribute float aS; attribute float aE; attribute float aR; varying float vA; varying float vR;
      void main(){ float s=fract(aS+uTime*(.07+aR*.03)-aE*.045); float ang=aR*6.1+s*(5.5+aR); float r=aR*(1.15-.5*s*s);
        vec3 p=vec3(mix(-9.,9.,s), r*cos(ang), r*sin(ang)); vA=(1.-aE)*sin(3.14159*s); vR=aR; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    `uniform float uOpacity; varying float vA; varying float vR; void main(){ vec3 c=mix(vec3(.85,.88,.95),vec3(1.,.2,.14),step(2.1,vR)); gl_FragColor=vec4(c,vA*uOpacity*.8); ${END} }`, {}, { blending: THREE.AdditiveBlending }));
  flow.frustumCulled = false; flow.rotation.y = Math.PI / 2;   // helix runs along +x in the shader; rotate it onto the wheel axis (air enters at the inlet, flows away)
  const flowG = new THREE.Group(); flowG.position.copy(rig.position); flowG.rotation.copy(rig.rotation); flowG.scale.copy(rig.scale); flowG.add(flow); g.add(flowG);
  // heat-haze streaks on the floor
  const floorM = shader(env, VS_UV, `uniform float uTime,uOpacity; varying vec2 vUv; void main(){ float l=smoothstep(.02,0.,abs(fract(vUv.x*26.+uTime*.1)-.5)-.47)*smoothstep(.0,.6,vUv.y)*(1.-vUv.y); gl_FragColor=vec4(1.,.2,.12,l*.25*uOpacity); ${END} }`, {}, { blending: THREE.AdditiveBlending });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), floorM); floor.rotation.x = -1.35; floor.position.set(0, -8, -12); g.add(floor);
  env.update = (t, dt) => {
    tick(env, t); const spin = 9 + Math.sin(t * 0.3) * 2; wheel.rotation.z -= spin * dt; turb.rotation.z += spin * 0.7 * dt; redRing.rotation.z = t * 0.2; gauge.rotation.z = -t * 0.35;
    env.lights.a = { color: 0xff3b2f, intensity: 120, x: 2.5, y: 2.5, z: 1.5 + Math.sin(t) * 0.5 }; env.lights.b = { color: 0xdfe6f2, intensity: 70, x: 9, y: 5, z: 2 };
  };
  return env;
}

export const ENV_BUILDERS = { mckinsey: buildMcKinsey, maersk: buildMaersk, accenture: buildAccenture, viasat: buildViasat, garrett: buildGarrett };
