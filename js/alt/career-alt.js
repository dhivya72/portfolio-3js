// Alternative "Experience" view: physical 3D company cards (the five companies, repeated) in a curved row that drifts
// right to left forever. Drag it, fling it, hover a card to pop it forward with parallax.
// Click one: it leaves the formation, turns to the camera, the camera zooms in and a brand universe fades in behind it
// while the details are revealed on the right. Back: everything returns to its exact original pose.
//
// Architecture: ONE renderer, ONE scene, ONE ticker.
//   CursorController (pointer + velocity) -> CardController (tilt / float / hover) and CameraController (parallax)
//   Transitions (select / back / intro) are the only code that tweens poses; they run through AltState so two
//   transitions can never overlap (clicks are ignored unless the state is IDLE, "back" only in DETAIL).
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  CursorController,
  CameraController,
  CardController,
  DetailUI,
} from "./controllers.js";
import { ENV_BUILDERS, setOpacity } from "./envs.js";
import * as F from "./fan.js";
import { BRANDS } from "./brands.js";

const gsap = window.gsap;
const { ST } = F;

export class CareerAlt {
  constructor(root) {
    this.root = root;
    this.canvas = root.querySelector("#altGL");
    this.scrim = root.querySelector("#altScrim");
    this.head = root.querySelector("#altHead");
    this.backBtn = root.querySelector("#altBack");
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    }));
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.environment = new THREE.PMREMGenerator(r).fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.camera = new THREE.PerspectiveCamera(F.FOV, 1, 0.1, 200);
    this._lights();
    this._shadowCatcher();

    this.state = new F.AltState();
    this.cursor = new CursorController(root);
    this.cam = new CameraController(this.camera);
    this.cards = new CardController(this.scene, r);
    this.ui = new DetailUI(root);
    this.ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this.envs = {};
    this.activeEnv = null;
    this.envFade = { v: 0 };
    this._envLast = -1;
    this.hover = -1;
    this.sel = -1;
    this.tl = null;
    this.scroll = 0;
    this.vel = 0;
    this.speedK = 1;
    this.enter = { v: 0 };
    this.drag = { on: false, id: -1, x: 0, t: 0, moved: 0, last: 0 };
    this._noClick = false;
    this.visible = true;
    this.shown = false;
    this.active = false;
    this.introStarted = false;
    this.aspect = 16 / 9;
    this.lightK = 0;
    this._v = new THREE.Vector3();

    this.cards.layout(this.aspect);
    this._resize();
    this.cards.snapAllHome();
    this.cards.cards.forEach((c) =>
      Object.assign(c.pose, F.retreatPose(c.home)),
    );
    this._bind();
    this._a11y();
    this._tick = (time, delta) => this.tick(time, Math.min(0.05, delta / 1000));
    gsap.ticker.add(this._tick);
  }

  // ---- scene furniture -------------------------------------------------------------------------------------------
  _lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffffff, 0x1c1e26, 0.85));
    const key = (this.key = new THREE.DirectionalLight(0xfff3e2, 2.6));
    key.position.set(-7, 10, 14);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, {
      left: -16,
      right: 16,
      top: 12,
      bottom: -12,
      near: 1,
      far: 50,
    });
    key.shadow.camera.updateProjectionMatrix();
    s.add(key);
    this.hoverLight = new THREE.PointLight(0xffffff, 0, 0, 2);
    s.add(this.hoverLight);
    // two fixed accent lights: the active brand universe drives their colour / position / intensity (fixed count => no recompiles)
    this.accA = new THREE.PointLight(0xffffff, 0, 0, 2);
    this.accB = new THREE.PointLight(0xffffff, 0, 0, 2);
    s.add(this.accA, this.accB);
  }
  _shadowCatcher() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 80),
      new THREE.ShadowMaterial({ opacity: 0.12 }),
    );
    this.shadowCatcher = m;
    m.position.z = -1.6;
    m.receiveShadow = true;
    this.scene.add(m);
  }
  _env(id) {
    if (!this.envs[id]) {
      const e = ENV_BUILDERS[id]();
      e.group.visible = false;
      this.scene.add(e.group);
      this.envs[id] = e;
      setOpacity(e.group, 0);
    }
    return this.envs[id];
  }

  // ---- events ----------------------------------------------------------------------------------------------------
  _bind() {
    this.ro = new ResizeObserver(() => this._resize());
    this.ro.observe(this.root);
    this.root.addEventListener("click", (e) => {
      if (e.target.closest(".alt-back")) return;
      if (this._noClick) {
        this._noClick = false;
        return;
      } // that was the end of a drag, not a click
      if (!this.state.is(ST.IDLE)) return;
      const i = this._pick(e.clientX, e.clientY);
      if (i >= 0) this.select(i);
    });
    this.backBtn.addEventListener("click", () => this.back());
    // drag the row 1:1, release to coast (momentum decays), then the slow drift carries on
    const d = this.drag,
      unit = () =>
        (2 * this.cards.metrics.hw) /
        (this.canvas.getBoundingClientRect().width || 1);
    this.root.addEventListener("pointerdown", (e) => {
      if (
        e.button > 0 ||
        e.target.closest(".alt-back") ||
        !this.state.is(ST.IDLE)
      )
        return;
      Object.assign(d, {
        on: true,
        id: e.pointerId,
        x: e.clientX,
        t: e.timeStamp,
        last: e.timeStamp,
        moved: 0,
      });
      this.vel = 0;
      try {
        this.root.setPointerCapture(e.pointerId);
      } catch {}
    });
    this.root.addEventListener("pointermove", (e) => {
      if (!d.on || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x,
        dt = Math.max(0.004, (e.timeStamp - d.t) / 1000),
        u = unit();
      d.moved += Math.abs(dx);
      this.scroll += dx * u;
      this.vel = F.clamp(this.vel * 0.55 + ((dx * u) / dt) * 0.45, -60, 60);
      d.x = e.clientX;
      d.t = d.last = e.timeStamp;
    });
    const end = (e) => {
      if (!d.on || e.pointerId !== d.id) return;
      d.on = false;
      if (e.timeStamp - d.last > 90) this.vel = 0; // held still before letting go: no fling
      this._noClick = d.moved > 6;
      try {
        this.root.releasePointerCapture(e.pointerId);
      } catch {}
    };
    this.root.addEventListener("pointerup", end);
    this.root.addEventListener("pointercancel", end);
    this._key = (e) => {
      if (e.key === "Escape" && this.active) this.back();
    };
    addEventListener("keydown", this._key);
  }
  _a11y() {
    // keyboard / screen-reader access to the five cards
    const ul = document.createElement("ul");
    ul.className = "alt-a11y";
    this.cards.cards
      .filter((c) => c.i < BRANDS.length)
      .forEach((c) => {
        const li = document.createElement("li"),
          b = document.createElement("button");
        b.type = "button";
        b.textContent = `${c.brand.short} — ${c.brand.role}`;
        b.addEventListener("click", () => this.select(c.i));
        li.append(b);
        ul.append(li);
      });
    this.root.append(ul);
  }
  _pick(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    this._ndc.set(
      ((cx - r.left) / r.width) * 2 - 1,
      -(((cy - r.top) / r.height) * 2 - 1),
    );
    this.ray.setFromCamera(this._ndc, this.camera);
    const hit = this.ray.intersectObjects(this.cards.hitMeshes, false)[0];
    return hit ? hit.object.userData.card : -1;
  }
  _resize() {
    const w = this.root.clientWidth || innerWidth,
      h = this.root.clientHeight || innerHeight;
    if (!w || !h) return;
    this.aspect = w / h;
    if (this.shadowCatcher)
      this.shadowCatcher.material.opacity = this.aspect < 1 ? 0.035 : 0.12;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.cam.resize(this.aspect);
    this.cards.layout(this.aspect);
    // keep the current state consistent with the new geometry
    if (this.state.is(ST.IDLE)) this.cards.snapAllHome();
    else if (this.state.is(ST.DETAIL))
      this.cards.cards.forEach((c) =>
        Object.assign(
          c.pose,
          c.i === this.sel ? F.detailPose(this.aspect) : F.retreatPose(c.home),
        ),
      );
    else if (!this.introStarted)
      this.cards.cards.forEach((c) =>
        Object.assign(c.pose, F.retreatPose(c.home)),
      );
  }

  /** The section is only simulated / rendered while the alternative view is on and the section is on screen. */
  setActive(on) {
    this.active = on;
    this.root.classList.toggle("is-active", on);
    if (!on) this.setShown(false);
    else this._resize();
  }
  /** Called by alt-entry while the pinned flight scrolls: the cards overlay is shown only in its scroll window. */
  setShown(on) {
    if (on === this.shown) return;
    this.shown = on;
    this.root.classList.toggle("is-shown", on);
    if (on) {
      this._resize();
      if (!this.introStarted) this._intro();
    } else this._reset();
  }
  /** Scrolled away (or view switched): drop any open company and put every card back home, instantly. */
  _reset() {
    this._kill();
    this.root.classList.remove("is-detail");
    if (!this.introStarted) return;
    gsap.killTweensOf(this.envFade);
    this.envFade.v = 0;
    this._applyEnv();
    this.activeEnv = null;
    this.sel = -1;
    this.hover = -1;
    this.cards.frozen = false;
    this.drag.on = false;
    this.vel = 0;
    this.cards.snapAllHome();
    this.cam.reset();
    this.head.style.opacity = 1;
    this.head.style.visibility = "visible";
    this.head.style.transform = "";
    this.ui.box.style.visibility = "hidden";
    this.ui.box.style.opacity = 0;
    this.state.force(ST.IDLE);
  }

  // ---- transitions ----------------------------------------------------------------------------------------------
  _kill() {
    this.tl?.kill();
    this.tl = null;
  }
  _intro() {
    if (this.introStarted) return;
    this.introStarted = true;
    const tl = (this.tl = gsap.timeline({
      onComplete: () => {
        this.state.go(ST.IDLE);
        this.tl = null;
        this._warm();
      },
    }));
    tl.fromTo(
      this.head.querySelectorAll(".mi"),
      { yPercent: 115 },
      { yPercent: 0, duration: 1.1, ease: "power4.out" },
      0.1,
    ).fromTo(
      this.head.querySelector(".alt-ul"),
      { scaleX: 0 },
      { scaleX: 1, duration: 1.2, ease: "power3.inOut" },
      0.35,
    );
    // the row rises into place, left to right; from then on the carousel itself writes every pose (see _carousel)
    [...this.cards.cards]
      .sort((a, b) => a.home.x - b.home.x)
      .forEach((c, r) => {
        c.rank = r;
      });
    tl.to(this.enter, { v: 1, duration: 2.1, ease: "none" }, 0.25);
  }
  /** One step of the carousel: drift (slower while a card is hovered) + momentum, or follow the drag; then place every card. */
  _carousel(dt) {
    const m = this.cards.metrics,
      d = this.drag;
    if (!d.on) {
      this.speedK = F.damp(this.speedK, this.hover >= 0 ? 0.12 : 1, 5, dt);
      this.vel *= Math.pow(F.CAROUSEL.DECAY, dt);
      this.scroll += (-m.auto * this.speedK + this.vel) * dt;
    }
    this.scroll %= m.L;
    this.cards.updateHomes(this.scroll);
    const v = this.enter.v;
    for (const c of this.cards.cards) {
      if (v >= 1) {
        Object.assign(c.pose, c.home);
        continue;
      }
      const t = F.clamp(v * 1.5 - (c.rank ?? 0) * 0.05),
        e = 1 - (1 - t) ** 3;
      Object.assign(c.pose, F.lerpPose(F.retreatPose(c.home), c.home, e));
    }
  }
  /** Compile every brand universe's shaders during idle time (shown at ~0 opacity for a frame) so the first click never hitches. */
  _warm() {
    const ids = Object.keys(ENV_BUILDERS);
    let k = 0;
    const next = () => {
      if (k >= ids.length) return;
      const e = this._env(ids[k++]);
      if (this.activeEnv === e) return gsap.delayedCall(0.15, next);
      e.onShow?.();
      e.update(0, 0.016);
      setOpacity(e.group, 0.004);
      gsap.delayedCall(0.12, () => {
        if (this.activeEnv !== e) setOpacity(e.group, 0);
        gsap.delayedCall(0.15, next);
      });
    };
    gsap.delayedCall(0.4, next);
  }
  select(i) {
    if (!this.state.is(ST.IDLE) || !this.state.go(ST.SELECTING)) return;
    this._kill();
    this.sel = i;
    this.hover = -1;
    this.vel = 0;
    this.drag.on = false;
    this.cards.updateHomes(this.scroll);
    this.cards.frozen = true; // homes = the poses right now; they stay put until the company is closed
    const c = this.cards.cards[i],
      home = c.home,
      det = F.detailPose(this.aspect),
      env = this._env(c.brand.id);
    this.activeEnv = env;
    env.onShow?.();
    this.ui.build(c.brand, i % BRANDS.length);
    const tl = (this.tl = gsap.timeline({
      onComplete: () => {
        this.state.go(ST.DETAIL);
        this.tl = null;
        this.root.classList.add("is-detail");
        this.ui.reveal();
      },
    }));
    tl.to(
      this.head,
      { autoAlpha: 0, y: -16, duration: 0.5, ease: "power2.in" },
      0,
    )
      // 1. separate from the formation, turn square to the camera; the camera starts its zoom towards the card
      .to(
        c.pose,
        {
          y: home.y + 0.4,
          z: 2.4,
          rx: 0,
          ry: 0,
          rz: 0,
          s: home.s * 1.12,
          duration: 0.9,
          ease: "power3.inOut",
        },
        0,
      )
      .to(
        this.cam.s,
        {
          z: 11.5,
          x: home.x * 0.55,
          y: home.y * 0.3,
          lx: home.x * 0.8,
          ly: home.y * 0.4,
          duration: 0.9,
          ease: "power2.inOut",
        },
        0,
      )
      // 2. card glides to the left of the detail scene while the camera finishes the zoom and re-centres
      .to(c.pose, { ...det, duration: 1.3, ease: "power3.inOut" }, 0.9)
      .to(
        this.cam.s,
        {
          z: F.DETAIL_Z,
          x: 0,
          y: 0,
          lx: 0,
          ly: 0,
          duration: 1.3,
          ease: "power3.inOut",
        },
        0.9,
      )
      .to(this.envFade, { v: 1, duration: 1.5, ease: "power2.inOut" }, 0.55);
    this.cards.cards.forEach((o, k) => {
      if (o.i !== i)
        tl.to(
          o.pose,
          { ...F.retreatPose(o.home), duration: 1.1, ease: "power3.in" },
          0.1 + k * 0.05,
        );
    });
  }
  back() {
    if (!this.state.is(ST.DETAIL) || !this.state.go(ST.RETURNING)) return;
    this._kill();
    this.root.classList.remove("is-detail");
    const i = this.sel,
      c = this.cards.cards[i];
    const tl = (this.tl = gsap.timeline({
      onComplete: () => {
        this.cards.snapAllHome();
        this.cam.reset();
        this.cards.frozen = false; // exact original pose; the carousel carries on from the same offset
        this.envFade.v = 0;
        this._applyEnv();
        this.activeEnv = null;
        this.sel = -1;
        this.tl = null;
        this.state.go(ST.IDLE);
      },
    }));
    tl.add(this.ui.hide(), 0)
      .to(this.envFade, { v: 0, duration: 1.3, ease: "power2.inOut" }, 0.35)
      .to(
        this.cam.s,
        {
          z: F.CAM_Z,
          x: 0,
          y: 0,
          lx: 0,
          ly: 0,
          duration: 1.5,
          ease: "power3.inOut",
        },
        0.35,
      )
      .to(c.pose, { ...c.home, duration: 1.5, ease: "power3.inOut" }, 0.35)
      .to(
        this.head,
        { autoAlpha: 1, y: 0, duration: 0.7, ease: "power2.out" },
        1.3,
      );
    this.cards.cards.forEach((o, k) => {
      if (o.i !== i)
        tl.to(
          o.pose,
          { ...o.home, duration: 1.3, ease: "power3.out" },
          0.5 + k * 0.06,
        );
    });
  }

  // ---- frame -----------------------------------------------------------------------------------------------------
  _applyEnv() {
    const v = this.envFade.v;
    if (v === this._envLast) return;
    this._envLast = v;
    if (this.activeEnv) setOpacity(this.activeEnv.group, v);
    this.scrim.style.opacity = v.toFixed(3);
  }
  tick(time, dt) {
    if (!this.active || !this.shown) return;
    this.cursor.update(dt);
    const idle = this.state.is(ST.IDLE),
      inDetail = this.state.is(ST.DETAIL);
    this.cam.update(dt, this.cursor, idle ? 0.55 : inDetail ? 0.25 : 0.12);
    if (idle && this.cursor.inside && !this.drag.on) {
      this.hover = this._pick2();
      this.canvas.style.cursor = this.hover >= 0 ? "pointer" : "grab";
    } else {
      this.hover = -1;
      this.canvas.style.cursor = this.drag.on
        ? "grabbing"
        : idle
          ? "grab"
          : "default";
    }
    if (this.introStarted && this.state.is(ST.INTRO, ST.IDLE))
      this._carousel(dt);
    this.cards.update(dt, time, this.cursor, this.camera, this.hover, idle);
    // hovered card: extra light follows it
    const hc = this.hover >= 0 ? this.cards.cards[this.hover] : null;
    if (hc) {
      hc.rig.getWorldPosition(this._v);
      this.hoverLight.position.x = F.damp(
        this.hoverLight.position.x,
        this._v.x + 0.6,
        8,
        dt,
      );
      this.hoverLight.position.y = F.damp(
        this.hoverLight.position.y,
        this._v.y + 1.4,
        8,
        dt,
      );
      this.hoverLight.position.z = F.damp(
        this.hoverLight.position.z,
        this._v.z + 3.4,
        8,
        dt,
      );
    }
    this.hoverLight.intensity = F.damp(
      this.hoverLight.intensity,
      hc ? 20 : 0,
      7,
      dt,
    );
    // brand universe
    const e = this.activeEnv;
    if (e) {
      this._applyEnv();
      e.update(time, dt, this.cursor);
      const k = this.envFade.v,
        { a, b } = e.lights;
      for (const [L, spec] of [
        [this.accA, a],
        [this.accB, b],
      ])
        if (spec) {
          L.color.setHex(spec.color);
          L.position.set(spec.x, spec.y, spec.z);
          L.intensity = spec.intensity * k;
        }
    } else {
      this.accA.intensity = F.damp(this.accA.intensity, 0, 8, dt);
      this.accB.intensity = F.damp(this.accB.intensity, 0, 8, dt);
    }
    this.renderer.render(this.scene, this.camera);
  }
  _pick2() {
    const r = this.canvas.getBoundingClientRect();
    return this._pick(
      r.left + ((this.cursor.tx + 1) / 2) * r.width,
      r.top + ((1 - this.cursor.ty) / 2) * r.height,
    );
  }

  dispose() {
    gsap.ticker.remove(this._tick);
    this.ro.disconnect();
    removeEventListener("keydown", this._key);
    this.renderer.dispose();
  }
}
