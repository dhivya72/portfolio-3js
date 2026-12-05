// Cinematic choreography: one timeline definition + pure maths for every 3D pose.

export const TIMELINE_LENGTH = 102; // timeline units (flight map starts immediately)
export const DESKTOP_SCREENS = 42; // pinned scroll distance, in viewport heights
export const MOBILE_SCREENS = 12;

// ---- timeline ---------------------------------------------------------------------------
export const SEGMENTS = [
  { key: "fly0", start: 0, end: 4, ease: "none" },
  { key: "page0", start: 4, end: 14, ease: "none" }, // Stop 01: Orange Hero
  { key: "fly1", start: 14, end: 18, ease: "none" },
  { key: "page1", start: 18, end: 34, ease: "none" }, // Stop 02: Experience
  { key: "fly2", start: 34, end: 38, ease: "none" },
  { key: "page2", start: 38, end: 72, ease: "none" }, // Stop 03: Skills
  { key: "fly3", start: 72, end: 76, ease: "none" },
  { key: "page3", start: 76, end: 93, ease: "none" }, // Stop 04: Education (clock-tower -> pendulum transition, see edu-clock.js)
  { key: "fly4", start: 93, end: 97, ease: "none" },
  { key: "page4", start: 97, end: 102, ease: "none" }, // Stop 05: Contact
];
export const LABELS = {
  map: 0,
  about: 4,
  experience: 18,
  skills: 38,
  education: 76,
  contact: 97,
  end: 102,
};

export const STATE0 = () => ({
  hero: 1,
  rib: 1,
  approach: 1,
  ...Object.fromEntries(SEGMENTS.map((s) => [s.key, 0])),
});

// GSAP-equivalent eases (used only by tests / non-GSAP evaluation).
export const EASE = {
  none: (t) => t,
  "power1.in": (t) => t * t,
  "power2.inOut": (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  "power2.out": (t) => 1 - (1 - t) * (1 - t),
  "power3.out": (t) => 1 - Math.pow(1 - t, 3),
  "sine.inOut": (t) => 0.5 - Math.cos(Math.PI * t) / 2,
};
export function stateAt(p) {
  const S = STATE0();
  for (const s of SEGMENTS)
    S[s.key] = EASE[s.ease](clamp((p - s.start) / (s.end - s.start)));
  return S;
}

// ---- tiny helpers -----------------------------------------------------------------------
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
};
export { v3 };

// ---- World A: portrait + ribbon + aircraft ----------------------------------------------
export const SCALE = 0.23;
export const MODEL_HALF = 13.125;
export const FOV_A = 28;
export const PORTRAIT_ASPECT = 582 / 606;
export const PORTAL_PHI = 0.9;
export const RING_COUNT = 8;

export function viewA(aspect) {
  const tanH = Math.tan((FOV_A * Math.PI) / 360);
  const halfW = aspect >= 1.45 ? 9.75 : 7.4;
  const D = halfW / (tanH * aspect);
  const vm = { aspect, tanH, halfW, D, camY: 2.6, lookY: -0.15 };
  vm.portrait = portraitLayout(vm);
  vm.ring = makeRing(vm);
  return vm;
}

export const axisY = (vm, z) =>
  vm.camY + ((vm.lookY - vm.camY) * (vm.D - z)) / vm.D;
export const visH = (vm, z) => 2 * vm.tanH * (vm.D - z);
export const visW = (vm, z) => visH(vm, z) * vm.aspect;

export function portraitLayout(vm) {
  const z = -1.8,
    Hv = visH(vm, z);
  let h = 1.1 * Hv,
    w = h * PORTRAIT_ASPECT;
  const maxW = visW(vm, z) * (vm.aspect < 1 ? 1.5 : 1.1);
  if (w > maxW) {
    w = maxW;
    h = w / PORTRAIT_ASPECT;
  }
  const bottom = axisY(vm, z) - Hv / 2 - 0.1 * h;
  return { x: 0, y: bottom + h / 2, z, w, h };
}

