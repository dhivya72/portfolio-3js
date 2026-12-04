// Chapter-1 hero, drawn in the SAME THREE scene as the aircraft:
//   * Full-colour portrait cutout (assets/portrait/pawan-cutout.png) sitting in front of the giant name; it tilts slightly with the cursor.
//   * Nothing orbits the portrait. The portal card only appears once you scroll, and is driven toward the camera to open the flight map.
import * as THREE from 'three';
import * as C from './choreo.js';
import { RIBBON } from './data.js';

const CREAM = new THREE.Vector3(248 / 255, 231 / 255, 206 / 255);
const BEIGE_A = new THREE.Vector3(0xf1 / 255, 0xe9 / 255, 0xd9 / 255), BEIGE_B = new THREE.Vector3(0xdc / 255, 0xcd / 255, 0xb0 / 255);
const MAROON = '#3a0b04', YELLOW = '#f2b01e', CREAM_CSS = '#f8e7ce';
const SERIF = '"Instrument Serif", "Cormorant Garamond", Georgia, serif', MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

// ---------------------------------------------------------------------------------------------
// Canvas artwork for the portal card
// ---------------------------------------------------------------------------------------------
function wrapLines(x, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
const setSpacing = (x, px) => { if ('letterSpacing' in x) x.letterSpacing = px + 'px'; };

function dotField(x, W, H, seed, alpha) {
  const gap = 26;
  for (let yy = gap / 2; yy < H; yy += gap) for (let xx = gap / 2; xx < W; xx += gap) {
    const u = xx / W, v = yy / H;
    const f = Math.max(0, u * 1.05 + v * 0.25 - 0.55) / 0.7;
    const wave = 0.5 + 0.5 * Math.sin(u * 9 + v * 6 + seed * 1.7);
    const r = gap * 0.5 * Math.min(1, f * 1.5 * (0.5 + 0.5 * wave));
    if (r > 0.9) { x.fillStyle = `rgba(248,231,206,${alpha})`; x.beginPath(); x.arc(xx, yy, r, 0, 6.2832); x.fill(); }
  }
}

function cardCanvas(def, W = 1024, H = 640) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const P = 56;
  x.fillStyle = MAROON; x.fillRect(0, 0, W, H);
  if (def.portal) {
    const g = x.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 420);
    g.addColorStop(0, 'rgba(242,176,30,0.55)'); g.addColorStop(0.55, 'rgba(155,27,8,0.35)'); g.addColorStop(1, 'rgba(58,11,4,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let r = 0; r < 5; r++) {
      x.strokeStyle = `rgba(248,231,206,${0.9 - r * 0.17})`; x.lineWidth = r === 0 ? 7 : 3;
      x.beginPath(); x.ellipse(W / 2, H / 2, 300 - r * 34, 178 - r * 20, 0, 0, 6.2832); x.stroke();
    }
    x.fillStyle = '#120301'; x.beginPath(); x.ellipse(W / 2, H / 2, 150, 78, 0, 0, 6.2832); x.fill();
    x.fillStyle = YELLOW; x.fillRect(P, H - P - 20, 20, 20);
    x.fillStyle = CREAM_CSS; x.font = `500 28px ${MONO}`; setSpacing(x, 2); x.textBaseline = 'alphabetic';
    x.fillText('Career in flight', P + 36, H - P);
  } else {
    dotField(x, W, H, def.seed, 0.2);
    x.fillStyle = YELLOW; x.fillRect(P, P, 20, 20);
    x.fillStyle = 'rgba(248,231,206,0.78)'; x.font = `500 26px ${MONO}`; setSpacing(x, 2); x.textBaseline = 'middle';
    x.fillText(def.kind, P + 36, P + 10);
    x.textBaseline = 'alphabetic';
    x.fillStyle = 'rgba(248,231,206,0.8)'; x.font = `400 29px ${MONO}`; setSpacing(x, 0.5);
    let subSize = 29; while (x.measureText(def.sub).width > W - 2 * P && subSize > 18) { subSize -= 1; x.font = `400 ${subSize}px ${MONO}`; }
    x.fillText(def.sub, P, H - P);
    let fs = 128, lines;
    for (; fs > 56; fs -= 4) { x.font = `400 ${fs}px ${SERIF}`; setSpacing(x, -fs * 0.012); lines = wrapLines(x, def.title, W - 2 * P); if (lines.length <= 3 && lines.every((l) => x.measureText(l).width <= W - 2 * P)) break; }
    x.fillStyle = CREAM_CSS;
    const lh = fs * 0.98, base = H - P - 62;
    lines.forEach((l, i) => x.fillText(l, P - 3, base - (lines.length - 1 - i) * lh));
  }
  x.strokeStyle = 'rgba(248,231,206,0.32)'; x.lineWidth = 3; x.strokeRect(4, 4, W - 8, H - 8);
  return c;
}

