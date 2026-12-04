import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class CameraController {
  constructor(camera, dom, terrain) {
    this.camera = camera;
    this.dom = dom;
    this.terrain = terrain;
    this.pos = new THREE.Vector3(0, 32, 260);
    this.look = new THREE.Vector3(0, 22, 180);
    this._desired = new THREE.Vector3();
    this._dLook = new THREE.Vector3();
    this.yawOff = 0;
    this.pitchOff = 0;
    this.zoom = 1;
    this.idle = 0;
    this.dragging = false;
    this.hasDragged = false;
    this.locked = false;
    this.onDrag = null;
    this._last = { x: 0, y: 0 };
    this._snap = true;
    this._bind();
  }

  _bind() {
    const el = this.dom;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, .f3d-hud, .f3d-tools')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.dragging = true;
      this._last = { x: e.clientX, y: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add('is-dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this._last.x, dy = e.clientY - this._last.y;
      this._last = { x: e.clientX, y: e.clientY };
      this.yawOff -= dx * 0.0055;
      this.pitchOff = clamp(this.pitchOff + dy * 0.0045, -1.3, 1.3);
      this.idle = 0;
      if (!this.hasDragged && Math.abs(dx) + Math.abs(dy) > 2) { this.hasDragged = true; this.onDrag?.(); }
    });
    const end = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.idle = 0;
      el.classList.remove('is-dragging');
      try { el.releasePointerCapture(e.pointerId); } catch {}
    };
    el.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (this.locked) return;
      this.zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012));
      this.idle = 0;
    }, { passive: false });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  resetView() { this.yawOff = 0; this.pitchOff = 0; this.zoom = 1; }
  zoomBy(f) { this.zoom = clamp(this.zoom * f, 0.5, 1.8); }
  snap() { this._snap = true; }

  update(dt, v) {
    this.idle += dt;
    if (!this.dragging && v.decay && this.idle > 2.4) {
      const k = Math.exp(-dt * 1.3);
      this.yawOff *= k; this.pitchOff *= k;
    }
    const yaw = v.yaw + this.yawOff;
    const pitch = clamp(v.pitch + this.pitchOff, 0.04, 1.5);
    const dist = v.dist * this.zoom;
    const cp = Math.cos(pitch);
    this._desired.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp).multiplyScalar(dist).add(v.pivot);
    if (this.terrain && dist < 120) {
      this._desired.y = Math.max(this._desired.y, this.terrain.heightAt(this._desired.x, this._desired.z) + 3.5);
    }
    this._dLook.copy(v.look);

    if (this._snap) {
      this._snap = false;
      this.pos.copy(this._desired); this.look.copy(this._dLook);
    } else {
      const k = 1 - Math.exp(-dt * (this.dragging ? 14 : 4.5));
      this.pos.lerp(this._desired, k);
      this.look.lerp(this._dLook, k);
    }
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }
}