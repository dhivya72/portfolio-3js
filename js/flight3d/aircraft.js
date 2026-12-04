import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class AircraftController {
  constructor(scene, terrain) {
    this.terrain = terrain;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.model = null;
    this.ready = false;
    this._init = false;

    this._m = new THREE.Matrix4();
    this._qTarget = new THREE.Quaternion();
    this._qBank = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._right = new THREE.Vector3();
    this._wingVec = new THREE.Vector3();
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._bank = 0;

    new GLTFLoader().load('./assets/models/aircraft.glb', (gltf) => {
      const m = gltf.scene;
      const box = new THREE.Box3().setFromObject(m);
      const ctr = box.getCenter(new THREE.Vector3());
      const sz = box.getSize(new THREE.Vector3());
      m.position.sub(ctr);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      const holder = new THREE.Group();
      holder.add(m);
      holder.rotation.y = Math.PI / 2;
      const scale = 4.6 / (Math.max(sz.x, sz.z) || 1);
      holder.scale.setScalar(scale);
      this.root.add(holder);
      this.model = holder;
      this.ready = true;
    });
  }

  /**
   * Autopilot: the pose comes from the flight planner (leg / loiter / parked).
   * minClear = lowest allowed height above terrain (small when taking off / landing on a pad).
   */
  update(pose, dt, minClear = 2.8) {
    const pos = pose.pos.clone();
    if (this.terrain) {
      const minY = this.terrain.heightAt(pos.x, pos.z) + minClear;
      if (pos.y < minY) pos.y = minY;
    }

    if (!this._init) {
      this._init = true;
      this.root.position.copy(pos);
    } else {
      this.root.position.lerp(pos, 1 - Math.exp(-dt * 14));
    }

    const tan = pose.tangent;
    this._right.crossVectors(tan, this._up).normalize();
    const targetLook = this.root.position.clone().add(tan);
    this._m.lookAt(targetLook, this.root.position, this._up);
    this._qTarget.setFromRotationMatrix(this._m);

    // +curv = turning right -> bank right (right wing down)
    const targetBank = THREE.MathUtils.clamp((pose.curv || 0) * 6.5, -0.6, 0.6);
    this._bank += (targetBank - this._bank) * (1 - Math.exp(-dt * 5));
    this._qBank.setFromAxisAngle(this._zAxis, this._bank);
    this._qTarget.multiply(this._qBank);

    this.root.quaternion.slerp(this._qTarget, 1 - Math.exp(-dt * 8));
    this._wingVec.set(1, 0, 0).applyQuaternion(this.root.quaternion).normalize();

    return { tangent: tan, right: this._wingVec };
  }
}