export function makeRing(vm) {
  const hw = vm.halfW,
    zc = -1.0;
  const wide = vm.aspect >= 1.45,
    pl = vm.portrait;
  const Rx = (wide ? 0.78 : 0.84) * hw,
    Rz = (wide ? 0.42 : 0.34) * hw,
    tilt = 0.34,
    Ax = 0.05 * hw,
    Ay = (wide ? 0.14 : 0.12) * hw;
  const yc = pl.y + (wide ? 0.107 : 0.12) * pl.h;
  const N = 720,
    P = new Float64Array((N + 1) * 3),
    cum = new Float64Array(N + 1);
  for (let j = 0; j <= N; j++) {
    const phi = (2 * Math.PI * j) / N;
    P[j * 3] = Rx * Math.sin(phi) + Ax * Math.sin(3 * phi + 0.4);
    P[j * 3 + 1] =
      yc -
      tilt * Rz * Math.cos(phi) +
      Ay * Math.sin(2 * phi + 0.5) +
      0.35 * Ay * Math.sin(3 * phi + 1.3);
    P[j * 3 + 2] = zc + Rz * Math.cos(phi);
    if (j)
      cum[j] =
        cum[j - 1] +
        Math.hypot(
          P[j * 3] - P[j * 3 - 3],
          P[j * 3 + 1] - P[j * 3 - 2],
          P[j * 3 + 2] - P[j * 3 - 1],
        );
  }
  const L = cum[N];
  const wrap = (s) => ((s % L) + L) % L;
  const find = (s) => {
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= s) lo = m;
      else hi = m;
    }
    return lo;
  };
  function at(s) {
    s = wrap(s);
    const j = find(s),
      k = (s - cum[j]) / (cum[j + 1] - cum[j]);
    const p = [0, 1, 2].map((a) => lerp(P[j * 3 + a], P[(j + 1) * 3 + a], k));
    const t = v3.norm([0, 1, 2].map((a) => P[(j + 1) * 3 + a] - P[j * 3 + a]));
    return { p, t };
  }
  function sOfPhi(phi) {
    const f = ((((phi / (2 * Math.PI)) % 1) + 1) % 1) * N,
      j = Math.min(N - 1, Math.floor(f)),
      k = f - j;
    return cum[j] + (cum[j + 1] - cum[j]) * k;
  }
  const cardW = (wide ? 0.29 : 0.34) * hw;
  return {
    Rx,
    Rz,
    tilt,
    yc,
    zc,
    L,
    at,
    sOfPhi,
    cardW,
    cardH: cardW / 1.6,
    count: RING_COUNT,
    step: L / RING_COUNT,
    sPortal: sOfPhi(PORTAL_PHI),
    travel: 1.0 * L,
  };
}

export function ringA(ring, S, intro = 1, px = 0) {
  return (
    ring.sPortal +
    ring.travel * (1 - S.rib) +
    0.16 * ring.L * (1 - smooth(intro)) +
    px * 3.2 * (1 - S.rib)
  );
}

// ---- The flight map ----------------------------------------------------------------------
// A gentle wave across the screen, no loop (screen fractions). Matches the reference: Intro low-left, Experience the
// high peak, Skills the trough, Education a smaller peak, Contact a little lower on the right. Point 0 is a hidden lead-in
// (nothing is drawn left of Intro); the last point is Contact.
const PTS_RAW = [
  [0.04, 0.725],
  [0.089, 0.72], // Intro
  [0.15, 0.70],
  [0.22, 0.642],
  [0.297, 0.606], // Experience
  [0.37, 0.625],
  [0.44, 0.69],
  [0.5, 0.72], // Skills
  [0.56, 0.705],
  [0.635, 0.646],
  [0.705, 0.622], // Education
  [0.78, 0.636],
  [0.85, 0.652],
  [0.91, 0.657], // Contact
];
// Portrait screens pull the wave in a little so the end labels are not clipped.
const NARROW =
  typeof innerWidth !== "undefined" &&
  (innerWidth < 820 || innerWidth <= innerHeight);
