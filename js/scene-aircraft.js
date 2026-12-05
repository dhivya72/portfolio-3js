// World A — the supplied aircraft GLB, plus the hero layer (halftone portrait + ribbon + banner) that shares its scene.
// All poses come from choreo.js; this file only applies them to THREE objects.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectPassengerWindows } from './windows.js';
import * as C from './choreo.js';
import { HeroLayer } from './scene-hero.js';

// Measured from assets/models/aircraft.glb (see README). Used ONLY if runtime detection finds nothing.
export const FALLBACK_WINDOW = {
  center: [-2.4625, 0.7398, 1.2511], normal: [0, 0.2042, 0.9789], up: [0, 0.9789, -0.2042], right: [1, 0, 0],
  width: 0.3106, height: 0.4793,
  outline: [[-0.1553, -0.0003], [-0.1521, -0.1151], [-0.1298, -0.2004], [-0.0744, -0.2347], [0, -0.2397], [0.0744, -0.2347], [0.1298, -0.2004], [0.1521, -0.1151], [0.1553, -0.0003], [0.1521, 0.1146], [0.1298, 0.2003], [0.0744, 0.2347], [0, 0.2397], [-0.0744, 0.2347], [-0.1298, 0.2003], [-0.1521, 0.1146]],
};
export const FALLBACK_PIVOT = [2.2, 1.8514, -0.002];
const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _e = new THREE.Euler();
const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);
const WINDOW_INDEX = 3; // 4th pane from the nose on the +Z side (the side the camera sees on the return flight)

