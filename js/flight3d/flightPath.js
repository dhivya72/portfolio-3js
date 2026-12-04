import * as THREE from 'three';

export const GROUND = 1.05;
export const HOLD_R = 13;
export const HOLD_H = 12;
export const OVERVIEW_C = new THREE.Vector3(0, 0, -10);

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function makeProfile(v0, a, v1, b) {
  const N = 64, cum = new Float32Array(N + 1);
  const v = (x) => Math.min(v0 + (1 - v0) * Math.min(1, x / a), v1 + (1 - v1) * Math.min(1, (1 - x) / b));
  for (let i = 1; i <= N; i++) cum[i] = cum[i - 1] + v((i - 0.5) / N) / N;
  const total = cum[N];
  const f = (x) => {
    const q = clamp(x) * N, i = Math.min(N - 1, Math.floor(q)), r = q - i;
    return (cum[i] + (cum[i + 1] - cum[i]) * r) / total;
  };
  f.mean = total;
  return f;
}

export class Leg {
  constructor(points, { kind, target = -1, speed, profile }) {
    this.kind = kind;
    this.target = target;
    this.curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    this.len = this.curve.getLength();
    this.prof = makeProfile(...profile);
    this.dur = Math.max(3.2, this.len / (speed * this.prof.mean));
    this.endTan = this.curve.getTangentAt(1).setY(0).normalize();
  }

  sample(x) {
    const p = this.prof(x);
    const pos = this.curve.getPointAt(p);
    const tangent = this.curve.getTangentAt(p).normalize();
    const e = 0.012, p0 = clamp(p - e), p1 = clamp(p + e);
    const tA = this.curve.getTangentAt(p0), tB = this.curve.getTangentAt(p1);
    const arc = Math.max(1e-3, (p1 - p0) * this.len);
    const curv = Math.atan2(tA.x * tB.z - tA.z * tB.x, tA.x * tB.x + tA.z * tB.z) / arc;
    return { pos, tangent, curv };
  }
}

export class FlightPlanner {
  constructor(terrain, pads) {
    this.terrain = terrain;
    this.pads = pads;
  }

  _lift(pts) {
    const a = pts[0], b = pts[pts.length - 1];
    for (let it = 0; it < 12; it++) {
      const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      let worst = 0, wp = null;
      for (let s = 0; s <= 100; s++) {
        const p = c.getPointAt(s / 100);
        const dEnd = Math.min(Math.hypot(p.x - a.x, p.z - a.z), Math.hypot(p.x - b.x, p.z - b.z));
        const need = this.terrain.heightAt(p.x, p.z) + 1.5 + 6.0 * smoothstep(0, 24, dEnd) - p.y;
        if (need > worst) { worst = need; wp = p; }
      }
      if (worst <= 0.05) break;
      for (let j = 1; j < pts.length - 1; j++) {
        if (Math.hypot(pts[j].x - wp.x, pts[j].z - wp.z) < 60) pts[j].y += worst + 1.0;
      }
    }
    return pts;
  }

  _departure(from, toward, dist) {
    const start = from.pos.clone();
    const pts = [start];
    const dir = new THREE.Vector3(toward.x - start.x, 0, toward.z - start.z).normalize();
    if (from.onGround) {
      pts.push(start.clone().addScaledVector(from.tan || dir, 10).add(new THREE.Vector3(0, 1.2, 0)));
      pts.push(start.clone().addScaledVector(dir, Math.min(34, Math.max(18, dist * 0.25))).add(new THREE.Vector3(0, 14, 0)));
    } else {
      pts.push(start.clone().addScaledVector(from.tan, 14));
    }
    return pts;
  }

  /** Builds a flight leg from any current position/heading straight onto pad `idx` */
  cruiseToPad(idx, from, speed = 38) {
    const pad = this.pads[idx];
    const landPos = new THREE.Vector3(pad.x, pad.y + GROUND, pad.z);
    const approachDir = new THREE.Vector3(pad.x - from.pos.x, 0, pad.z - from.pos.z);
    if (approachDir.lengthSq() < 1e-4) approachDir.set(0, 0, -1);
    approachDir.normalize();

    const dist = Math.hypot(pad.x - from.pos.x, pad.z - from.pos.z);
    const pts = this._departure(from, landPos, dist);
    if (dist > 45) {
      const mid = from.pos.clone().lerp(landPos, 0.52);
      mid.y = Math.max(from.pos.y, landPos.y) + 18;
      pts.push(mid);
    }
    const pPre = landPos.clone().addScaledVector(approachDir, -16);
    pPre.y += 5.5;
    const pFlare = landPos.clone().addScaledVector(approachDir, -5.5);
    pFlare.y += 1.0;
    pts.push(pPre, pFlare, landPos);

    this._lift(pts);
    const leg = new Leg(pts, {
      kind: 'cruise',
      target: idx,
      speed,
      profile: from.onGround ? [0.12, 0.2, 0.14, 0.24] : [0.55, 0.12, 0.14, 0.24],
    });
    leg.endTan = approachDir.clone();
    return leg;
  }

