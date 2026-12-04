// Centralised controllers for the alternative career view: cursor, camera, cards, detail UI.
// Transitions live in career-alt.js (they are the only thing allowed to tween poses, and only through the AltState machine).
import * as THREE from 'three';
import * as F from './fan.js';
import { BRANDS, makeCardTextures } from './brands.js';

// ------------------------------------------------------------------------------------------------ cursor
export class CursorController {
  constructor(el) {
    this.tx = 0; this.ty = 0;          // raw, normalised device coords (-1..1), used for raycasting
    this.x = 0; this.y = 0;            // damped
    this.vx = 0; this.vy = 0;          // damped velocity (NDC / s)
    this.rvx = 0; this.rvy = 0;        // raw velocity, decays when the pointer rests
    this.inside = false; this._t = 0; this._has = false;
    const ndc = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)]; };
    el.addEventListener('pointermove', (e) => {
      const [nx, ny] = ndc(e), dt = Math.max(0.008, (e.timeStamp - this._t) / 1000);
      if (this._has) { this.rvx = F.clamp((nx - this.tx) / dt, -8, 8); this.rvy = F.clamp((ny - this.ty) / dt, -8, 8); }
      this._t = e.timeStamp; this._has = true; this.tx = nx; this.ty = ny; this.inside = true;
    }, { passive: true });
    el.addEventListener('pointerdown', (e) => { [this.tx, this.ty] = ndc(e); this.inside = true; }, { passive: true });
    el.addEventListener('pointerleave', () => { this.inside = false; this.tx = this.ty = 0; this.rvx = this.rvy = 0; this._has = false; });
  }
  update(dt) {
    this.x = F.damp(this.x, this.tx, 9, dt); this.y = F.damp(this.y, this.ty, 9, dt);
    this.rvx = F.damp(this.rvx, 0, 5, dt); this.rvy = F.damp(this.rvy, 0, 5, dt);
    this.vx = F.damp(this.vx, this.rvx, 14, dt); this.vy = F.damp(this.vy, this.rvy, 14, dt);
  }
}

// ------------------------------------------------------------------------------------------------ camera
// `s` is the tweened (GSAP) camera state; cursor parallax is layered on top, damped.
export class CameraController {
  constructor(camera) { this.camera = camera; this.s = { x: 0, y: 0, z: F.CAM_Z, lx: 0, ly: 0 }; this.px = 0; this.py = 0; }
  reset() { Object.assign(this.s, { x: 0, y: 0, z: F.CAM_Z, lx: 0, ly: 0 }); }
  resize(aspect) { this.camera.aspect = aspect; this.camera.fov = F.FOV; this.camera.updateProjectionMatrix(); }
  update(dt, cursor, amount) {
    this.px = F.damp(this.px, cursor.x * amount, 4, dt); this.py = F.damp(this.py, cursor.y * amount, 4, dt);
    const { s, camera } = this;
    camera.position.set(s.x + this.px, s.y + this.py * 0.6, s.z);
    camera.lookAt(s.lx + this.px * 0.15, s.ly + this.py * 0.1, 0);
    camera.updateMatrixWorld();
  }
}

// ------------------------------------------------------------------------------------------------ cards
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function planarUV(geo, w, h) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, THREE.MathUtils.clamp(p.getX(i) / w + 0.5, 0, 1), THREE.MathUtils.clamp(p.getY(i) / h + 0.5, 0, 1));
  uv.needsUpdate = true;
}
const POSE_KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'];