const PTS = PTS_RAW.map(([x, y]) => [NARROW ? 0.5 + (x - 0.5) * 0.9 : x, y]);
export const STOP_IDX = [1, 4, 7, 10, 13];
export const STOPS = [
  { id: "about", n: "01", label: "Intro", lab: [0, 1] },
  { id: "experience", n: "02", label: "Experience", lab: [0, -1] },
  { id: "skills", n: "03", label: "Skills", lab: [0, 1] },
  { id: "education", n: "04", label: "Education", lab: [0, -1] },
  { id: "contact", n: "05", label: "Contact", lab: [0, 1] },
];
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t,
    t3 = t2 * t;
  return [0, 1].map(
    (k) =>
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
  );
}
const ROUTE = (() => {
  const N = 14,
    xs = [],
    ys = [],
    cum = [0],
    wp = [0];
  for (let i = 0; i < PTS.length - 1; i++) {
    const p0 = PTS[Math.max(0, i - 1)],
      p1 = PTS[i],
      p2 = PTS[i + 1],
      p3 = PTS[Math.min(PTS.length - 1, i + 2)];
    for (let k = 0; k < N; k++) {
      const q = catmull(p0, p1, p2, p3, k / N);
      xs.push(q[0]);
      ys.push(q[1]);
    }
    wp.push(xs.length);
  }
  xs.push(PTS[PTS.length - 1][0]);
  ys.push(PTS[PTS.length - 1][1]);
  for (let j = 1; j < xs.length; j++)
    cum.push(
      cum[j - 1] + Math.hypot((xs[j] - xs[j - 1]) * 1.75, ys[j] - ys[j - 1]),
    );
  return { xs, ys, cum, L: cum[cum.length - 1], wp };
})();
export function routeAt(u) {
  const R = ROUTE,
    s = clamp(u) * R.L;
  let lo = 0,
    hi = R.cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (R.cum[m] <= s) lo = m;
    else hi = m;
  }
  const k = (s - R.cum[lo]) / (R.cum[hi] - R.cum[lo] || 1);
  return { x: lerp(R.xs[lo], R.xs[hi], k), y: lerp(R.ys[lo], R.ys[hi], k) };
}
export const STOP_U = STOP_IDX.map((i) => ROUTE.cum[ROUTE.wp[i]] / ROUTE.L);
/** Route position of Intro. The visible route starts here: nothing is drawn to the left of it. */
export const U0 = STOP_U[0];
export const stopPoint = (i) => routeAt(STOP_U[i]);
/** Polyline of the route from `u0` (default: the very start) to `u`. */
export function routePoints(u = 1, step = 2, u0 = 0) {
  const R = ROUTE,
    s = clamp(u) * R.L,
    s0 = clamp(u0) * R.L,
    out = [];
  if (u0 > 0) {
    const b = routeAt(u0);
    out.push([b.x, b.y]);
  }
  for (let j = 0; j < R.xs.length && R.cum[j] <= s; j += step)
    if (u0 <= 0 || R.cum[j] > s0 + 1e-9) out.push([R.xs[j], R.ys[j]]);
  const e = routeAt(u);
  out.push([e.x, e.y]);
  return out;
}
/** Unit tangent of the route at `u`, in px for a W x H stage (the route is stored in screen fractions). */
export function routeTangent(u, W, H, e = 0.004) {
  const p = routeAt(clamp(u - e)),
    q = routeAt(clamp(u + e));
  const x = (q.x - p.x) * W,
    y = (q.y - p.y) * H,
    l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}
export function routeU(S) {
  let u = 0,
    prev = 0;
  for (let i = 0; i < STOP_U.length; i++) {
    u += (STOP_U[i] - prev) * (S["fly" + i] || 0);
    prev = STOP_U[i];
  }
  return u;
}
export function openPage(S) {
  for (let i = 0; i < STOPS.length; i++)
    if (
      (S["page" + i] || 0) > 0 &&
      ((S["page" + i] || 0) < 1 || i === STOPS.length - 1)
    )
      return i;
  return -1;
}
export const pageOpen = (p, terminal = false) =>
  terminal
    ? smooth(p / 0.07)
    : p <= 0 || p >= 1
      ? 0
      : Math.min(smooth(p / 0.07), smooth((1 - p) / 0.07));
