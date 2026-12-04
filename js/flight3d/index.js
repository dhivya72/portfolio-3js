import * as THREE from "three";
import { TerrainManager } from "./terrain.js?v=18-5";
import {
  DESTINATIONS,
  MountainDestinationManager,
} from "./destinations.js?v=18-5";
import { FlightPlanner, ContrailManager, GROUND } from "./flightPath.js?v=18-5";
import { AircraftController } from "./aircraft.js?v=18-5";
import { CameraController } from "./camera.js?v=18-5";
import { CloudEffectManager } from "./clouds.js?v=18-5";

const N = DESTINATIONS.length;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const deadzone = (v, dz = 0.08) =>
  Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz);

export class JourneyTimeline {
  constructor(root, hooks = {}) {
    this.root = root;
    this.hooks = hooks; // { onSelectStop(idx), onClosePage() }
    this.canvas = root.querySelector(".f3d-canvas");
    this.labelsEl = root.querySelector(".f3d-labels");

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe0ecfb, 0.0016);
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.5, 2600);

    this.hemi = new THREE.HemisphereLight(0xf2f7ff, 0x2a5fb0, 1.05);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff8ee, 2.3);
    this.sun.position.set(-170, 105, 60);
    this.sun.castShadow = true;
    this.scene.add(this.sun);

    this.terrain = new TerrainManager(this.scene, DESTINATIONS);
    this.pads = this.terrain.pads;
    this.destinations = new MountainDestinationManager(
      this.scene,
      this.labelsEl,
      this.pads,
      {
        onPick: (i) => this.pick(i),
      },
    );
    this.planner = new FlightPlanner(this.terrain, this.pads);
    this.trail = new ContrailManager(this.scene);
    this.aircraft = new AircraftController(this.scene, this.terrain);
    this.cam = new CameraController(this.camera, root, this.terrain);
    this.clouds = new CloudEffectManager(this.scene, this.pads);

    // Wide initial snowy mountain vista with the plane centered at the bottom flying north
    this.startPos = new THREE.Vector3(0, 34, 78);
    this.startTan = new THREE.Vector3(0, 0, -1);
    this.scrollLegs = this.planner.buildScrollLegs(
      this.startPos,
      this.startTan,
    );
    this.destinations.setRouteCurves(this.scrollLegs);

    this._bindUI();

    this.active = false;
    this.t = 0;
    this.w = 1;
    this.h = 1;
    this.visited = DESTINATIONS.map(() => false);
    this._spec = {
      pivot: new THREE.Vector3(),
      look: new THREE.Vector3(),
      yaw: 0,
      pitch: 0.22,
      dist: 17,
      decay: true,
    };
    this._uiKey = "";

    // Default in 3D: 'cursor' (Cursor + Keyboard). Wheel scrolling is ONLY enabled when user selects 'scroll'.
    this.controlMode = "cursor";
    this.overviewActive = true; // open on the aerial top view of the whole range
    this.pageOpen = false;
    this.boost = false;
    this.keys = new Set();
    this.inputMode = "cursor"; // whoever moved last (cursor or keys) steers
    this.overUI = true; // cursor is on a button / panel -> never steers

    // Cursor/Keyboard flight state
    this.ridePos = this.startPos.clone();
    this.rideYaw = 0;
    this.ridePitch = 0;
    this.rideSpeed = 24;
    this.rideCooldown = 0;
    this.onGround = false;
    this.currentStop = 0;

    // Autopilot leg (when user clicks a destination board/nav/pill in Cursor/TopView mode)
    this.autoLeg = null;
    this.autoT = 0;
    this.autoTarget = -1;

    this.pose = {
      pos: this.startPos.clone(),
      tangent: this.startTan.clone(),
      curv: 0,
    };
    this.aircraft.update(this.pose, 0.016);
    this.cam.snap();

    this.resize();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.root);

    this._bindControls();
  }

  _bindControls() {
    addEventListener(
      "pointermove",
      (e) => {
        this.inputMode = "cursor";
        this.overUI =
          !e.target.closest ||
          !!e.target.closest("button, a, .f3d-hud, .f3d-tools, .f3d-label");
      },
      { passive: true },
    );
    document.addEventListener("pointerleave", () => {
      this.overUI = true;
    });
    document.documentElement.addEventListener("mouseleave", () => {
      this.overUI = true;
    });
    this.root.addEventListener("pointerdown", (e) => {
      if (
        this.controlMode === "cursor" &&
        !e.target.closest("button, a, .f3d-hud, .f3d-tools")
      )
        this.boost = true;
    });
    addEventListener("pointerup", () => {
      this.boost = false;
    });

    addEventListener("keydown", (e) => {
      if (!this.active) return;
      const k = e.key.toLowerCase();
      if (e.key === "Escape" && this.pageOpen) {
        this.hooks.onClosePage?.();
        return;
      }
      if (this.pageOpen) return;
      if (
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)
      ) {
        if (this.controlMode === "cursor") e.preventDefault();
      }
      if (
        [
          "a",
          "d",
          "w",
          "s",
          "q",
          "e",
          "c",
          " ",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          "pageup",
          "pagedown",
        ].includes(k)
      )
        this.inputMode = "keys";
      this.keys.add(k);
    });
    addEventListener("keyup", (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    // Block wheel scrolling when in Cursor & Keys mode (only Scroll mode uses scroll to fly)
    addEventListener(
      "wheel",
      (e) => {
        if (!this.active) return;
        if (this.controlMode === "scroll" || this.pageOpen) return;
        if (e.ctrlKey || e.metaKey) return;
        if (e.target.closest("#flight3d, .stage")) {
          e.preventDefault();
        }
      },
      { passive: false },
    );
  }

  _bindUI() {
    const q = (s) => this.root.querySelector(s);
    this.hudEl = q(".f3d-hud");
    this.hudK = q(".f3d-hud-k");
    this.hudT = q(".f3d-hud-t");
    this.hudBar = q(".f3d-hud-bar i");
    this.stopsEl = q(".f3d-stops");
    this.hintEl = q(".f3d-hint");
    this.toolsEl = q(".f3d-tools");

    if (this.toolsEl) {
      this.toolsEl.innerHTML = `
        <button type="button" data-act="mode-cursor" class="is-active">Cursor &amp; Keys</button>
        <button type="button" data-act="mode-scroll">Scroll</button>
        <button type="button" data-act="map">Top View</button>
        <button type="button" data-act="zoomout" aria-label="Zoom out">&minus;</button>
        <button type="button" data-act="zoomin" aria-label="Zoom in">+</button>
        <button type="button" data-act="reset">Reset</button>`;
    }

    this.stopsEl.innerHTML = DESTINATIONS.map(
      (d, i) =>
        `<button type="button" class="f3d-stop" data-i="${i}"><b>${d.num}</b><span>${d.title}</span></button>`,
    ).join("");
    this.stopsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".f3d-stop");
      if (b) this.pick(+b.dataset.i);
    });

    this.toolsEl.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "mode-cursor") {
        if (this.controlMode === "cursor" && this.overviewActive)
          this.startFreeFlight();
        else this.setControlMode("cursor");
      } else if (act === "mode-scroll") this.setControlMode("scroll");
      else if (act === "map") this.overview();
      else if (act === "reset") this.resetToStart();
      else if (act === "zoomin") this.cam.zoomBy(0.8);
      else if (act === "zoomout") this.cam.zoomBy(1.25);
    });
    this.cam.onDrag = () => this.hintEl?.classList.add("is-gone");
  }

  setControlMode(mode) {
    const next = mode === "scroll" ? "scroll" : "cursor";
    if (this.controlMode === next) return;
    this.controlMode = next;
    this.overviewActive = false;
    this.autoLeg = null;

    if (next === "cursor") {
      const p = this.aircraft.root.position;
      const t = this.pose.tangent;
      this.ridePos.copy(p);
      this.ridePos.y = Math.max(
        this.ridePos.y,
        this.terrain.heightAt(p.x, p.z) + 5.0,
      );
      this.rideYaw = Math.atan2(t.x, -t.z);
      this.ridePitch = clamp(Math.asin(clamp(t.y, -0.8, 0.8)), -0.3, 0.4);
      this.rideCooldown = 2.0;
      this.onGround = false;
      this.cam.resetView();
    }
    this._refreshToolButtons();
  }

  _refreshToolButtons() {
    this.toolsEl
      ?.querySelector('[data-act="mode-cursor"]')
      ?.classList.toggle("is-active", this.controlMode === "cursor");
    this.toolsEl
      ?.querySelector('[data-act="mode-scroll"]')
      ?.classList.toggle("is-active", this.controlMode === "scroll");
    this.toolsEl
      ?.querySelector('[data-act="map"]')
      ?.classList.toggle("is-active", this.overviewActive);
  }

  /** Choose any destination: in Scroll mode scrolls smoothly there; in Cursor/TopView mode flies there over the hills! */
  pick(idx) {
    if (idx < 0 || idx >= N) return;
    this.overviewActive = false;
    this._refreshToolButtons();

    if (this.controlMode === "scroll") {
      this.hooks.onSelectStop?.(idx, true);
      return;
    }

    if (this.pageOpen) this.hooks.onClosePage?.();
    const from = {
      pos: this.aircraft.root.position.clone(),
      tan: this.pose.tangent.clone(),
      onGround: this.onGround,
    };
    this.autoLeg = this.planner.cruiseToPad(idx, from, 40);
    this.autoT = 0;
    this.autoTarget = idx;
    this.onGround = false;
    this.cam.resetView();
  }

  /** Lift off cleanly from a pad after closing a portfolio page in Cursor/Keys mode */
  resumeFromStop(idx) {
    this.autoLeg = null;
    this.overviewActive = false;
    this.onGround = false;
    if (idx >= 0 && idx < N) {
      const pad = this.pads[idx];
      this.ridePos.set(pad.x, pad.y + 8, pad.z);
    }
    this.rideCooldown = 2.6;
    this.cam.resetView();
  }

  overview() {
    this.overviewActive = !this.overviewActive;
    this.cam.resetView();
    if (!this.overviewActive && this.controlMode === "cursor" && !this.autoLeg)
      this._syncRideFromPlane();
    this._refreshToolButtons();
  }

  /** Leave the top view and take the controls from wherever the plane is hovering */
  startFreeFlight() {
    this.overviewActive = false;
    this._syncRideFromPlane();
    this.rideCooldown = 1.2;
    this.cam.resetView();
    this._refreshToolButtons();
  }

  _syncRideFromPlane() {
    this.ridePos.copy(this.aircraft.root.position);
    this.ridePos.y = Math.max(
      this.ridePos.y,
      this.terrain.heightAt(this.ridePos.x, this.ridePos.z) + 5.0,
    );
  }

  /** Back to the opening shot: plane at the bottom centre, whole range in view */
  resetToStart() {
    this.autoLeg = null;
    this.onGround = false;
    this.ridePos.copy(this.startPos);
    this.rideYaw = 0;
    this.ridePitch = 0;
    this.rideSpeed = 24;
    this.rideCooldown = 1.2;
    this.currentStop = 0;
    this.overviewActive = true;
    this.pose = {
      pos: this.startPos.clone(),
      tangent: this.startTan.clone(),
      curv: 0,
    };
    this.aircraft.update(this.pose, 0.016);
    this.cam.resetView();
    this._refreshToolButtons();
  }

  /** Plane waits at the start (gentle hover) while the top view is showing */
  _holdAtStart(dt) {
    const fwd = new THREE.Vector3(
      Math.sin(this.rideYaw),
      0,
      -Math.cos(this.rideYaw),
    );
    const bob = Math.sin(this.t * 1.4) * 0.5;
    this.pose = {
      pos: new THREE.Vector3(
        this.ridePos.x,
        this.ridePos.y + bob,
        this.ridePos.z,
      ),
      tangent: fwd,
      curv: 0,
    };
  }

  resize() {
    this.w = this.root.clientWidth || innerWidth;
    this.h = this.root.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  setActive(on) {
    this.active = on;
    if (on) {
      this.resize();
      this.cam.snap();
      this._refreshToolButtons();
    }
  }

  getScreenPoint(i) {
    const pad = this.pads[i] || this.aircraft.root.position;
    return this.destinations.projectScreen(this.camera, pad);
  }

  _stepCursorAndKeys(dt, pointer) {
    // If autopilot is flying to a chosen destination, check if user overrides with keyboard
    const kTurn =
      (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
      (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
    const kThrust =
      (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0) -
      (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0);
    const kClimb =
      (this.keys.has(" ") || this.keys.has("q") || this.keys.has("pageup")
        ? 1
        : 0) -
      (this.keys.has("c") || this.keys.has("e") || this.keys.has("pagedown")
        ? 1
        : 0);

    if (this.autoLeg) {
      if (kTurn !== 0 || kThrust !== 0) {
        // User took manual keyboard control mid-flight
        this.ridePos.copy(this.aircraft.root.position);
        const t = this.pose.tangent;
        this.rideYaw = Math.atan2(t.x, -t.z);
        this.ridePitch = clamp(Math.asin(clamp(t.y, -0.8, 0.8)), -0.35, 0.45);
        this.autoLeg = null;
      } else {
        this.autoT += dt / this.autoLeg.dur;
        const frac = Math.min(1, this.autoT);
        this.pose = this.planner.sampleLeg(this.autoLeg, frac, this.onGround);
        this.currentStop = this.autoTarget;
        this.ridePos.copy(this.pose.pos);
        if (frac >= 1) {
          const landedIdx = this.autoTarget;
          this.autoLeg = null;
          this.onGround = true;
          this.visited[landedIdx] = true;
          this.hooks.onSelectStop?.(landedIdx, true);
        }
        return;
      }
    }

    this.rideCooldown = Math.max(0, this.rideCooldown - dt);
    // Keys win while they are being used; the cursor only steers after it moves again, and never over buttons/panels.
    const curOK = this.inputMode === "cursor" && !this.overUI;
    const shape = (v) => {
      const d = deadzone(v, 0.14);
      return Math.sign(d) * Math.pow(Math.abs(d), 1.35);
    };
    const sx = kTurn !== 0 ? kTurn : curOK ? shape(pointer.x) : 0;
    const sy = kClimb !== 0 ? kClimb : curOK ? shape(pointer.y) : 0;

    // Keep within the 640x640 mountain range gently
    const r = Math.hypot(this.ridePos.x, this.ridePos.z);
    let yawRate = sx * 1.45;
    if (r > 245) {
      const toCenterYaw = Math.atan2(-this.ridePos.x, this.ridePos.z);
      const diff = Math.atan2(
        Math.sin(toCenterYaw - this.rideYaw),
        Math.cos(toCenterYaw - this.rideYaw),
      );
      yawRate += diff * 1.3;
    }

    this.rideYaw += yawRate * dt;
    const targetPitch = clamp(sy * 0.55, -0.45, 0.52);
    this.ridePitch += (targetPitch - this.ridePitch) * (1 - Math.exp(-dt * 5));

    const targetSpeed = this.boost || kThrust > 0 ? 44 : kThrust < 0 ? 12 : 26;
    this.rideSpeed += (targetSpeed - this.rideSpeed) * (1 - Math.exp(-dt * 4));

    const cp = Math.cos(this.ridePitch);
    const fwd = new THREE.Vector3(
      Math.sin(this.rideYaw) * cp,
      Math.sin(this.ridePitch),
      -Math.cos(this.rideYaw) * cp,
    ).normalize();

    this.ridePos.addScaledVector(fwd, this.rideSpeed * dt);

    const groundMin =
      this.terrain.heightAt(this.ridePos.x, this.ridePos.z) + 2.6;
    if (this.ridePos.y < groundMin) {
      this.ridePos.y = groundMin;
      if (this.ridePitch < 0) this.ridePitch *= 0.6;
    }
    this.ridePos.y = Math.min(this.ridePos.y, 118);

    this.pose = {
      pos: this.ridePos.clone(),
      tangent: fwd,
      curv: yawRate * 0.08,
    };

    let nearest = 0,
      bestD = Infinity;
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const d = Math.hypot(this.ridePos.x - p.x, this.ridePos.z - p.z);
      if (d < bestD) {
        bestD = d;
        nearest = i;
      }
    }
    this.currentStop = nearest;

    if (
      this.rideCooldown <= 0 &&
      bestD < 8.5 &&
      Math.abs(this.ridePos.y - this.pads[nearest].y) < 12
    ) {
      this.onGround = true;
      this.visited[nearest] = true;
      this.hooks.onSelectStop?.(nearest, true);
    }
  }

  _syncUI(activeIdx, frac) {
    const mode = this.overviewActive
      ? "overview"
      : this.autoLeg
        ? "auto"
        : this.controlMode;
    const key = `${mode}|${activeIdx}|${this.visited.join("")}`;
    if (key !== this._uiKey) {
      this._uiKey = key;
      const d = DESTINATIONS[activeIdx] || DESTINATIONS[0];

      if (mode === "overview") {
        this.hudK.textContent = "Top View";
        this.hudT.textContent =
          "Click a peak to fly there · or press Cursor & Keys to steer yourself";
      } else if (mode === "auto") {
        this.hudK.textContent = "Flying to Destination";
        this.hudT.innerHTML = `En route to <em>${d.num} ${d.title}</em>`;
      } else if (mode === "cursor") {
        this.hudK.textContent = "Cursor & Keys";
        this.hudT.innerHTML = `Steer toward the lines &middot; Nearest hill: <em>${d.num} ${d.title}</em>`;
      } else {
        this.hudK.textContent = "Scroll Flight";
        this.hudT.innerHTML = `Scroll to fly hill to hill &middot; Next: <em>${d.num} ${d.title}</em>`;
      }

      if (this.hintEl) {
        this.hintEl.textContent =
          mode === "cursor"
            ? "Cursor or WASD/Arrows to steer · Space/C altitude · Click Top View to pick a hill"
            : mode === "scroll"
              ? "Scroll wheel to fly from hill to hill and open each page"
              : "Click any destination to fly there";
      }

      this.hudBar.parentElement.classList.toggle(
        "is-off",
        mode !== "scroll" && mode !== "auto",
      );
      this.stopsEl.querySelectorAll(".f3d-stop").forEach((el, i) => {
        el.classList.toggle("is-visited", this.visited[i]);
        el.classList.toggle("is-now", i === activeIdx);
      });
      this._refreshToolButtons();
    }
    if (mode === "scroll" || mode === "auto") {
      this.hudBar.style.transform = `scaleX(${clamp(mode === "auto" ? this.autoT : frac).toFixed(3)})`;
    }
  }

  render(dt = 0.016, S = null, pointer = { x: 0, y: 0 }) {
    if (!this.active) return { openIdx: -1, pageFrac: 0 };
    dt = Math.min(dt, 0.1);
    this.t += dt;

    // Detect if a portfolio page is currently open
    let openIdx = -1,
      pageFrac = 0;
    if (S) {
      for (let i = 0; i < N; i++) {
        const p = S["page" + i] || 0;
        if (p > 0.001 && (p < 0.999 || i === N - 1)) {
          openIdx = i;
          pageFrac = p;
          break;
        }
      }
    }
    this.pageOpen = openIdx >= 0;

    let activeIdx = this.currentStop,
      frac = 0,
      landed = false;

    if (this.controlMode === "cursor") {
      if (!this.pageOpen) {
        if (this.overviewActive && !this.autoLeg) this._holdAtStart(dt);
        else this._stepCursorAndKeys(dt, pointer);
      }
      activeIdx = this.currentStop;
      landed = this.onGround || this.pageOpen;
    } else if (S) {
      for (let i = 0; i < N; i++) {
        if ((S["fly" + i] || 0) >= 0.999) this.visited[i] = true;
      }
      const res = this.planner.sampleScrollState(this.scrollLegs, S);
      this.pose = res.pose;
      activeIdx = res.idx;
      frac = res.frac;
      landed = res.landed;
      this.currentStop = activeIdx;
    }

    let nearPad = Infinity;
    for (const pad of this.pads)
      nearPad = Math.min(
        nearPad,
        Math.hypot(this.pose.pos.x - pad.x, this.pose.pos.z - pad.z),
      );
    const minClear = 0.9 + 2.1 * smooth(4, 15, nearPad);

    const steered = this.aircraft.update(this.pose, dt, minClear);
    const acPos = this.aircraft.root.position;
    this.trail.update(this.t, acPos, steered.tangent, steered.right, !landed);

    this.clouds.update(
      this.t,
      dt,
      landed ? activeIdx : -1,
      landed ? 1 : 0,
      [1, 0, 0, 0],
      this.overviewActive ? 0.3 : 1,
    );

    const topHold = this.overviewActive && !this.autoLeg;
    this.destinations.updateGuides(
      acPos,
      activeIdx,
      this.controlMode === "cursor" || this.overviewActive,
      this.pageOpen || topHold,
    );
    this.destinations.setRouteOpacity(this.overviewActive ? 0.95 : 0.4);

    // keep the far range readable from the high top-view camera; plane drawn larger there
    const fogTarget = this.overviewActive
      ? Math.min(0.0016, 0.5 / Math.max(1, this._spec.dist * this.cam.zoom))
      : 0.0016;
    this.scene.fog.density +=
      (fogTarget - this.scene.fog.density) * (1 - Math.exp(-dt * 3));
    const acScale = this.overviewActive ? 2.6 : 1;
    const curScale = this.aircraft.root.scale.x;
    this.aircraft.root.scale.setScalar(
      curScale + (acScale - curScale) * (1 - Math.exp(-dt * 4)),
    );

    const s = this._spec;
    const tan = this.pose.tangent;
    const behind = Math.atan2(-tan.x, -tan.z);
    if (this.overviewActive) {
      // Aerial top view of the whole range (like the 2D map): all five peaks left->right, plane bottom-centre
      const aspect = this.w / Math.max(1, this.h);
      s.pivot.set(0, 0, -25);
      s.yaw = pointer.x * 0.05;
      s.pitch = 0.95 - pointer.y * 0.03;
      s.dist = clamp(500 * Math.max(1, 1.45 / aspect), 500, 1250);
      s.decay = false;
      s.look.set(0, 0, -25);
    } else if (this.controlMode === "cursor" && !this.autoLeg) {
      s.pivot.copy(acPos);
      s.yaw = behind;
      s.pitch = clamp(0.3 - this.ridePitch * 0.35, 0.1, 0.6);
      s.dist = 21;
      s.decay = true;
      s.look.copy(acPos).addScaledVector(tan, 16);
    } else {
      s.pivot.copy(acPos);
      s.yaw = behind + pointer.x * 0.1;
      s.pitch = landed ? 0.26 : 0.3 - pointer.y * 0.05;
      s.dist = landed ? 15 : 23;
      s.decay = true;
      const pad = this.pads[activeIdx];
      s.look
        .copy(acPos)
        .addScaledVector(tan, 12)
        .lerp(pad, landed ? 0.18 : 0.25);
    }

    this.cam.locked = this.pageOpen;
    this.cam.update(dt, s);

    const view =
      this.overviewActive || (this.controlMode === "cursor" && !this.autoLeg)
        ? { mode: "all", idx: activeIdx }
        : { mode: "target", idx: activeIdx };
    this.destinations.update(
      this.camera,
      this.w,
      this.h,
      this.t,
      view,
      this.visited,
    );

    this._syncUI(activeIdx, this.autoLeg ? this.autoT : frac);
    this.renderer.render(this.scene, this.camera);
    return { openIdx, pageFrac };
  }
}
