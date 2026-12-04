// Experience section: an infinite carousel of simulated cloth posters (original implementation).
// Units: one poster is 1 wide and H tall. Particles are stored relative to the poster's top-centre, so when the
// carousel moves the pin, the free particles are shifted the opposite way and the cloth lags, swings and settles.
import * as THREE from "three";
import { DetailUI } from "./controllers.js";
import { AltState, ST, damp, clamp } from "./fan.js";

export const CONFIG = {
  stiffness: 0.9, // 0..1, distance constraint correction per iteration
  shear: 0.6, // 0..1, relative stiffness of the diagonals
  damping: 0.975, // velocity kept per fixed step
  shape: 0.012, // pull back towards the flat poster per step (keeps text readable)
  gravity: 7, // poster widths / s^2
  wind: 1.4, // noise strength
  iterations: 5, // solver iterations (4-8)
  drag: 0.85, // how strongly pin motion is felt by the cloth (0..1)
  step: 1 / 60,
  maxSteps: 4,
};

const COLS = 25, ROWS = 33, H = 4 / 3, N = COLS * ROWS;
const PIN_FROM = 0.2, PIN_TO = 0.8; // pinned share of the top edge
const FOV = 30;

function makeCloth() {
  const rest = new Float32Array(N * 3), inv = new Float32Array(N), links = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, u = c / (COLS - 1);
      rest[i * 3] = u - 0.5;
      rest[i * 3 + 1] = (-r / (ROWS - 1)) * H;
      inv[i] = r === 0 && u >= PIN_FROM && u <= PIN_TO ? 0 : 1;
    }
  const link = (a, b, k) => {
    const d = Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1]);
    links.push([a, b, d, k]);
  };
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (c < COLS - 1) link(i, i + 1, 1);
      if (r < ROWS - 1) link(i, i + COLS, 1);
      if (c < COLS - 1 && r < ROWS - 1) {
        link(i, i + COLS + 1, CONFIG.shear);
        link(i + 1, i + COLS, CONFIG.shear);
      }
      if (r === 0 && c < COLS - 2) link(i, i + 2, 1); // stiffer top hem
    }
  return { rest, inv, links, pos: rest.slice(), prev: rest.slice() };
}

function flatten(cl) {
  cl.pos.set(cl.rest);
  cl.prev.set(cl.rest);
}

function stepCloth(cl, shiftX, t, seed, nudge) {
  const { pos, prev, rest, inv, links } = cl, h2 = CONFIG.step * CONFIG.step;
  for (let i = 0; i < N; i++) {
    const k = i * 3;
    if (!inv[i]) continue;
    const depth = -rest[k + 1] / H; // 0 at the pin, 1 at the hem
    pos[k] -= shiftX * CONFIG.drag;
    prev[k] -= shiftX * CONFIG.drag;
    const gust = Math.sin(t * 1.3 + rest[k] * 4 + seed) * Math.sin(t * 0.7 + rest[k + 1] * 3 + seed * 2);
    const az = (gust * CONFIG.wind + nudge * 6) * depth;
    const acc = [0, -CONFIG.gravity, az - shiftX * 90 * depth * rest[k]];
    for (let a = 0; a < 3; a++) {
      const p = pos[k + a], v = (p - prev[k + a]) * CONFIG.damping;
      prev[k + a] = p;
      pos[k + a] = p + v + acc[a] * h2 + (rest[k + a] - p) * CONFIG.shape;
    }
  }
  for (let it = 0; it < CONFIG.iterations; it++)
    for (let n = 0; n < links.length; n++) {
      const [a, b, d, s] = links[n], wa = inv[a], wb = inv[b], w = wa + wb;
      if (!w) continue;
      const i = a * 3, j = b * 3;
      const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const f = (((len - d) / len) * CONFIG.stiffness * s) / w;
      pos[i] += dx * f * wa; pos[i + 1] += dy * f * wa; pos[i + 2] += dz * f * wa;
      pos[j] -= dx * f * wb; pos[j + 1] -= dy * f * wb; pos[j + 2] -= dz * f * wb;
    }
}

