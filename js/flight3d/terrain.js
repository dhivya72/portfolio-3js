import * as THREE from 'three';

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
  return (1 - sy) * ((1 - sx) * hash2(xi, yi) + sx * hash2(xi + 1, yi)) +
         sy * ((1 - sx) * hash2(xi, yi + 1) + sx * hash2(xi + 1, yi + 1));
}
function fbm(x, y) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { s += vnoise(x * f, y * f) * a; f *= 2.05; a *= 0.5; }
  return s;
}
function ridgedFbm(x, y) {
  let sum = 0, amp = 0.55, freq = 1;
  for (let i = 0; i < 6; i++) {
    const n = 1 - Math.abs(vnoise(x * freq, y * freq) * 2 - 1);
    sum += n * n * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Unified snowy alpine mountain landscape
export function biomeWeights() {
  return [1, 0, 0, 0];
}

// Outer mountain walls (like the snowy ranges framing the bottom of the 2D map). The valley in the middle stays open.
const EXTRA_HILLS = [
  { x: -250, z: 215,  h: 34, r: 46 },
  { x: -285, z: 60,   h: 40, r: 48 },
  { x: -275, z: -110, h: 44, r: 50 },
  { x: -215, z: -235, h: 42, r: 46 },
  { x: -95,  z: -270, h: 46, r: 50 },
  { x: 45,   z: -285, h: 44, r: 48 },
  { x: 190,  z: -245, h: 44, r: 50 },
  { x: 275,  z: -110, h: 42, r: 48 },
  { x: 285,  z: 60,   h: 40, r: 48 },
  { x: 250,  z: 215,  h: 34, r: 46 },
  { x: -120, z: 270,  h: 30, r: 44 },
  { x: 120,  z: 270,  h: 30, r: 44 },
];

// Summit landing pads: flat disc of radius PAD_FLAT, blending back into the mountain by PAD_BLEND.
export const PAD_FLAT = 6.5;
export const PAD_BLEND = 16;

export class TerrainManager {
  constructor(scene, peaks = []) {
    this.scene = scene;
    this.peaks = peaks.filter(Boolean);
    this.pads = [];
    this.pads = this.peaks.map((pk) => new THREE.Vector3(pk.peakX, this._rawHeight(pk.peakX, pk.peakZ), pk.peakZ));
    this.group = new THREE.Group();
    scene.add(this.group);

    this._buildSkyDome();
    this._buildTerrain();
  }

  _buildSkyDome() {
    const skyGeo = new THREE.SphereGeometry(1900, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x86b2e8) },
        uMid: { value: new THREE.Color(0xc4dbf6) },
        uHor: { value: new THREE.Color(0xe6f0fd) },
      },
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uMid, uHor;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.4, 0.0, 1.0);
          vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.35, h));
          c = mix(c, uTop, smoothstep(0.35, 1.0, h));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, this.skyMat));
  }

  heightAt(x, z) {
    let h = this._rawHeight(x, z);
    if (!this.pads) return h;
    for (const p of this.pads) {
      if (!p) continue;
      const f = 1 - smoothstep(PAD_FLAT, PAD_BLEND, Math.hypot(x - p.x, z - p.z));
      if (f > 0) h += (p.y - h) * f;
    }
    return h;
  }

  _rawHeight(x, z) {
    // open, low valley in the middle -> tall jagged ranges around it
    const bq = (x / 232) * (x / 232) + ((z - 12) / 178) * ((z - 12) / 178);
    const basin = Math.exp(-Math.pow(bq, 1.7));
    const r = Math.pow(ridgedFbm(x * 0.012 + 3.1, z * 0.012 - 1.7), 1.45);
    const wall = r * 50 - 8 + fbm(x * 0.035 - 1.4, z * 0.035 + 2.6) * 6;
    const floor = r * 7 - 2.5 + fbm(x * 0.03, z * 0.03) * 2.2;
    let h = wall * (1 - basin) + floor * basin;

    for (const hl of EXTRA_HILLS) {
      const d = Math.hypot(x - hl.x, z - hl.z);
      h += Math.exp(-(d * d) / (hl.r * hl.r)) * hl.h * 0.8 * (0.8 + 0.5 * ridgedFbm(x * 0.03, z * 0.03));
    }

    const edge = Math.max(0, (Math.hypot(x, z) - 215) / 105);
    h += edge * edge * 14;

    // the five destination peaks: sharper than the ranges, slightly craggy
    for (const pk of this.peaks) {
      const d = Math.hypot(x - pk.peakX, z - pk.peakZ);
      const shape = Math.exp(-Math.pow(d / pk.radius, 1.55));
      h += shape * pk.height * 1.4 * (0.88 + 0.3 * ridgedFbm(x * 0.045, z * 0.045));
    }
    return h;
  }

  _buildTerrain() {
    const size = 640, segs = 320;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, this.heightAt(x, z));
    }
    geo.computeVertexNormals();

    const norm = geo.attributes.normal;
    const cols = new Float32Array(pos.count * 3);

    const cIce = new THREE.Color(0xb4cff0);   // pale icy valley floor
    const cSnow = new THREE.Color(0xe9f1fd);
    const cFirn = new THREE.Color(0xc2d7f3);
    const cRock = new THREE.Color(0x3a6bb4);  // blue-grey rock showing through on steep faces
    const cDeep = new THREE.Color(0x1f4a88);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), ny = norm.getY(i);
      const steep = THREE.MathUtils.smoothstep(0.80 - ny, 0.0, 0.5);        // 0 flat .. 1 cliff
      const high = THREE.MathUtils.smoothstep(y, 4, 30);                    // valley floor -> summits
      col.copy(cIce).lerp(cFirn, high);
      col.lerp(cSnow, high * (1 - steep * 0.55));
      col.lerp(cRock, steep * (0.35 + 0.5 * high));
      col.lerp(cDeep, steep * steep * 0.45 * high);
      cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 });
    // faint topographic contour lines (same feel as the 2D map), drawn only on gentle ground
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float cu = vH / 5.0;
          float fw = max(fwidth(cu), 1e-4);
          float ln = 1.0 - min(abs(fract(cu - 0.5) - 0.5) / (fw * 1.3), 1.0);
          ln *= 1.0 - smoothstep(0.22, 0.55, fw);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.55, 0.86), ln * 0.30);`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  updateAtmosphere() {}
}