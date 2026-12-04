// Pure maths for the alternative "semicircular cards" career view. No THREE, no DOM, so it can be unit-tested in Node.
export const CARD = { w: 2.3, h: 3.2, r: 0.16, depth: 0.09, bevel: 0.03 };
export const FOV = 38,
  CAM_Z = 15,
  DETAIL_Z = 9;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Frame-rate independent damping: moves `cur` toward `target`, lambda = stiffness (1/s). */
export const damp = (cur, target, lambda, dt) =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));
export const visHalfH = (z, fov = FOV) => z * Math.tan((fov * Math.PI) / 360);
const D = Math.PI / 180;

// Organic, hand-tuned imperfections (never random: the layout must be identical after every return).
// theta = angle on the semicircle (180 = far left, 0 = far right); dy pops a card up / lowers it; degrees for rotations.
export const SPEC = [
  { theta: 162, dy: 0.35, z: -0.4, rz: -4, rx: 3, ry: 5 },
  { theta: 122, dy: -0.55, z: 0.55, rz: 3, rx: -2, ry: -4 },
  { theta: 90, dy: 0.5, z: -0.25, rz: 5, rx: 1.5, ry: 3 },
  { theta: 58, dy: -0.35, z: 0.75, rz: -3, rx: -3, ry: -5 },
  { theta: 18, dy: 0.25, z: -0.55, rz: 4, rx: 2, ry: -3 },
];

/** Home pose of every card in the wide, bottom-anchored fan. Identical card size (same scale) for all five. */
export function fanPoses(aspect) {
  const hh = visHalfH(CAM_Z),
    hw = hh * aspect;
  const narrow = aspect < 1.2;
  const Rx = hw * (narrow ? 0.74 : 0.78);
  // smaller cards, always FULLY on screen: height-limited (<= ~30% of the screen) and width-limited on narrow screens
  const s = clamp(
    Math.min((hw * 2) / (5 * CARD.w * 0.85), (0.6 * hh) / CARD.h),
    0.45,
    1,
  );
  const ext = ((CARD.h * Math.cos(0.44) + CARD.w * Math.sin(0.44)) / 2) * s; // vertical half-extent of an outer (rotated ~25 deg) card
  const endY = -hh + 0.12 * hh + ext,
    Ry = CARD.h * s * 0.6,
    cy = endY - Ry * Math.sin(18 * D);
  const home = SPEC.map((p) => {
    const th = p.theta * D,
      fan = (p.theta - 90) * D;
    return {
      x: Rx * Math.cos(th),
      y: cy + Ry * Math.sin(th) + p.dy * s,
      z: p.z,
      rx: p.rx * D,
      ry: -fan * 0.2 + p.ry * D,
      rz: fan * 0.38 + p.rz * D,
      s,
    };
  });
  return { home, hw, hh, s };
}

// ---- curved right-to-left carousel (replaces the fan as the idle layout) ---------------------------------------------
// N cards sit on an even pitch and loop forever. Position comes from ONE number (`scroll`), so dragging, momentum and the
// slow auto-drift are all just changes to it. The row bends like the inside of a cylinder: cards near the screen edges come
// forward (bigger), turn their faces toward the centre and lean outward, the middle ones are upright.
export const CAROUSEL = { N: 10, AUTO: 50 / 1440, DECAY: 0.05, GAP: 1.2 }; // AUTO = share of the screen width per second; DECAY = velocity left after 1 s
export function carouselMetrics(aspect) {
  const hh = visHalfH(CAM_Z),
    hw = hh * aspect,
    cw = CARD.w;
  // about 30% of the screen height (like the reference: ~7 cards across a 16:9 screen), never wider than ~1/7.6 of it
  const narrow = aspect < 1;
  const s = narrow
    ? clamp((hw * 2 * 0.36) / cw, 0.45, 1.2)
    : clamp(
        Math.min((0.3 * 2 * hh) / CARD.h, (hw * 2) / (7.6 * cw * CAROUSEL.GAP)),
        0.45,
        1.2,
      );
  // the pitch is widened on very wide screens so a card never wraps around while it is still visible
  const pitch = Math.max(
      cw * s * CAROUSEL.GAP,
      (2 * (hw + cw * s * 1.4)) / CAROUSEL.N,
    ),
    L = pitch * CAROUSEL.N;
  return {
    hh,
    hw,
    s,
    pitch,
    L,
    yc: narrow ? 0.34 * hh : -0.12 * hh,
    auto: CAROUSEL.AUTO * 2 * hw,
  };
}
/** Pose of card k for a given scroll offset. Pure: same inputs, same pose. */
export function carouselPose(k, scroll, m) {
  const L = m.L;
  let o = (((k * m.pitch + scroll) % L) + L) % L;
  if (o > L / 2) o -= L;
  const d = clamp(o / m.hw, -1.5, 1.5),
    q = d * d;
  return {
    x: o,
    y: m.yc - 0.28 * m.s * q,
    z: 1.9 * q,
    rx: 0,
    ry: -d * 0.5,
    rz: -d * 0.07,
    s: m.s,
  };
}
export const lerpPose = (a, b, t) => {
  const o = {};
  for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
};

/** Where the selected card sits in the detail scene: left of the screen (top of the screen on portrait viewports). */
export function detailPose(aspect) {
  const hh = visHalfH(DETAIL_Z),
    hw = hh * aspect;
  if (aspect < 1) {
    const s = Math.min((0.34 * 2 * hh) / CARD.h, (hw * 2 * 0.5) / CARD.w);
    return { x: 0, y: hh * 0.5, z: 0, rx: 0, ry: 0.12, rz: 0, s };
  }
  const s = Math.min((0.64 * 2 * hh) / CARD.h, (hw * 0.8) / CARD.w);
  return { x: -hw * 0.5, y: 0, z: 0, rx: -0.03, ry: 0.22, rz: 0, s };
}

/** Where the cards that were NOT selected retreat to while a company is open. Always derived from home so the return is exact. */
export const retreatPose = (h) => ({
  ...h,
  y: h.y - 15,
  z: h.z - 5,
  rz: h.rz * 1.4,
  s: h.s * 0.8,
});

// ---- explicit animation states: one active state, only these transitions are legal -----------------------------------
export const ST = {
  INTRO: "intro",
  IDLE: "idle",
  SELECTING: "selecting",
  DETAIL: "detail",
  RETURNING: "returning",
};
const ALLOWED = {
  intro: ["idle"],
  idle: ["selecting"],
  selecting: ["detail"],
  detail: ["returning"],
  returning: ["idle"],
};
export class AltState {
  constructor() {
    this.s = ST.INTRO;
  }
  is(...names) {
    return names.includes(this.s);
  }
  can(n) {
    return ALLOWED[this.s].includes(n);
  }
  force(n) {
    this.s = n;
  }
  go(n) {
    if (!this.can(n)) return false;
    this.s = n;
    return true;
  }
}