export class CardController {
  constructor(scene, renderer) {
    this.group = new THREE.Group(); scene.add(this.group);
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const { w, h, r, depth, bevel } = F.CARD;
    // geometry shared by all five: identical dimensions by construction
    this.bodyGeo = new THREE.ExtrudeGeometry(roundedRect(w, h, r), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 12 });
    this.bodyGeo.translate(0, 0, -depth / 2);
    const inset = 0.06, fw = w - inset, fh = h - inset;
    this.faceGeo = new THREE.ShapeGeometry(roundedRect(fw, fh, r - inset / 2), 12); planarUV(this.faceGeo, fw, fh);
    this.zFace = depth / 2 + bevel + 0.003;
    // the five companies repeat to fill the looping row; copies of one brand share a canvas + GPU upload
    const nb = BRANDS.length, copies = Math.ceil(F.CAROUSEL.N / nb);
    this.texs = BRANDS.map((b, bi) => makeCardTextures(b, bi, aniso, copies));
    this.cards = Array.from({ length: F.CAROUSEL.N }, (_, i) => this._make(BRANDS[i % nb], i, this.texs[i % nb][Math.floor(i / nb)]));
    this.metrics = F.carouselMetrics(16 / 9); this.scroll = 0; this.frozen = false;
    this.hitMeshes = this.cards.flatMap((c) => c.hit);
    this._v = new THREE.Vector3();
  }
  _make(brand, i, tex) {
    const rim = new THREE.MeshPhysicalMaterial({ color: brand.rim, metalness: 0.6, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 0.7 });
    const faceM = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.42, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, toneMapped: false });
    const backM = new THREE.MeshStandardMaterial({ color: brand.rim, roughness: 0.5, metalness: 0.5 });
    const body = new THREE.Mesh(this.bodyGeo, rim), face = new THREE.Mesh(this.faceGeo, faceM), back = new THREE.Mesh(this.faceGeo, backM);
    face.position.z = this.zFace; back.position.z = -this.zFace; back.rotation.y = Math.PI;
    for (const m of [body, face, back]) { m.castShadow = true; m.userData.card = i; }
    body.receiveShadow = face.receiveShadow = true;
    const tilt = new THREE.Group(); tilt.add(body, face, back);
    const rig = new THREE.Group(); rig.add(tilt); this.group.add(rig);
    return { i, brand, rig, tilt, face, hit: [body, face], home: null, pose: { x: 0, y: -20, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }, hover: 0, px: 0, py: 0,
      t: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, phase: i * 1.7 + 0.4 };
  }
  /** Metrics for this aspect. Homes are the carousel's CURRENT poses; they are frozen while a company is open so the return is exact. */
  layout(aspect) { this.metrics = F.carouselMetrics(aspect); if (!this.frozen) this.updateHomes(this.scroll); }
  updateHomes(scroll) { this.scroll = scroll; for (const c of this.cards) c.home = F.carouselPose(c.i, scroll, this.metrics); }
  snapAllHome() { this.cards.forEach((c) => Object.assign(c.pose, c.home)); }
  applyPose(c) { const p = c.pose; c.rig.position.set(p.x, p.y, p.z); c.rig.rotation.set(p.rx, p.ry, p.rz); c.rig.scale.setScalar(p.s); }

  /**
   * Per-frame cursor response (all damped). interactive=false (during transitions / detail) lets every card settle to neutral.
   * Cards tilt toward the cursor, twist clockwise / anticlockwise by the torque of the cursor's velocity about the card centre,
   * float with it and shift in depth; the hovered card comes forward, scales up and its face glows.
   */
  update(dt, t, cursor, camera, hoverIdx, interactive) {
    for (const c of this.cards) {
      this._v.copy(c.rig.position).project(camera);
      const sx = this._v.x, sy = this._v.y, dx = cursor.x - sx, dy = cursor.y - sy;
      const w = interactive ? Math.exp(-(dx * dx) / 0.35 - (dy * dy) / 0.5) : 0, k = 0.35 + 0.65 * w;
      const speed = Math.hypot(cursor.vx, cursor.vy);
      const tg = {
        ry: interactive ? dx * 0.32 * k : 0,
        rx: interactive ? -dy * 0.26 * k : 0,
        rz: interactive ? F.clamp((dx * cursor.vy - dy * cursor.vx) * 0.03, -0.22, 0.22) * w : 0,
        x: interactive ? cursor.vx * 0.03 * w : 0,
        y: Math.sin(t * 0.8 + c.phase) * 0.07 + (interactive ? cursor.vy * 0.04 * w : 0),
        z: interactive ? w * 0.3 + F.clamp(speed * 0.04, 0, 0.3) * w : 0,
      };
      for (const key in tg) c.t[key] = F.damp(c.t[key], tg[key], 6, dt);
      c.hover = F.damp(c.hover, interactive && c.i === hoverIdx ? 1 : 0, 7, dt);
      const h = c.hover, m = this.metrics;
      // pop: lift, come forward, grow and lean harder toward the cursor
      c.tilt.position.set(c.t.x, c.t.y + 0.28 * h, c.t.z + 1.7 * h);
      c.tilt.rotation.set(c.t.rx * (1 + 0.9 * h), c.t.ry * (1 + 0.9 * h), c.t.rz);
      c.tilt.scale.setScalar(1 + 0.17 * h);
      c.face.material.emissiveIntensity = 0.08 * h;
      // parallax: the artwork slides against the card (opposite to the cursor) while it is zoomed in a touch, like a window with depth
      const hwN = (F.CARD.w / 2 * c.pose.s) / m.hw, hhN = (F.CARD.h / 2 * c.pose.s) / m.hh;
      c.px = F.damp(c.px, interactive && c.i === hoverIdx ? F.clamp(dx / hwN, -1, 1) : 0, 9, dt);
      c.py = F.damp(c.py, interactive && c.i === hoverIdx ? F.clamp(dy / hhN, -1, 1) : 0, 9, dt);
      const tx = c.face.material.map, zoom = 1 - 0.07 * h, pad = (1 - zoom) / 2, amp = pad * 0.92;
      tx.repeat.set(zoom, zoom); tx.offset.set(pad - c.px * amp, pad - c.py * amp);
      this.applyPose(c);
    }
  }
}
export { POSE_KEYS };