export const stopVisited = (S, i) =>
  (i === 0 ? S.fly0 : S["fly" + i]) >= 1 ? 1 : 0;

export function runwayState(S, aspect = 1.6, px = 0, py = 0) {
  // The route is only drawn from Intro onwards, so the aircraft never leaves that path: it starts on Intro.
  const u = Math.max(routeU(S), U0),
    e = 0.0018;
  const a = routeAt(clamp(u - e)),
    b = routeAt(u),
    c = routeAt(clamp(u + e));
  const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
  const hd = (p, q) => Math.atan2((q.x - p.x) * aspect, -(q.y - p.y) || 1e-9);
  const turn = wrap(hd(b, c) - hd(a, b)) / e;
  return {
    x: b.x,
    y: b.y,
    u,
    visible: S.approach > 0.98 && S.fly0 > 0.0005,
    appear: smooth(S.fly0 / 0.6), // eases the aircraft in on Intro instead of popping in
    heading: hd(a, c),
    bank: clamp(0.011 * turn, -0.8, 0.8) + px * 0.08,
    tilt: 0.28 + py * 0.06,
    px,
  };
}

export function toWorld(q, pose, pivot) {
  const c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw);
  const x = q[0] - pivot[0],
    y = q[1] - pivot[1],
    z = q[2] - pivot[2];
  return [
    pose.x + pose.scale * (x * c + z * s),
    pose.y + pose.scale * y,
    pose.z + pose.scale * (-x * s + z * c),
  ];
}
export function dirToWorld(d, pose) {
  const c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw);
  return [d[0] * c + d[2] * s, d[1], -d[0] * s + d[2] * c];
}

export function cameraA(vm) {
  return {
    pos: [0, vm.camY, vm.D],
    target: [0, vm.lookY, 0],
    up: [0, 1, 0],
    fov: FOV_A,
    near: 0.5,
    far: 500,
  };
}

export function cameraBasis(cam) {
  const f = v3.norm(v3.sub(cam.target, cam.pos));
  const r = v3.norm(v3.cross(f, cam.up));
  const u = v3.cross(r, f);
  return { f, r, u };
}
export function projectPoint(cam, aspect, p) {
  const { f, r, u } = cameraBasis(cam);
  const d = v3.sub(p, cam.pos);
  const z = v3.dot(d, f);
  const t = Math.tan((cam.fov * Math.PI) / 360);
  return {
    x: v3.dot(d, r) / (z * t * aspect),
    y: v3.dot(d, u) / (z * t),
    depth: z,
  };
}

export const CARD = { w: 5.3, h: 3.35, r: 0.24, t: 0.07 };
export const FOV_B = 30;
export const PRINT = { w: 5.7, h: 4.1, photoW: 5.3, photoH: 3.5, photoY: 0.12 };

export function viewB(aspect) {
  const portrait = aspect < 1;
  const tanH = Math.tan((FOV_B * Math.PI) / 360);
  const widthFrac = portrait ? 0.8 : 0.34;
  const D = CARD.w / widthFrac / 2 / (tanH * aspect);
  const cx = portrait ? 0.5 : 0.6,
    cy = portrait ? 0.47 : 0.52;
  const halfH = tanH * D,
    halfW = halfH * aspect;
  return {
    aspect,
    tanH,
    D,
    halfW,
    halfH,
    cx,
    cy,
    x: (cx - 0.5) * 2 * halfW,
    y: (0.5 - cy) * 2 * halfH,
    widthFrac,
  };
}

export const CARD_ANCHORS = [
  [-1.55, 0.25, 0.07],
  [1.9, 1.17, 0.07],
  [-1.9, -1.28, 0.07],
  [1.0, -1.28, 0.07],
];

