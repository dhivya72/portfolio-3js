import * as THREE from 'three';

function makeSoftCircleTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.45, 'rgba(244, 250, 255, 0.45)');
  g.addColorStop(1, 'rgba(230, 244, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class CloudEffectManager {
  constructor(scene, pads = []) {
    this.tex = makeSoftCircleTexture(128);
    this.clusters = [];
    this.corridor = [];

    for (let i = 0; i < 28; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const bx = -180 + ((i * 53) % 360);
      const by = 42 + (i % 5) * 6;
      const bz = 180 - i * 14;
      sp.position.set(bx, by, bz);
      const sz = 28 + (i % 4) * 8;
      sp.scale.set(sz * 1.9, sz * 0.9, 1);
      scene.add(sp);
      this.corridor.push({ sp, bx, by, bz, phase: i * 1.1 });
    }

    // Low cloud banks wrapping the outer ranges (the soft white clouds at the bottom of the 2D map)
    this.banks = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.11;
      const rad = 235 + (i % 4) * 22;
      const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, opacity: 0.5, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      const bx = Math.sin(a) * rad * 1.05, bz = Math.cos(a) * rad * 0.9 - 10, by = 10 + (i % 5) * 4;
      sp.position.set(bx, by, bz);
      const sz = 70 + (i % 4) * 22;
      sp.scale.set(sz * 1.8, sz * 0.8, 1);
      scene.add(sp);
      this.banks.push({ sp, bx, by, bz, phase: i * 0.7 });
    }

    pads.forEach((pad, idx) => {
      const grp = new THREE.Group();
      const puffs = [];
      for (let k = 0; k < 10; k++) {
        const mat = new THREE.SpriteMaterial({
          map: this.tex,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        const side = k % 2 === 0 ? -1 : 1;
        const bx = pad.x + side * (4 + (k % 5) * 2.2);
        const by = pad.y + 2.5 + (k % 3) * 1.8;
        const bz = pad.z + ((k - 5) * 2.2);
        sp.position.set(bx, by, bz);
        const sz = 14 + (k % 4) * 4;
        sp.scale.set(sz * 1.5, sz, 1);
        grp.add(sp);
        puffs.push({ sp, bx, by, bz, side, phase: k * 0.9 + idx });
      }
      scene.add(grp);
      this.clusters.push({ puffs, part: 0 });
    });

    const SNOW_N = 900;
    const sPos = new Float32Array(SNOW_N * 3);
    for (let i = 0; i < SNOW_N; i++) {
      sPos[i * 3]     = (Math.random() - 0.5) * 460;
      sPos[i * 3 + 1] = Math.random() * 95;
      sPos[i * 3 + 2] = (Math.random() - 0.5) * 460;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      map: this.tex,
      color: 0xffffff,
      size: 1.05,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.snow = new THREE.Points(snowGeo, this.snowMat);
    scene.add(this.snow);
  }

  update(t, dt, activeIdx, nearStrength, _w = [1, 0, 0, 0], fade = 1) {
    this.corridor.forEach((c) => {
      c.sp.position.x = c.bx + Math.sin(t * 0.18 + c.phase) * 6;
      c.sp.material.opacity = 0.12 * fade;
    });

    this.banks.forEach((c) => {
      c.sp.position.x = c.bx + Math.sin(t * 0.12 + c.phase) * 9;
      c.sp.material.opacity = 0.5 * (0.35 + 0.65 * fade);
    });

    this.clusters.forEach((c, i) => {
      const targetPart = i === activeIdx ? nearStrength : 0;
      c.part += (targetPart - c.part) * (1 - Math.exp(-dt * 4));
      c.puffs.forEach((p) => {
        const drift = Math.sin(t * 0.35 + p.phase) * 1.8;
        p.sp.position.x = p.bx + p.side * c.part * 16 + drift;
        p.sp.position.y = p.by + c.part * 2.2;
        p.sp.material.opacity = 0.35 * fade * (1 - c.part * 0.5);
      });
    });

    this.snowMat.color.setHex(0xffffff);
    const fallSpeed = 3.4;
    const arr = this.snow.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * fallSpeed;
      arr[i] += Math.sin(t * 0.6 + i) * dt * 0.6;
      if (arr[i + 1] < -2) arr[i + 1] = 92;
    }
    this.snowMat.opacity = 0.72 * (0.4 + 0.6 * fade);
    this.snow.geometry.attributes.position.needsUpdate = true;
  }
}