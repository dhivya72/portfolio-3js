// World B — the next scene seen THROUGH the aircraft window: corporate card, gold particles, education prints.
// Poses come from choreo.js. The card's alpha-map and the particle emitter share ONE dissolve field
// (choreo.dissolveValue), so particles are born exactly where card material disappears.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as C from './choreo.js';

// Authentic campus photographs. Tried in order; the first that loads wins.
// Local files (assets/education/*.jpg) are tried FIRST; Wikimedia Commons hot-links are the fallback.
export const PHOTOS = {
  mcc: {
    label: 'MADRAS CHRISTIAN COLLEGE',
    urls: [
      './assets/education/mcc.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/5/58/Mcc_aerialview2.jpg/1280px-Mcc_aerialview2.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/5/58/Mcc_aerialview2.jpg',
    ],
  },
  madras: {
    label: 'UNIVERSITY OF MADRAS',
    urls: [
      './assets/education/university-of-madras.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/The_Senate_House%2C_Madras.jpg/1280px-The_Senate_House%2C_Madras.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/3/37/The_Senate_House%2C_Madras.jpg',
    ],
  },
};

const GOLD = 0xd9bd8c;
const DUST_COUNT = 3600;

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** Planar UVs in 0..1 over (w,h) — ExtrudeGeometry/ShapeGeometry UVs are in shape units, so remap them. */
function planarUV(geo, w, h) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, THREE.MathUtils.clamp(p.getX(i) / w + 0.5, 0, 1), THREE.MathUtils.clamp(p.getY(i) / h + 0.5, 0, 1));
  uv.needsUpdate = true;
}
const softTexture = (draw, w = 256, h = 256) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };

