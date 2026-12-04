import * as THREE from 'three';

// Five destination peaks laid out as an arch, left -> right in journey order (01 ... 05),
// so the opening top view reads like the 2D map: 1 far-left, 3 centre-back, 5 far-right.
export const DESTINATIONS = [
  { id: 'about',      num: '01', title: 'INTRO',      sub: 'Since 2017 · Finance Ops',  peakX: -175, peakZ: 55,  height: 40, radius: 36 },
  { id: 'experience', num: '02', title: 'EXPERIENCE', sub: '5 Companies · Global Ops',  peakX: -95,  peakZ: -35, height: 46, radius: 36 },
  { id: 'skills',     num: '03', title: 'SKILLS',     sub: 'SAP FI · Concur · AP / AR', peakX: 0,    peakZ: -90, height: 52, radius: 38 },
  { id: 'education',  num: '04', title: 'EDUCATION',  sub: 'B.Com & M.Com',             peakX: 95,   peakZ: -35, height: 46, radius: 36 },
  { id: 'contact',    num: '05', title: 'CONTACT',    sub: "Let's Connect",              peakX: 175,  peakZ: 55,  height: 40, radius: 36 },
];

const BOARD_LIFT = 13;

export class MountainDestinationManager {
  constructor(scene, overlayEl, pads, hooks = {}) {
    this.scene = scene;
    this.pads = pads;
    this.hooks = hooks;
    this.rings = [];
    this.labels = [];
    this.guideLines = [];
    this.routeLine = null;
    this.screenPts = DESTINATIONS.map(() => ({ x: 0.5, y: 0.5 }));
    this._v = new THREE.Vector3();

    // Only the clean round landing pad (no tall vertical glow cylinder)
    const ringGeo = new THREE.RingGeometry(5.4, 7.2, 56);
    ringGeo.rotateX(-Math.PI / 2);
    const discGeo = new THREE.CircleGeometry(5.4, 48);
    discGeo.rotateX(-Math.PI / 2);

    DESTINATIONS.forEach((d, i) => {
      const pad = pads[i];

      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
      ring.position.set(pad.x, pad.y + 0.1, pad.z);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0x1b5ec7, transparent: true, opacity: 0.44, side: THREE.DoubleSide, depthWrite: false }));
      disc.position.set(pad.x, pad.y + 0.08, pad.z);
      scene.add(ring, disc);
      this.rings.push(ring);