export function cardPose(S, vb, t = 0, still = false) {
  const e = S.cardIn,
    r = S.rotate;
  const amp = still ? 0 : 1 - r;
  const base = { rx: 0.12, ry: -0.3, rz: -0.045 };
  const pos = [
    vb.x,
    vb.y + lerp(-1.2, 0, e) + Math.sin(t * 0.9) * 0.08 * amp,
    lerp(-4.5, 0, e) + 0.9 * r,
  ];
  const rot = [
    lerp(0.38, base.rx, e) * (1 - r) + Math.sin(t * 0.55) * 0.025 * amp,
    lerp(-1.0, base.ry, e) * (1 - r) + Math.sin(t * 0.45 + 1) * 0.035 * amp,
    lerp(-0.25, base.rz, e) * (1 - r) + Math.sin(t * 0.7 + 2) * 0.012 * amp,
  ];
  const scale = lerp(0.9, 1, e) * (1 + 0.05 * r);
  const dust = S.dust;
  return {
    pos,
    rot,
    scale,
    visible: e > 0.001 && dust < 1,
    threshold: dust <= 0 ? 0.001 : clamp(dust / 0.5) * 1.02,
  };
}
export function cardToWorld(local, pose) {
  let [x, y, z] = [
    local[0] * pose.scale,
    local[1] * pose.scale,
    local[2] * pose.scale,
  ];
  const [rx, ry, rz] = pose.rot;
  let c = Math.cos(rz),
    s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(ry);
  s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rx);
  s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x + pose.pos[0], y + pose.pos[1], z + pose.pos[2]];
}
export const cameraB = (vb, extra = 0) => ({
  pos: [0, 0, vb.D + extra],
  target: [0, 0, 0],
  up: [0, 1, 0],
  fov: FOV_B,
  near: 0.1,
  far: 200,
});

export function roundedRectSDF(px, py, hw, hh, r) {
  const qx = Math.abs(px) - (hw - r),
    qy = Math.abs(py) - (hh - r);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function vnoise(x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf),
    sy = yf * yf * (3 - 2 * yf);
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), sx),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), sx),
    sy,
  );
}
export function dissolveValue(u, v) {
  const d = -roundedRectSDF(
    (u - 0.5) * CARD.w,
    (v - 0.5) * CARD.h,
    CARD.w / 2,
    CARD.h / 2,
    CARD.r,
  );
  const dn = clamp(d / (CARD.h * 0.5 * 0.9));
  const n = vnoise(u * 16, v * 10) * 0.6 + vnoise(u * 44, v * 28) * 0.4;
  return 0.02 + 0.98 * clamp(dn * 0.78 + n * 0.22);
}
export function particleProgress(dust, v) {
  return clamp((dust - 0.5 * v) / 0.5);
}

export function printPoses(S, vb, t = 0) {
  const sw = S.swap,
    a = S.printA;
  const fl = Math.sin(t * 0.7) * 0.06,
    ry = Math.sin(t * 0.4) * 0.03;
  const mcc = {
    visible: a > 0.001 && sw < 0.999,
    opacity: smooth(a * 1.25) * (1 - smooth(sw * 1.25)),
    pos: [vb.x - 3.4 * sw, vb.y + 0.5 * sw + fl, lerp(-0.6, 0, a) - 1.0 * sw],
    rot: [
      0.04 * (1 - a) - 0.05 * sw,
      lerp(0.5, -0.16, a) + 0.7 * sw + ry,
      0.02 - 0.05 * sw,
    ],
  };
  const madras = {
    visible: sw > 0.001,
    opacity: smooth((sw - 0.15) * 1.4),
    pos: [vb.x + 3.2 * (1 - sw), vb.y - 0.5 * (1 - sw) + fl, lerp(-1.4, 0, sw)],
    rot: [0.05 * (1 - sw), lerp(-0.8, 0.14, sw) + ry, -0.03 * (1 - sw) - 0.015],
  };
  return { mcc, madras };
}