function paintPoster(canvas, item, index) {
  const x = canvas.getContext("2d"), W = canvas.width, Ht = canvas.height;
  const font = "'Cabinet Grotesk','Satoshi','Helvetica Neue',Arial,sans-serif";
  x.fillStyle = "#17181d";
  x.fillRect(0, 0, W, Ht);
  x.fillStyle = item.accent;
  x.fillRect(0, 0, W, Ht * 0.56);
  x.strokeStyle = "rgba(255,255,255,.35)";
  x.lineWidth = 3;
  for (let k = 1; k < 8; k++) {
    x.beginPath();
    x.arc(W * (0.2 + 0.15 * index), Ht * 0.3, k * 62, 0, Math.PI * 2);
    if (k * 62 < Ht * 0.26) x.stroke();
  }
  x.fillStyle = "#101116";
  x.font = `800 56px ${font}`;
  x.fillText(String(index + 1).padStart(2, "0"), 56, 100);
  x.fillStyle = "#fff";
  const words = item.company.split(" "), lines = [""];
  x.font = `800 84px ${font}`;
  for (const w of words) {
    const last = lines[lines.length - 1], next = last ? last + " " + w : w;
    if (last && x.measureText(next).width > W - 112) lines.push(w);
    else lines[lines.length - 1] = next;
  }
  lines.forEach((l, i) => x.fillText(l, 56, Ht * 0.66 + i * 90, W - 112));
  x.font = `700 42px ${font}`;
  x.fillStyle = item.accent;
  x.fillText(item.role, 56, Ht - 122, W - 112);
  x.font = `500 34px ${font}`;
  x.fillStyle = "rgba(255,255,255,.75)";
  x.fillText(item.date, 56, Ht - 64, W - 112);
}

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c);
  return new THREE.CanvasTexture(c);
}
const weave = (c) => {
  const x = c.getContext("2d");
  for (let i = 0; i < c.width; i += 2)
    for (let j = 0; j < c.height; j += 2) {
      const v = ((i + j) % 4 ? 105 : 150) + Math.random() * 30;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(i, j, 2, 2);
    }
};
const blob = (c) => {
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(40,30,20,.35)");
  g.addColorStop(1, "rgba(40,30,20,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
};

function fallback(root, canvas, items) {
  const ul = document.createElement("ul");
  ul.className = "alt-fallback";
  for (const it of items) {
    const li = document.createElement("li");
    li.style.borderTopColor = it.accent;
    for (const [tag, text] of [["strong", it.company], ["span", it.role], ["small", it.date]]) {
      const e = document.createElement(tag);
      e.textContent = text;
      li.append(e);
    }
    ul.append(li);
  }
  canvas.hidden = true;
  canvas.after(ul);
  return () => { ul.remove(); canvas.hidden = false; };
}

let current = null;

export function init(canvas, items, opts = {}) {
  dispose();
  const gsap = window.gsap;
  const root = opts.root || canvas.closest("#experience");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (e) {
    console.warn("Cloth carousel: WebGL unavailable, showing a list.", e);
    const remove = fallback(root, canvas, items);
    current = { dispose: remove, setActive: (on) => root.classList.toggle("is-active", on), setShown: (on) => root.classList.toggle("is-shown", on) };
    return current;
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const head = root.querySelector("#altHead"), scrim = root.querySelector("#altScrim"), back = root.querySelector("#altBack");
  const ui = new DetailUI(root), state = new AltState(), abort = new AbortController(), signal = abort.signal;
  state.force(ST.IDLE);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 20000);
  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-0.4, 0.5, 0.75);
  scene.add(sun);

  const weaveTex = canvasTex(128, 128, weave);
  weaveTex.wrapS = weaveTex.wrapT = THREE.RepeatWrapping;
  weaveTex.repeat.set(6, 8);
  const shadowTex = canvasTex(128, 128, blob);
  const shadowGeo = new THREE.PlaneGeometry(1, 1);

  const posters = items.map((item, i) => {
    const map = canvasTex(768, 1024, (c) => paintPoster(c, item, i));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const geo = new THREE.PlaneGeometry(1, H, COLS - 1, ROWS - 1);
    geo.translate(0, -H / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ map, bumpMap: weaveTex, bumpScale: 0.6, roughness: 0.85, side: THREE.DoubleSide, transparent: true });
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        "outgoingLight += vec3(0.45) * pow(1.0 - abs(normal.z), 1.6);\n#include <opaque_fragment>",
      );
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    scene.add(shadow, mesh);
    return { item, i, map, geo, mat, mesh, shadow, cloth: makeCloth(), lastX: null, hover: 0, flat: true, x: 0, y: 0, s: 1 };
  });
  document.fonts?.ready.then(() => {
    if (signal.aborted) return;
    posters.forEach((p) => { paintPoster(p.map.image, p.item, p.i); p.map.needsUpdate = true; });
  });

  const car = { scroll: 0 }, view = { detail: 0 };
  let W = 1, Hv = 1, pw = 1, pitch = 1.3, active = false, shown = false, onScreen = true, introDone = false;
  let sel = -1, acc = 0, time = 0, tween = null, tl = null, pointer = null, drag = null, wheelTimer = 0;

  function resize() {
    W = root.clientWidth || innerWidth;
    Hv = root.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, Hv, false);
    camera.aspect = W / Hv;
    camera.position.z = Hv / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.updateProjectionMatrix();
    pw = Math.min((Hv * 0.42) / H, W * 0.56);
    // the loop is always wider than the screen plus one poster, so the wrap happens out of sight
    pitch = Math.max(1.3, (W / pw + 1.7) / posters.length);
    posters.forEach((p) => (p.lastX = null));
  }

  const snap = (v) => Math.round(v / pitch) * pitch;
  function glide(target, duration = 1.1) {
    tween?.kill();
    if (reduce) car.scroll = target;
    else tween = gsap.to(car, { scroll: target, duration, ease: "power3.out" });
  }

  function layout(p) {
    const L = pitch * posters.length;
    const o = ((((p.i * pitch + car.scroll + L / 2) % L) + L) % L) - L / 2; // widths from centre
    const s = 1 + 0.14 * Math.exp(-((o / pitch) ** 2) * 2);
    let x = o * pw, y = Hv / 2 - Hv * 0.43 + p.hover * 14, sc = s * (1 + p.hover * 0.03), alpha = 1;
    const d = view.detail;
    if (sel === p.i) {
      const portrait = W < Hv || W < 820;
      const ts = portrait ? (Hv * 0.34) / (H * pw) : Math.min((Hv * 0.68) / (H * pw), (W * 0.36) / pw);
      const tx = portrait ? 0 : -W * 0.25, ty = portrait ? Hv * 0.44 : (H * pw * ts) / 2;
      x += (tx - x) * d; y += (ty - y) * d; sc += (ts - sc) * d;
    } else if (sel >= 0) {
      y -= Hv * 0.3 * d; alpha = 1 - d;
    }
    p.x = x; p.y = y; p.s = pw * sc;
    p.mesh.position.set(x, y, p.hover * 30 + (sel === p.i ? 40 * d : 0));
    p.mesh.scale.setScalar(p.s);
    p.mat.opacity = alpha;
    p.mesh.visible = p.shadow.visible = alpha > 0.01;
    p.shadow.position.set(x, y - H * p.s - p.s * 0.1, -20);
    p.shadow.scale.set(p.s * 1.25, p.s * 0.16, 1);
    p.shadow.material.opacity = alpha;
  }

  function pick(e) {
    const r = canvas.getBoundingClientRect(), k = W / (r.width || 1);
    const x = (e.clientX - r.left) * k - W / 2, y = Hv / 2 - (e.clientY - r.top) * k;
    const hit = posters.find((p) => Math.abs(x - p.x) < p.s / 2 && y < p.y && y > p.y - H * p.s);
    return hit ? hit.i : -1;
  }

  function select(i) {
    if (!shown || !state.go(ST.SELECTING)) return;
    tween?.kill();
    sel = i;
    const p = posters[i];
    root.style.setProperty("--acc", p.item.accent);
    ui.build(p.item.brand, p.item.brandIndex);
    tl = gsap.timeline({ onComplete: () => { state.go(ST.DETAIL); root.classList.add("is-detail"); ui.reveal(); } });
    tl.to(view, { detail: 1, duration: reduce ? 0 : 1.2, ease: "power3.inOut" }, 0)
      .to(scrim, { opacity: 1, duration: reduce ? 0 : 1 }, 0)
      .to(head, { autoAlpha: 0, y: -16, duration: reduce ? 0 : 0.5 }, 0);
  }
  function close() {
    if (!state.go(ST.RETURNING)) return;
    root.classList.remove("is-detail");
    tl = gsap.timeline({ onComplete: () => { sel = -1; state.go(ST.IDLE); } });
    tl.add(ui.hide(), 0)
      .to(view, { detail: 0, duration: reduce ? 0 : 1.1, ease: "power3.inOut" }, 0.3)
      .to(scrim, { opacity: 0, duration: reduce ? 0 : 0.9 }, 0.3)
      .to(head, { autoAlpha: 1, y: 0, duration: reduce ? 0 : 0.6 }, 0.8);
  }
  function reset() {
    tl?.kill(); tween?.kill();
    clearTimeout(wheelTimer);
    gsap.killTweensOf(ui.box);
    sel = -1; view.detail = 0; drag = null; pointer = null;
    car.scroll = snap(car.scroll);
    state.force(ST.IDLE);
    root.classList.remove("is-detail");
    gsap.set(scrim, { opacity: 0 });
    gsap.set(head, { autoAlpha: 1, y: 0 });
    gsap.set(ui.box, { autoAlpha: 0 });
    posters.forEach((p) => { flatten(p.cloth); p.lastX = null; p.flat = false; p.hover = 0; });
  }

  const on = (el, type, fn, o = {}) => el.addEventListener(type, fn, { ...o, signal });
  on(root, "pointerdown", (e) => {
    if (e.button > 0 || !state.is(ST.IDLE) || e.target.closest(".alt-back, .alt-detail")) return;
    tween?.kill();
    drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp, v: 0, moved: 0 };
    try { root.setPointerCapture(e.pointerId); } catch {}
  });
  on(root, "pointermove", (e) => {
    pointer = e.pointerType === "touch" ? null : { clientX: e.clientX, clientY: e.clientY };
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / pw, dt = Math.max(0.008, (e.timeStamp - drag.t) / 1000);
    car.scroll += dx;
    drag.v = drag.v * 0.5 + (dx / dt) * 0.5;
    drag.moved += Math.abs(e.clientX - drag.x);
    drag.x = e.clientX; drag.t = e.timeStamp;
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (e.type === "pointerup" && d.moved < 6) {
      const i = pick(e);
      if (i >= 0) return select(i);
    }
    const v = e.timeStamp - d.t > 90 ? 0 : clamp(d.v, -12, 12);
    glide(snap(car.scroll + v * 0.35), 1.2);
  };
  on(root, "pointerup", release);
  on(root, "pointercancel", release);
  on(root, "pointerleave", () => (pointer = null));
  // Horizontal (or shift) wheel belongs to the carousel. Vertical wheel only nudges it, so the page keeps scrolling.
  on(root, "wheel", (e) => {
    if (!shown || !state.is(ST.IDLE)) return;
    const sideways = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (sideways) e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : 1;
    const delta = (sideways ? e.deltaX || e.deltaY : e.deltaY * 0.5) * unit;
    tween?.kill();
    car.scroll -= clamp(delta, -120, 120) / pw;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => glide(snap(car.scroll), 0.8), 160);
  }, { passive: false });
  on(window, "keydown", (e) => {
    if (!shown) return;
    if (e.key === "Escape") return close();
    if (!state.is(ST.IDLE) || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    glide(snap(car.scroll) + (e.key === "ArrowLeft" ? pitch : -pitch), 0.9);
  });
  on(back, "click", close);

  // keyboard / screen-reader access to each company
  const list = document.createElement("ul");
  list.className = "alt-a11y";
  posters.forEach((p) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button";
    b.textContent = `${p.item.company}, ${p.item.role}, ${p.item.date}`;
    on(b, "click", () => { car.scroll = -p.i * pitch; select(p.i); });
    li.append(b); list.append(li);
  });
  root.append(list);

  const ro = new ResizeObserver(resize);
  ro.observe(root);
  const io = new IntersectionObserver(([en]) => (onScreen = en.isIntersecting));
  io.observe(root);

  function tick(_, deltaMs) {
    if (!active || !shown || !onScreen || document.hidden) return;
    acc += Math.min(deltaMs / 1000, 0.1);
    let steps = Math.floor(acc / CONFIG.step);
    acc -= steps * CONFIG.step;
    steps = Math.min(steps, CONFIG.maxSteps);
    const hov = pointer && !drag && state.is(ST.IDLE) ? pick(pointer) : -1;
    root.style.cursor = drag ? "grabbing" : hov >= 0 ? "pointer" : state.is(ST.IDLE) ? "grab" : "default";
    for (const p of posters) {
      const before = p.hover;
      p.hover = damp(p.hover, p.i === hov ? 1 : 0, 8, deltaMs / 1000);
      layout(p);
      const visible = p.mesh.visible && Math.abs(p.x) - p.s * 0.7 < W / 2;
      if (reduce || !visible) {
        p.lastX = null;
        if (!p.flat) { flatten(p.cloth); upload(p); p.flat = true; }
        continue;
      }
      if (p.lastX === null || Math.abs(p.x - p.lastX) > W * 0.6) p.lastX = p.x;
      if (!steps) continue;
      const shift = clamp((p.x - p.lastX) / p.s / steps, -0.12, 0.12);
      p.lastX = p.x;
      const nudge = Math.max(0, p.hover - before) * 8;
      for (let n = 0; n < steps; n++) stepCloth(p.cloth, shift, (time += CONFIG.step / posters.length), p.i * 2.1, nudge);
      upload(p);
      p.flat = false;
    }
    renderer.render(scene, camera);
  }
  function upload(p) {
    p.geo.attributes.position.array.set(p.cloth.pos);
    p.geo.attributes.position.needsUpdate = true;
    p.geo.computeVertexNormals();
  }

  function intro() {
    if (introDone) return;
    introDone = true;
    if (reduce) return;
    gsap.fromTo(head.querySelectorAll(".mi"), { yPercent: 115 }, { yPercent: 0, duration: 1.1, ease: "power4.out" });
    car.scroll = pitch * 2;
    glide(0, 1.8);
  }

  resize();
  gsap.ticker.add(tick);

  current = {
    setActive(v) {
      active = v;
      root.classList.toggle("is-active", v);
      if (!v) this.setShown(false);
    },
    setShown(v) {
      if (v === shown) return;
      shown = v;
      root.classList.toggle("is-shown", v);
      if (v) { resize(); intro(); } else reset();
    },
    dispose() {
      reset();
      abort.abort();
      gsap.ticker.remove(tick);
      ro.disconnect(); io.disconnect();
      list.remove();
      posters.forEach((p) => { p.geo.dispose(); p.mat.dispose(); p.map.dispose(); p.shadow.material.dispose(); });
      shadowGeo.dispose(); shadowTex.dispose(); weaveTex.dispose();
      renderer.dispose();
      root.style.cursor = "";
    },
  };
  return current;
}

export function dispose() {
  const c = current;
  current = null;
  c?.dispose();
}