const canvasTex = (c, aniso = 8) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
};

// ---------------------------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------------------------
const PORTRAIT_VS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const PORTRAIT_FS = /* glsl */`
uniform sampler2D src;      // RGBA cutout (alpha = silhouette)
uniform float time, life, dissolve;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y);
}
void main(){
  vec4 s = texture2D(src, vUv);
  if (s.a < 0.04) discard;
  float n = vnoise(vUv * 9.0 + time * 0.05);
  float rev = smoothstep(0.0, 1.0, life * 1.4 - (1.0 - vUv.y) * 0.35 - n * 0.15);   // reveals from the bottom up
  float disOut = 1.0 - smoothstep(0.0, 0.45, dissolve - n * 0.25);                  // dissolves when you scroll on
  float alpha = s.a * rev * disOut;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(s.rgb, alpha);
}`;

const CARD_VS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const CARD_FS = /* glsl */`
uniform sampler2D map;
uniform float aspect, radius, time, phase, fade, wipe;
uniform vec3 cream, beigeA, beigeB;
varying vec2 vUv;
void main(){
  vec2 q = (abs(vUv - .5) - .5) * vec2(aspect, 1.) + radius;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
  float px = fwidth(d);
  float a = (1. - smoothstep(-px, px, d)) * fade;
  if (a < .01) discard;
  vec2 uv = vUv; if (!gl_FrontFacing) uv.x = 1. - uv.x;
  vec3 c = texture2D(map, uv).rgb;
  float band = exp(-pow((fract(uv.x * .8 + uv.y * .3 - time * .07 + phase) - .5) * 7., 2.));
  c += cream * band * .055;
  c = mix(c, cream, smoothstep(-.012 - px, -.012, d) * .3);
  if (wipe > 0.) {
    float dd = length((vUv - .5) * vec2(aspect, 1.));
    float iris = 1. - smoothstep(wipe * 1.5 - .06, wipe * 1.5, dd);
    c = mix(c, mix(beigeA, beigeB, smoothstep(0., 1.2, length(vUv - .5) * 1.4)), iris);
  }
  gl_FragColor = vec4(c, a);
}`;

// ---------------------------------------------------------------------------------------------
const CNX = 24, CNY = 3;
const _Y = new THREE.Vector3(0, 1, 0), _t = new THREE.Vector3(), _up = new THREE.Vector3(), _v = new THREE.Vector3();