export class AircraftScene {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }));
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(C.FOV_A, 1, 0.1, 500);
    this.scene.add(new THREE.HemisphereLight(0xfff8ed, 0x293d4a, 1.6));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(-8, 12, 12); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdce9ef, 1.0); fill.position.set(9, 3, -8); this.scene.add(fill);

    // rig: world pose of the aircraft (position, yaw, growing scale). bank: cosmetic pitch + roll about the aircraft's own axes.
    // world = rig.position + scale * Ry(yaw) * (q - pivot)  == choreo.toWorld()
    this.rig = new THREE.Group(); this.scene.add(this.rig);
    this.bank = new THREE.Group(); this.rig.add(this.bank);
    this.pivot = FALLBACK_PIVOT.slice();
    this.window = FALLBACK_WINDOW;
    this.windowSource = 'fallback';
    this.ready = false; this.failed = false;
    this.glass = [];
    this.bankSign = -1;   // the exit is a right turn (heading +Z -> -X): the left wing (model +Z) comes up
    this.rig.visible = false;
    this.hero = new HeroLayer(this.scene, this.camera);
  }

  /** Loads the GLB, detects the real passenger windows from its glass geometry. */
  load(url, onProgress) {
    return new Promise((resolve) => {
      new GLTFLoader().load(
        url,
        (gltf) => {
          try {
            const model = gltf.scene;
            model.updateMatrixWorld(true); // identity placement => model space == the GLB's own coordinates
            const box = new THREE.Box3().setFromObject(model), ctr = new THREE.Vector3(); box.getCenter(ctr);
            this.pivot = [ctr.x, ctr.y, ctr.z];
            const sz = new THREE.Vector3(); box.getSize(sz); this.modelSize = { x: sz.x, y: sz.y, z: sz.z };
            this._detectWindows(model);
            model.position.set(-ctr.x, -ctr.y, -ctr.z);
            this.bank.add(model);
            this.model = model; this.ready = true;
          } catch (e) { console.error('Aircraft post-processing failed:', e); this.failed = true; }
          resolve(!this.failed);
        },
        (e) => onProgress && onProgress(e.total ? e.loaded / e.total : e.loaded / 2788588),
        (e) => { console.error('Aircraft GLB failed to load:', e); this.failed = true; resolve(false); },
      );
    });
  }

  _detectWindows(model) {
    const found = { left: [], right: [] };
    model.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const isGlass = mats.some((m) => m && /стекл|glass|window/i.test(m.name || ''));
      o.castShadow = o.receiveShadow = false;
      if (!isGlass) return;
      // Tint the (originally opaque olive) glass so it reads as a dark cabin window.
      this.glass.push(o);
      o.material = new THREE.MeshPhysicalMaterial({ color: 0x0d1c28, roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, transparent: true });
      const pos = o.geometry.attributes.position, flat = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { flat[i * 3] = pos.getX(i); flat[i * 3 + 1] = pos.getY(i); flat[i * 3 + 2] = pos.getZ(i); }
      const w = detectPassengerWindows(flat, o.geometry.index ? o.geometry.index.array : null, o.matrixWorld.elements);
      found.left.push(...w.left); found.right.push(...w.right);
    });
    found.right.sort((a, b) => a.center[0] - b.center[0]);
    if (found.right.length > WINDOW_INDEX) { this.window = found.right[WINDOW_INDEX]; this.windowSource = 'glb'; this.windowCount = [found.left.length, found.right.length]; }
    else console.warn('No passenger windows detected in the GLB; using the measured fallback window.');
  }

  /** vm = choreo.viewA(aspect). The camera is static for the whole chapter, so it is placed once per resize. */
  resize(w, h, vm) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    const k = this.camera, cam = C.cameraA(vm);
    k.aspect = w / h; k.fov = cam.fov; k.near = cam.near; k.far = cam.far; k.updateProjectionMatrix();
    k.position.set(...cam.pos); k.up.set(...cam.up); k.lookAt(...cam.target); k.updateMatrixWorld(true);
    this.hero.layout(vm);
  }

  /**
   * Runway page. The aircraft lives in a camera-aligned frame, in FRONT of the swollen portal card, so that screen
   * fractions from choreo.runwayState map 1:1 to pixels. Model: nose -X, up +Y. We want nose -> screen-up with the
   * roof facing the camera:  Rz(-90deg) * Rx(+90deg); then heading (veer), bank (roll about the nose) and tilt are added.
   */
  update(S, vm, pointer = { x: 0, y: 0 }) {
    const rs = C.runwayState(S, vm.aspect, pointer.x, pointer.y);
    this.rig.visible = this.ready && rs.visible && !!this.hero.flat;
    this.pose = rs;
    if (!this.rig.visible) return rs;
    const f = this.hero.flat, d = vm.D * 0.3, halfH = d * vm.tanH, halfW = halfH * vm.aspect;
    const sx = (rs.x - 0.5) * 2 * halfW, sy = (0.5 - rs.y) * 2 * halfH;
    const cam = this.camera, dir = _dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.rig.position.copy(cam.position).addScaledVector(dir, d).addScaledVector(_right.setFromMatrixColumn(cam.matrixWorld, 0), sx).addScaledVector(_up.setFromMatrixColumn(cam.matrixWorld, 1), sy);
    // size: ~30 % of the screen height long, never wider than ~26 % of the screen width
    const sz = this.modelSize || { x: 26.25, z: 24 };
    const sc = Math.min((0.16 * 2 * halfH) / sz.x, ((vm.aspect >= 1 ? 0.12 : 0.2) * 2 * halfW) / sz.z);   // smaller than before: it has to fly the loops
    const grow = C.smooth(C.clamp((1.2 - rs.y) / 0.16));   // eases in as it rises out of the bottom edge
    this.rig.scale.setScalar(sc * (0.82 + 0.18 * grow) * Math.max(0.001, rs.appear ?? 1));
    _q.copy(cam.quaternion);
    _e.set(Math.PI / 2, 0, -Math.PI / 2, 'ZYX'); _q1.setFromEuler(_e);                 // base attitude (nose up, roof to camera)
    _q2.setFromAxisAngle(_Z, -rs.heading); _q3.setFromAxisAngle(_Y, rs.bank);            // veer about the view axis, roll about the nose
    _q4.setFromAxisAngle(_X, -rs.tilt);                                                   // lean the nose into the screen
    this.rig.quaternion.copy(_q).multiply(_q2).multiply(_q4).multiply(_q3).multiply(_q1);
    this.bank.rotation.set(0, 0, 0);
    return rs;
  }

  /** Screen position (px) of the aircraft centre, tip and tail, for the DOM connectors / trail. */
  planeScreen(W, H) {
    const rs = this.pose; if (!rs) return null;
    return { x: rs.x * W, y: rs.y * H, noseY: (rs.y - 0.15) * H, tailY: (rs.y + 0.15) * H };
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