  /** Builds 5 continuous scroll-driven legs: start -> Pad 0 -> Pad 1 -> Pad 2 -> Pad 3 -> Pad 4 */
  buildScrollLegs(startPos, startTan) {
    const legs = [];
    let from = { pos: startPos.clone(), tan: startTan.clone(), onGround: false };
    for (let i = 0; i < this.pads.length; i++) {
      const leg = this.cruiseToPad(i, from, 36);
      legs.push(leg);
      from = { pos: new THREE.Vector3(this.pads[i].x, this.pads[i].y + GROUND, this.pads[i].z), tan: leg.endTan.clone(), onGround: true };
    }
    return legs;
  }

  sampleLeg(leg, frac, isFromGround = false) {
    const pose = leg.sample(clamp(frac));
    if (frac > 0.9) {
      const k = smoothstep(0.9, 1.0, frac);
      pose.tangent.y *= (1 - k);
      pose.tangent.normalize();
      pose.curv *= (1 - k);
    } else if (isFromGround && frac < 0.08) {
      const k = 1 - smoothstep(0.0, 0.08, frac);
      pose.tangent.y *= (1 - k);
      pose.tangent.normalize();
      pose.curv *= (1 - k);
    }
    return pose;
  }

  sampleScrollState(legs, S) {
    let idx = 0, frac = S.fly0 || 0;
    for (let i = 1; i < legs.length; i++) {
      const f = S['fly' + i] || 0;
      if (f > 0) {
        idx = i;
        frac = f;
      } else if ((S['fly' + (i - 1)] || 0) >= 1) {
        idx = i - 1;
        frac = 1;
      }
    }
    const pose = this.sampleLeg(legs[idx], frac, idx > 0);
    return { pose, idx, frac, landed: frac >= 0.999 };
  }
}

function makeSmokeTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  const lobes = [
    [0, 0, size * 0.28, 0.55],
    [-size * 0.08, -size * 0.05, size * 0.21, 0.42],
    [size * 0.09, -size * 0.04, size * 0.20, 0.40],
    [-size * 0.05, size * 0.08, size * 0.22, 0.38],
    [size * 0.07, size * 0.07, size * 0.19, 0.36],
  ];
  lobes.forEach(([ox, oy, r, alpha]) => {
    const x = cx + ox, y = cy + oy;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.5, `rgba(244, 250, 255, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(230, 244, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ContrailManager {
  constructor(scene) {
    this.MAX = 360;
    this.life = 5.2;
    this.head = 0;
    this.last = new THREE.Vector3(1e9, 1e9, 1e9);
    this.posArr = new Float32Array(this.MAX * 3);
    this.sizeArr = new Float32Array(this.MAX);
    this.alphaArr = new Float32Array(this.MAX);
    this.rotArr = new Float32Array(this.MAX);
    this.born = new Float32Array(this.MAX).fill(-1e3);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizeArr, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphaArr, 1));
    this.geo.setAttribute('aRot', new THREE.BufferAttribute(this.rotArr, 1));

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uMap: { value: makeSmokeTexture(128) } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vAlpha = aAlpha;
          vRot = aRot;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (340.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot), s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          vec4 tex = texture2D(uMap, ruv);
          float a = tex.a * vAlpha;
          if (a < 0.01) discard;
          vec3 col = mix(vec3(0.86, 0.93, 1.0), vec3(1.0), clamp(tex.a * 1.1 + 0.15, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(t, pos, fwd, right, emit) {
    let spawned = false;
    if (emit && pos.distanceToSquared(this.last) > 0.5) {
      this.last.copy(pos);
      spawned = true;
      for (const side of [-1, 1]) {
        const k = this.head;
        this.head = (k + 1) % this.MAX;
        this.posArr[k * 3]     = pos.x + right.x * side * 2.1 - fwd.x * 1.8;
        this.posArr[k * 3 + 1] = pos.y - 0.15 - fwd.y * 1.8;
        this.posArr[k * 3 + 2] = pos.z + right.z * side * 2.1 - fwd.z * 1.8;
        this.born[k] = t;
        this.rotArr[k] = Math.random() * 6.283;
      }
    }
    for (let i = 0; i < this.MAX; i++) {
      const k = (t - this.born[i]) / this.life;
      if (k >= 1) { this.alphaArr[i] = 0; continue; }
      this.sizeArr[i] = 0.9 + k * 3.4;
      this.alphaArr[i] = (1 - k) * 0.62;
    }
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    if (spawned) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aRot.needsUpdate = true;
    }
  }
}