export class CardScene {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }));
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(C.FOV_B, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xfff8ed, 0x3a352c, 0.9));
    this.key = new THREE.DirectionalLight(0xfff1dc, 2.4); this.key.position.set(-4, 5, 7); this.scene.add(this.key);
    const rim = new THREE.DirectionalLight(0xffe2b0, 1.4); rim.position.set(6, -2, 4); this.scene.add(rim);
    this._v = new THREE.Vector3();
    this._buildCard();
    this._buildDust();
    this._buildPrints();
  }

  // ---------------------------------------------------------------------------------- card
  _artwork() {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 760; this._artCanvas = c;
    this.artTexture = new THREE.CanvasTexture(c); this.artTexture.colorSpace = THREE.SRGBColorSpace; this.artTexture.anisotropy = 8;
    this._paintArtwork();
    return this.artTexture;
  }
  _paintArtwork() {
    // Face plate only: guilloche, border, label and cardholder name. Chip, rings, hologram and the travel strip are
    // separate 3D parts (see _buildCard) so they can fly apart in the exploded view.
    const c = this._artCanvas, x = c.getContext('2d'), W = c.width, H = c.height;
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1a1713'); g.addColorStop(0.5, '#08080a'); g.addColorStop(1, '#15120d');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(217,189,140,0.06)'; x.lineWidth = 2;
    for (let i = 0; i < 26; i++) { x.beginPath(); x.ellipse(W * 0.78, H * 0.3, 90 + i * 26, 60 + i * 20, 0, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = 'rgba(217,189,140,0.4)'; x.lineWidth = 3; x.beginPath(); x.roundRect(36, 36, W - 72, H - 72, 30); x.stroke();
    const ls = (v) => { if ('letterSpacing' in x) x.letterSpacing = v; };
    x.fillStyle = '#d9bd8c'; x.font = '600 30px "DM Sans", Arial, sans-serif'; ls('9px'); x.fillText('CORPORATE', 92, 120);
    x.fillStyle = '#f2ece0'; x.font = '600 70px "DM Sans", Arial, sans-serif'; ls('10px'); x.fillText('PAWAN PAREEK', 92, 580);
    ls('0px');
    this.artTexture.needsUpdate = true;
  }

  _dissolveMap() {
    const w = 512, h = Math.round(512 * (C.CARD.h / C.CARD.w)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = Math.round(255 * C.dissolveValue((i + 0.5) / w, 1 - (j + 0.5) / h)), k = (j * w + i) * 4; // canvas row 0 = top = v 1
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  }

  _buildCard() {
    const { w, h, r, t } = C.CARD;
    this.card = new THREE.Group(); this.scene.add(this.card); this.card.visible = false;
    const alphaMap = (this.dissolveMap = this._dissolveMap());
    const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), { depth: t, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 28 });
    bodyGeo.translate(0, 0, -t / 2); planarUV(bodyGeo, w, h);
    this.bodyMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.27, alphaMap, alphaTest: 0.001 });
    this.body = new THREE.Mesh(bodyGeo, this.bodyMat); this.card.add(this.body);
    const inset = 0.055, faceGeo = new THREE.ShapeGeometry(roundedRectShape(w - inset * 2, h - inset * 2, r - inset * 0.7), 28);
    planarUV(faceGeo, w - inset * 2, h - inset * 2);
    const zf = (this.zf = t / 2 + 0.02 + 0.002);
    this.faceMat = new THREE.MeshPhysicalMaterial({ map: this._artwork(), color: 0xffffff, roughness: 0.5, metalness: 0.15, clearcoat: 0.4, clearcoatRoughness: 0.3, alphaMap, alphaTest: 0.001 });
    this.front = new THREE.Mesh(faceGeo, this.faceMat); this.front.position.z = zf; this.card.add(this.front);
    this.backMat = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.6, metalness: 0.15, clearcoat: 0.2, alphaMap, alphaTest: 0.001 });
    this.back = new THREE.Mesh(faceGeo, this.backMat); this.back.position.z = -zf; this.back.rotation.y = Math.PI; this.card.add(this.back);

    // ---- exploded-view parts. home = card-local position on the face; off = exploded offset (towards its callout panel).
    const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22, transparent: true });
    const tex = (draw, W, H) => { const tx = softTexture(draw, W, H); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx; };
    const chipTex = tex((x, W, H) => {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f6e4b8'); g.addColorStop(1, '#b8935a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.strokeStyle = 'rgba(70,50,20,.6)'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
      x.strokeRect(W * 0.28, H * 0.28, W * 0.44, H * 0.44);
    }, 256, 200);
    const holoTex = tex((x, W, H) => {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f2dba8'); g.addColorStop(0.35, '#e9c9d0'); g.addColorStop(0.65, '#b9d8dc'); g.addColorStop(1, '#d9bd8c'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; for (let i = 1; i < 6; i++) { x.beginPath(); x.arc(W / 2, H / 2, i * 20, 0, 7); x.stroke(); }
    }, 256, 256);
    const stripTex = tex((x, W, H) => {
      x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H); x.strokeStyle = '#d9bd8c'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
      x.fillStyle = '#d9bd8c'; x.font = '600 46px "DM Sans", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if ('letterSpacing' in x) x.letterSpacing = '6px'; x.fillText('TRAVEL · EXPENSE', W / 2, H / 2 + 2);
    }, 880, 112);
    const slab = (pw, ph, pr, depth, mat) => new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRectShape(pw, ph, pr), { depth, bevelEnabled: false, curveSegments: 12 }), mat);
    const pieces = [];
    const addPart = (key, obj, home, off) => { obj.position.set(home[0], home[1], zf + 0.03); this.card.add(obj); pieces.push({ key, obj, home, off }); };
    // 0 chip -> Corporate Systems
    const chip = new THREE.Group(); chip.add(slab(0.62, 0.48, 0.07, 0.04, goldMat));
    const chipFace = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), new THREE.MeshBasicMaterial({ map: chipTex, transparent: true })); chipFace.position.z = 0.042; chip.add(chipFace);
    addPart('chip', chip, [-1.55, 0.25], [-2.1, 0.35, 1.2]);
    // 1 rings -> Finance Operations
    const rings = new THREE.Group();
    for (const dx of [-0.17, 0.17]) { const tor = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 14, 48), goldMat); tor.position.x = dx; rings.add(tor); }
    addPart('rings', rings, [1.9, 1.17], [0.9, 0.95, 1.5]);
    // 2 hologram -> Business Rules
    const holo = new THREE.Mesh(new THREE.CircleGeometry(0.29, 48), new THREE.MeshBasicMaterial({ map: holoTex, transparent: true }));
    addPart('holo', holo, [-1.9, -1.28], [-1.35, -0.95, 1.0]);
    // 3 travel strip -> Travel Management
    const strip = new THREE.Group(); strip.add(slab(2.2, 0.28, 0.05, 0.03, goldMat));
    const stripFace = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 0.24), new THREE.MeshBasicMaterial({ map: stripTex, transparent: true })); stripFace.position.z = 0.033; strip.add(stripFace);
    addPart('strip', strip, [1.0, -1.28], [0.25, -1.05, 0.8]);
    this.parts = pieces;
    // tethers (home -> exploded position) with a small anchor dot at home
    const tetherMat = new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0 });
    const dotMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0 });
    for (const p of pieces) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      p.tether = new THREE.Line(geo, tetherMat); p.tether.frustumCulled = false; this.card.add(p.tether);
      p.dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), dotMat); p.dot.position.set(p.home[0], p.home[1], zf + 0.03); this.card.add(p.dot);
    }
    this.partMats = [goldMat, tetherMat, dotMat, ...pieces.flatMap((p) => { const m = []; p.obj.traverse((o) => { if (o.material && o.material.map) m.push(o.material); }); return m; })];

    // ---- glowing orbit lines (reference look): two tilted gold ellipses with a bead travelling along each
    this.orbits = [];
    const orbitMat = new THREE.MeshBasicMaterial({ color: 0xe6c88f, transparent: true, opacity: 0 });
    [[4.0, 0.42, [1.15, 0.1, 0.32]], [3.4, 0.32, [1.0, -0.25, -0.5]]].forEach(([R, sq, rot], i) => {
      const g = new THREE.Group(); g.rotation.set(...rot);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.01, 6, 180), orbitMat); ring.scale.y = sq; g.add(ring);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff0cf, transparent: true, opacity: 0 })); g.add(bead);
      this.card.add(g); this.orbits.push({ g, bead, R, sq, ph: i * 2.1 });
    });
    this.orbitMat = orbitMat;

    this.cardShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.5, h * 1.55),
      new THREE.MeshBasicMaterial({ map: softTexture((x, W, H) => { x.filter = 'blur(26px)'; x.fillStyle = 'rgba(40,28,10,0.9)'; x.beginPath(); x.roundRect(54, 54, W - 108, H - 108, 28); x.fill(); }, 512, 512), transparent: true, depthWrite: false, opacity: 0.34 }),
    );
    this.cardShadow.position.set(0, 0, -1.1); this.scene.add(this.cardShadow);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this._paintArtwork());
  }

  // ---------------------------------------------------------------------------------- dust
  _buildDust() {
    const n = DUST_COUNT, rnd = mulberry(8127);
    this.dust = { n, local: new Float32Array(n * 3), v: new Float32Array(n), lift: new Float32Array(n * 3), tgt: new Float32Array(n * 2), swirl: new Float32Array(n), pos: new Float32Array(n * 3) };
    let i = 0;
    while (i < n) {
      const u = rnd(), vv = rnd();
      const d = -C.roundedRectSDF((u - 0.5) * C.CARD.w, (vv - 0.5) * C.CARD.h, C.CARD.w / 2, C.CARD.h / 2, C.CARD.r);
      if (d < 0) continue;                       // outside the rounded rectangle
      if (i % 5 < 2 && d > 0.4) continue;        // 40% of the dust is born in the edge band
      const lx = (u - 0.5) * C.CARD.w, ly = (vv - 0.5) * C.CARD.h, o = Math.hypot(lx, ly) || 1, k = 0.7 + rnd() * 1.1;
      this.dust.local.set([lx, ly, 0.075], i * 3);
      this.dust.v[i] = C.dissolveValue(u, vv);
      // lift: outward along the card surface + toward the viewer (controlled, not random scatter)
      this.dust.lift.set([(lx / o) * k * 1.4, (ly / o) * k * 1.0 + 0.6, 0.9 + rnd() * 1.6], i * 3);
      this.dust.tgt.set([rnd() - 0.5, rnd() - 0.5], i * 2);
      this.dust.swirl[i] = 2.2 + rnd() * 2.4; // radians of twirl at the midpoint of the flight
      i++;
    }
    const geo = new THREE.BufferGeometry(); this.dustAttr = new THREE.BufferAttribute(this.dust.pos, 3); geo.setAttribute('position', this.dustAttr);
    const sprite = softTexture((x, W, H) => { const g = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, 'rgba(255,240,205,1)'); g.addColorStop(0.45, 'rgba(226,196,140,0.9)'); g.addColorStop(1, 'rgba(217,189,140,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }, 64, 64);
    this.dustMat = new THREE.PointsMaterial({ map: sprite, color: 0xffffff, size: 0.095, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 1 });
    this.dustPoints = new THREE.Points(geo, this.dustMat); this.dustPoints.frustumCulled = false; this.dustPoints.visible = false;
    this.scene.add(this.dustPoints);
  }

  // ---------------------------------------------------------------------------------- prints
  _buildPrints() {
    this.prints = {};
    const shadowTex = softTexture((x, W, H) => { x.filter = 'blur(22px)'; x.fillStyle = 'rgba(25,20,12,0.9)'; x.fillRect(60, 60, W - 120, H - 120); }, 512, 512);
    for (const key of ['mcc', 'madras']) {
      const g = new THREE.Group(); g.visible = false; this.scene.add(g);
      const paper = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.85, transparent: true });
      const body = new THREE.Mesh(new THREE.BoxGeometry(C.PRINT.w, C.PRINT.h, 0.03), paper); g.add(body);
      const photoMat = new THREE.MeshBasicMaterial({ color: 0xcfc6b4, transparent: true });
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(C.PRINT.photoW, C.PRINT.photoH), photoMat); photo.position.set(0, C.PRINT.photoY, 0.017); g.add(photo);
      const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 });
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(C.PRINT.w * 1.35, C.PRINT.h * 1.4), shadowMat); shadow.position.set(0.15, -0.25, -0.9); g.add(shadow);
      this.prints[key] = { group: g, paper, photoMat, shadowMat, loaded: false };
      this._loadPhoto(key);
    }
  }

  async _loadPhoto(key) {
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    const p = this.prints[key];
    for (const url of PHOTOS[key].urls) {
      try {
        const tex = await loader.loadAsync(url);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        // "object-fit: cover" for the photo window
        const ia = tex.image.width / tex.image.height, ta = C.PRINT.photoW / C.PRINT.photoH;
        if (ia > ta) { tex.repeat.x = ta / ia; tex.offset.x = (1 - tex.repeat.x) / 2; } else { tex.repeat.y = ia / ta; tex.offset.y = (1 - tex.repeat.y) / 2; }
        p.photoMat.map = tex; p.photoMat.color.set(0xffffff); p.photoMat.needsUpdate = true; p.loaded = true; p.source = url;
        return;
      } catch (e) { /* try the next source */ }
    }
    // Graceful fallback: a printed placeholder card (no invented imagery).
    const t = softTexture((x, W, H) => {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1d3a50'); g.addColorStop(1, '#142c3e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#d9bd8c'; x.textAlign = 'center'; x.font = '600 44px Arial'; x.fillText(PHOTOS[key].label, W / 2, H / 2 - 6);
      x.font = '24px Arial'; x.fillStyle = 'rgba(246,241,230,.7)'; x.fillText('campus photograph unavailable', W / 2, H / 2 + 44);
    }, 1060, 700);
    t.colorSpace = THREE.SRGBColorSpace; p.photoMat.map = t; p.photoMat.color.set(0xffffff); p.photoMat.needsUpdate = true; p.placeholder = true;
  }

  // ---------------------------------------------------------------------------------- frame
  resize(w, h, vb) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.set(0, 0, vb.D); this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(true);
  }

  update(S, vb, t, still) {
    const cp = C.cardPose(S, vb, t, still);
    this.card.visible = cp.visible;
    this.card.position.set(...cp.pos); this.card.rotation.set(...cp.rot); this.card.scale.setScalar(cp.scale);
    // Exploded view: layers separate in depth, parts fly towards their callouts; on 'rotate' everything returns together.
    const ex = C.smooth(S.explode) * (1 - C.smooth(C.clamp(S.rotate / 0.7)));
    this.explode = ex;
    this.body.position.z = -0.9 * ex; this.back.position.z = -this.zf - 0.9 * ex;
    const partAlpha = (1 - C.clamp(S.dust * 6)) * C.clamp(S.cardIn * 3);
    this.parts.forEach((p, i) => {
      const hl = Math.sin(Math.PI * C.clamp(S['c' + (i + 1)])); // pulse while its own callout is active
      const k = ex * (1 + 0.06 * Math.sin(t * 0.9 + i * 1.7));
      p.obj.position.set(p.home[0] + p.off[0] * k, p.home[1] + p.off[1] * k + Math.sin(t * 0.8 + i) * 0.05 * ex, this.zf + 0.03 + p.off[2] * k);
      p.obj.scale.setScalar(1 + 0.18 * hl * ex);
      p.obj.rotation.set(p.off[1] * 0.08 * ex, -p.off[0] * 0.08 * ex, 0);
      const a = p.tether.geometry.attributes.position;
      a.setXYZ(0, p.home[0], p.home[1], this.zf + 0.03); a.setXYZ(1, p.obj.position.x, p.obj.position.y, p.obj.position.z); a.needsUpdate = true;
    });
    for (const m of this.partMats) m.opacity = m === this.partMats[1] ? 0.75 * ex * partAlpha : m === this.partMats[2] ? ex * partAlpha : partAlpha;
    this.orbits.forEach((o, i) => {
      const a = t * (0.35 + i * 0.12) + o.ph;
      o.bead.position.set(Math.cos(a) * o.R, Math.sin(a) * o.R * o.sq, 0);
      o.bead.material.opacity = this.orbitMat.opacity;
    });
    this.orbitMat.opacity = 0.5 * C.smooth(S.cardIn) * (1 - C.clamp(S.dust * 4));
    this.card.updateMatrixWorld(true);
    for (const m of [this.bodyMat, this.faceMat, this.backMat]) m.alphaTest = Math.max(0.001, cp.threshold);
    this.cardShadow.visible = cp.visible;
    this.cardShadow.position.set(cp.pos[0] + 0.3, cp.pos[1] - 0.42, cp.pos[2] - 1.1);
    this.cardShadow.material.opacity = 0.34 * (1 - C.clamp(cp.threshold)) * C.clamp(S.cardIn * 2);
    // slow sweeping light => a subtle moving reflection on the gold edge and clear-coat
    this.key.position.set(-4 + Math.sin(t * 0.35) * 2.2 + S.rotate * 2, 5, 7);

    // ---- gold dust
    const d = this.dust, dust = S.dust;
    this.dustPoints.visible = dust > 0 && S.swap < 0.35;
    if (this.dustPoints.visible) {
      const m = this.card.matrixWorld.elements, P = d.pos, vv = this._v;
      const cx = vb.x, cy = vb.y + C.PRINT.photoY;
      for (let i = 0; i < d.n; i++) {
        const j = i * 3, lx = d.local[j] * cp.scale, ly = d.local[j + 1] * cp.scale, lz = d.local[j + 2] * cp.scale;
        // start = point on the card's surface in world space
        const sx = m[0] * lx + m[4] * ly + m[8] * lz + m[12], sy = m[1] * lx + m[5] * ly + m[9] * lz + m[13], sz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
        const tp = C.particleProgress(dust, d.v[i]);
        if (tp <= 0) { P[j] = sx; P[j + 1] = sy; P[j + 2] = sz - 0.12; continue; } // still inside the card body
        const e = tp * tp * (3 - 2 * tp), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
        const tx = cx + d.tgt[i * 2] * C.PRINT.photoW, ty = cy + d.tgt[i * 2 + 1] * C.PRINT.photoH, tz = 0.05;
        const qx = sx + d.lift[j], qy = sy + d.lift[j + 1], qz = sz + d.lift[j + 2]; // bezier control point
        P[j] = a * sx + b * qx + c * tx; P[j + 1] = a * sy + b * qy + c * ty; P[j + 2] = a * sz + b * qz + c * tz + Math.sin(Math.PI * e) * 0.7;
        // twirl: rotate about the print centre; sin(pi*e) is 0 at both ends, so dust leaves the card surface and lands exactly on the photo
        const th = Math.sin(Math.PI * e) * d.swirl[i], cs = Math.cos(th), sn = Math.sin(th), rx = P[j] - cx, ry = P[j + 1] - cy;
        P[j] = cx + rx * cs - ry * sn; P[j + 1] = cy + rx * sn + ry * cs;
      }
      this.dustAttr.needsUpdate = true;
      this.dustMat.opacity = (1 - C.smooth((S.printA - 0.15) / 0.85)) * C.clamp(dust * 40);
    }

    // ---- education prints
    const pp = C.printPoses(S, vb, t);
    for (const key of ['mcc', 'madras']) {
      const p = this.prints[key], s = pp[key];
      p.group.visible = s.visible;
      p.group.position.set(...s.pos); p.group.rotation.set(...s.rot);
      p.paper.opacity = p.photoMat.opacity = s.opacity; p.shadowMat.opacity = 0.32 * s.opacity;
    }
  }

  /** Screen position (CSS px) of exploded part i, via THREE.Vector3.project(camera). */
  partScreen(i, w, h) {
    this._v.copy(this.parts[i].obj.position); this.card.localToWorld(this._v); this._v.project(this.camera);
    return { x: (this._v.x * 0.5 + 0.5) * w, y: (1 - (this._v.y * 0.5 + 0.5)) * h };
  }

  /** card-local point -> CSS px using THREE.Vector3.project(camera) */
  projectCardPoint(local, w, h) {
    this._v.set(local[0], local[1], local[2]); this.card.localToWorld(this._v); this._v.project(this.camera);
    return { x: (this._v.x * 0.5 + 0.5) * w, y: (1 - (this._v.y * 0.5 + 0.5)) * h, z: this._v.z };
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