// ------------------------------------------------------------------------------------------------ detail UI
const mask = (text, cls = '') => { const o = document.createElement('span'); o.className = 'm ' + cls; const n = document.createElement('span'); n.className = 'mi'; n.textContent = text; o.append(n); return o; };
const el = (tag, cls, ...kids) => { const o = document.createElement(tag); if (cls) o.className = cls; o.append(...kids); return o; };

export class DetailUI {
  constructor(root) { this.root = root; this.box = root.querySelector('.alt-detail'); this.gsap = window.gsap; }
  build(brand, index) {
    const b = this.box; b.textContent = ''; this.root.style.setProperty('--acc', brand.accent);
    const d = brand.details;
    b.append(
      el('div', 'd-kicker', mask(`Experience · ${String(index + 1).padStart(2, '0')}`)),
      el('h3', 'd-title', mask(brand.company)),
      el('div', 'd-role', mask(brand.role)),
      el('div', 'd-meta', mask(brand.date, 'd-date'), ...(brand.place ? [mask(brand.place, 'd-place')] : [])),
      el('i', 'd-rule'),
    );
    const section = (title, items, cls) => { if (!items || !items.length) return; b.append(el('section', 'd-sec ' + (cls || ''), el('h4', '', mask(title)), el('ul', '', ...items.map((t) => el('li', '', mask(t)))))); };
    section('Responsibilities', d.responsibilities); section('Projects', d.projects); section('Achievements', d.achievements);
    if (d.skills && d.skills.length) b.append(el('section', 'd-sec', el('h4', '', mask('Skills')), el('div', 'd-chips', ...d.skills.map((s) => el('span', 'chip', el('span', 'chip-icon'), el('span', 'chip-label', s))))));
  }
  /** Staggered masked reveal; returns the timeline. */
  reveal() {
    const g = this.gsap, b = this.box; b.style.visibility = 'visible';
    return g.timeline().set(b, { autoAlpha: 1 }, 0)
      .fromTo(b.querySelectorAll('.mi'), { yPercent: 115 }, { yPercent: 0, duration: 0.95, ease: 'power4.out', stagger: 0.07 }, 0.05)
      .fromTo(b.querySelector('.d-rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'power3.inOut' }, 0.35)
      .fromTo(b.querySelectorAll('.chip'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05 }, 1.0);
  }
  hide() {
    const g = this.gsap, b = this.box;
    return g.timeline().to(b.querySelectorAll('.mi'), { yPercent: -115, duration: 0.45, ease: 'power3.in', stagger: { each: 0.015, from: 'end' } }, 0)
      .to(b.querySelectorAll('.chip'), { autoAlpha: 0, duration: 0.3 }, 0).to(b, { autoAlpha: 0, duration: 0.2 }, 0.45);
  }
}