export class HeroLayer {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera; this.vm = null; this.ready = false; this.visible = true;
    this.group = new THREE.Group(); scene.add(this.group);
  }

  async init() {
    try { await Promise.all([document.fonts.load(`400 100px "Instrument Serif"`), document.fonts.load(`800 100px "Inter Tight"`), document.fonts.load(`500 30px "IBM Plex Mono"`)]); } catch (e) {}
    const src = await new Promise((res, rej) => new THREE.TextureLoader().load('./assets/portrait/pawan-cutout.png', res, undefined, rej));
    src.colorSpace = THREE.NoColorSpace; src.minFilter = THREE.LinearMipmapLinearFilter; src.anisotropy = 8;
    this._buildPortrait(src); this._buildRing();
    this.ready = true;
  }

  _buildPortrait(src) {
    this.pMat = new THREE.ShaderMaterial({
      vertexShader: PORTRAIT_VS, fragmentShader: PORTRAIT_FS, transparent: true, alphaToCoverage: true,
      uniforms: { src: { value: src }, time: { value: 0 }, life: { value: 0 }, dissolve: { value: 0 } },
    });
    this.pMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.pMat);
    this.pRig = new THREE.Group(); this.pRig.add(this.pMesh); this.group.add(this.pRig);
  }

  _buildRing() {
    // The decorative ribbon is gone: only the portal card (RIBBON[0]) is kept, because the scroll transition into the flight map is driven by it.
    this.cards = RIBBON.filter((d) => d.portal).map((def, i) => {
      const geo = new THREE.PlaneGeometry(1, 1, CNX, CNY);
      const tex = canvasTex(cardCanvas(def));
      const mat = new THREE.ShaderMaterial({
        vertexShader: CARD_VS, fragmentShader: CARD_FS, side: THREE.DoubleSide, alphaToCoverage: true,
        uniforms: { map: { value: tex }, aspect: { value: 1.6 }, radius: { value: 0.026 }, time: { value: 0 }, phase: { value: i * 0.37 }, fade: { value: 0 }, wipe: { value: 0 }, cream: { value: CREAM }, beigeA: { value: BEIGE_A }, beigeB: { value: BEIGE_B } },
      });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; this.group.add(mesh);
      return { i, def, geo, mat, mesh };
    });
  }

  layout(vm) {
    this.vm = vm; if (!this.ready) return;
    const p = vm.portrait;
    // Frame the cutout slightly lower so the giant name behind the shoulders stays clear (reference screenshot)
    const sc = vm.aspect >= 1 ? 0.78 : 0.72;
    const h = p.h * sc, w = p.w * sc;
    const z = p.z, Hv = C.visH(vm, z);
    const bottom = C.axisY(vm, z) - Hv / 2 - 0.03 * h;
    this.pRig.position.set(p.x, bottom + h / 2, z);
    this.pRig.quaternion.copy(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.camera.position, this.pRig.position, _Y)));
    this.pMesh.scale.set(w, h, 1);

    const cam = this.camera; cam.updateMatrixWorld(true);
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const dist = vm.D * 0.5;
    this.flat = { c: cam.position.clone().addScaledVector(dir, dist), right, up, w2: dist * vm.tanH * vm.aspect * 1.12, h2: dist * vm.tanH * 1.12 };
  }

  update(S, vm, t, dt, intro, par) {
    if (!this.ready) return;
    if (vm !== this.vm) this.layout(vm);
    const eIntro = C.smooth(intro), dissolve = C.smooth(S.approach * 1.15), life = eIntro * (1 - dissolve);
    const pu = this.pMat.uniforms;
    pu.time.value = t; pu.life.value = life; pu.dissolve.value = dissolve;
    this.pMesh.visible = life > 0.001;
    this.pMesh.rotation.set(-par.y * 0.04, par.x * 0.06, 0);

    const ring = vm.ring, a = C.ringA(ring, S, intro, par.x), fl = C.clamp(S.approach * 1.7), k = S.approach;
    const scrollVis = C.smooth(C.clamp(k / 0.1)); // nothing orbits the portrait: the portal card only appears once the scroll transition starts
    for (const card of this.cards) this._poseCard(card, vm, a, t, intro, fl, k, scrollVis);
  }

  _poseCard(card, vm, a, t, intro, fl, k, scrollVis) {
    const ring = vm.ring, i = card.i, pos = card.geo.attributes.position, sC = a - i * ring.step, cw = ring.cardW, ch = ring.cardH;
    const u = card.mat.uniforms, f = this.flat, portal = i === 0;
    const c = ring.at(sC).p;
    let fade = C.smooth(C.clamp(intro * 1.5 - i * 0.08)) * scrollVis, out = new THREE.Vector3();
    if (portal) fade *= 1 - C.smooth(C.clamp((k - 0.9) / 0.1));
    if (!portal) { fade *= 1 - fl; out.set(c[0], 0, c[2] - ring.zc).normalize().multiplyScalar(fl * 6); }
    const bob = portal ? 0 : Math.sin(t * 0.8 + i * 1.3) * 0.06;
    u.fade.value = fade; u.time.value = t;
    u.wipe.value = portal ? C.smooth(C.clamp((k - 0.12) / 0.78)) : 0;
    u.aspect.value = portal ? C.lerp(ring.cardW / ring.cardH, vm.aspect, k) : ring.cardW / ring.cardH;
    u.radius.value = portal ? 0.026 * (1 - k) : 0.026;
    card.mesh.visible = fade > 0.005;
    if (!card.mesh.visible) return;
    for (let iy = 0; iy <= CNY; iy++) for (let ix = 0; ix <= CNX; ix++) {
      const idx = iy * (CNX + 1) + ix, lu = ix / CNX - 0.5, lv = 0.5 - iy / CNY;
      const { p, t: tg } = ring.at(sC + lu * cw);
      _t.set(tg[0], tg[1], tg[2]); _up.copy(_Y).addScaledVector(_t, -_Y.dot(_t)).normalize();
      _v.set(p[0], p[1] + bob, p[2]).addScaledVector(_up, lv * ch);
      if (!portal) { _v.x = c[0] + (_v.x - c[0]) * (1 - fl) + out.x; _v.y = c[1] + (_v.y - c[1]) * (1 - fl); _v.z = c[2] + (_v.z - c[2]) * (1 - fl) + out.z; }
      else if (k > 0) {
        const fx = f.c.x + f.right.x * lu * 2 * f.w2 + f.up.x * lv * 2 * f.h2, fy = f.c.y + f.right.y * lu * 2 * f.w2 + f.up.y * lv * 2 * f.h2, fz = f.c.z + f.right.z * lu * 2 * f.w2 + f.up.z * lv * 2 * f.h2;
        _v.set(C.lerp(_v.x, fx, k), C.lerp(_v.y, fy, k), C.lerp(_v.z, fz, k));
      }
      pos.setXYZ(idx, _v.x, _v.y, _v.z);
    }
    pos.needsUpdate = true;
  }
}