      // Dynamic arcing guide line from the aircraft to this destination hill
      const SEGS = 28;
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGS + 1) * 3), 3));
      const gMat = new THREE.LineDashedMaterial({
        color: 0x1b5ec7,
        dashSize: 3.5,
        gapSize: 2.2,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const gLine = new THREE.Line(gGeo, gMat);
      gLine.frustumCulled = false;
      scene.add(gLine);
      this.guideLines.push({ line: gLine, segs: SEGS });

      // Name board (DOM)
      const el = document.createElement('div');
      el.className = 'f3d-label';
      el.innerHTML = `
        <button type="button" class="f3d-board" aria-label="Fly to ${d.title}">
          <span class="f3d-num">${d.num}</span><h3>${d.title}</h3><p>${d.sub}</p>
        </button>
        <i class="f3d-arrow" aria-hidden="true"></i>`;
      el.querySelector('.f3d-board').addEventListener('click', (e) => { e.stopPropagation(); this.hooks.onPick?.(i); });
      overlayEl.append(el);
      this.labels.push({ el, pos: new THREE.Vector3(pad.x, pad.y + BOARD_LIFT, pad.z), cls: '' });
    });
  }

  /** Draws the journey route (plane -> 01 -> 02 -> ... -> 05) as flat dark-blue dashes that read from the top view */
  setRouteCurves(legs) {
    if (this.routeLine) { this.scene.remove(this.routeLine); this.routeLine.geometry.dispose(); }
    const DASH = 5.5, GAP = 3.6, HALF_W = 0.8;
    const pos = [];
    const idx = [];
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    legs.forEach((leg) => {
      const total = leg.curve.getLength();
      const step = 1.2;
      let d = 0;
      while (d < total) {
        const d1 = Math.min(total, d + DASH);
        const quadPts = [];
        for (let x = d; x <= d1 + 1e-6; x += step) {
          const u = Math.min(1, x / total);
          const p = leg.curve.getPointAt(u);
          const t = leg.curve.getTangentAt(u);
          side.crossVectors(t, up).setY(0);
          if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
          side.normalize().multiplyScalar(HALF_W);
          quadPts.push([p.x - side.x, p.y + 0.35, p.z - side.z], [p.x + side.x, p.y + 0.35, p.z + side.z]);
        }
        const base = pos.length / 3;
        quadPts.forEach((q) => pos.push(q[0], q[1], q[2]));
        for (let k = 0; k < quadPts.length / 2 - 1; k++) {
          const i0 = base + k * 2;
          idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
        }
        d += DASH + GAP;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0f3f93,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.routeLine = new THREE.Mesh(geo, mat);
    this.routeLine.frustumCulled = false;
    this.scene.add(this.routeLine);
  }

  setRouteOpacity(o) {
    if (this.routeLine) this.routeLine.material.opacity = o;
  }

  /** Updates arcing guide lines from the plane to every destination hill */
  updateGuides(acPos, activeTarget, showAllGuides = false, hideGuides = false) {
    this.guideLines.forEach((g, i) => {
      if (hideGuides) { g.line.visible = false; return; }
      g.line.visible = true;
      const pad = this.pads[i];
      const posAttr = g.line.geometry.attributes.position;
      const arr = posAttr.array;
      const tx = pad.x, ty = pad.y + 3.2, tz = pad.z;
      const peakLift = Math.max(acPos.y, ty) + 14;

      for (let s = 0; s <= g.segs; s++) {
        const t = s / g.segs;
        const arc = Math.sin(t * Math.PI);
        arr[s * 3]     = acPos.x + (tx - acPos.x) * t;
        arr[s * 3 + 1] = (acPos.y + (ty - acPos.y) * t) * (1 - arc * 0.45) + peakLift * (arc * 0.45);
        arr[s * 3 + 2] = acPos.z + (tz - acPos.z) * t;
      }
      posAttr.needsUpdate = true;
      g.line.computeLineDistances();

      const isTarget = i === activeTarget;
      g.line.material.color.setHex(isTarget ? 0x0e4cc9 : 0xffffff);
      g.line.material.opacity = showAllGuides ? (isTarget ? 0.85 : 0.42) : (isTarget ? 0.72 : 0.2);
    });
  }

  projectScreen(camera, worldPos) {
    camera.updateMatrixWorld();
    this._v.copy(worldPos).project(camera);
    return {
      x: Math.max(0.05, Math.min(0.95, this._v.x * 0.5 + 0.5)),
      y: Math.max(0.05, Math.min(0.95, -this._v.y * 0.5 + 0.5)),
    };
  }

  update(camera, width, height, t, view, visited = []) {
    const safeTop = width < 820 ? 155 : 178;
    const safeBottom = width < 820 ? 150 : 138;
    camera.updateMatrixWorld();

    this.labels.forEach((item, i) => {
      const ring = this.rings[i];
      const isTarget = view.idx === i;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + i);
      ring.material.opacity = isTarget ? 0.65 + pulse * 0.35 : 0.9;

      this._v.copy(item.pos).applyMatrix4(camera.matrixWorldInverse);
      const front = this._v.z < 0;
      this._v.copy(item.pos).project(camera);
      let nx = this._v.x, ny = this._v.y;
      if (!front) { nx = -nx; ny = -ny; }
      let sx = (nx * 0.5 + 0.5) * width;
      let sy = (-ny * 0.5 + 0.5) * height;
      this.screenPts[i] = { x: Math.max(0, Math.min(1, sx / (width || 1))), y: Math.max(0, Math.min(1, sy / (height || 1))) };

      const inViewport = front && sx > 24 && sx < width - 24 && sy > 24 && sy < height - 24;
      const show = view.mode === 'all'
        ? inViewport
        : (view.mode === 'target' && isTarget);

      let edge = false;
      let ang = 0;
      if (show && !inViewport && view.mode === 'target') {
        edge = true;
        const cx = width / 2, cy = (safeTop + height - safeBottom) / 2;
        ang = Math.atan2(sy - cy, sx - cx);
        sx = Math.max(96, Math.min(width - 96, sx));
        sy = Math.max(safeTop + 26, Math.min(height - safeBottom - 20, sy));
      } else if (show) {
        sy = Math.max(safeTop, Math.min(height - safeBottom, sy));
        sx = Math.max(82, Math.min(width - 82, sx));
      }

      const cls = [
        show ? 'on' : '',
        isTarget ? 'is-target' : '',
        edge ? 'is-edge' : '',
        visited[i] ? 'is-visited' : '',
      ].filter(Boolean).join(' ');
      if (cls !== item.cls) { item.cls = cls; item.el.className = 'f3d-label ' + cls; }
      if (!show) return;
      item.el.style.setProperty('--rot', ang.toFixed(3) + 'rad');
      item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    });
  }
}