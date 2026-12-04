// =====================================================================================================
//  EDUCATION PAGE — pure motion maths (no THREE, no DOM), so it can be unit-tested with `node --test`.
//  edu-clock.js feeds these functions with scroll progress and applies the results to the 3D scene.
// =====================================================================================================
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (t) => t * t * (3 - 2 * t);
export const ioc = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const ph = (r, p) => clamp((p - r[0]) / (r[1] - r[0]));

// ---- clock hands --------------------------------------------------------------------------------------
// Real clock gearing: the hour hand turns exactly 1/12 as far as the minute hand. Both start at the pose in the photograph
// (about 6:29) and move with a smoothstep so they ease in and out like a mechanism spinning up and settling, never snapping.
export const HANDS = { minute0: 3.072, hour0: 3.351, minuteTurns: 2 };   // angles clockwise from 12, radians; 2 minute-hand turns = 2 hours
export function handAngles(u, h = HANDS) {
  const w = sm(clamp(u));
  const minute = h.minute0 + Math.PI * 2 * h.minuteTurns * w;
  const hour = h.hour0 + (Math.PI * 2 * h.minuteTurns * w) / 12;
  return { minute, hour };
}

// ---- the title letters riding a 3D carousel ring around the tower ---------------------------------------
// The heading starts flat and facing the viewer on the left. Every vertical slice of it then travels along a circle whose
// axis stands BEHIND the tower, turning from "flat to the screen" into "facing outward" (that is the bend), swinging round
// the tower's flank and in behind it, shrinking with distance. Slices closer to the tower lead, so the text curls as it goes.
export function ringStrip(o) {
  const { q, t, hx0, y0, yEnd, Rz = 7, rFinal = 1.3, lag = 0.28, spread = 0.2 } = o;   // q in [-1,1]: position along the heading (right end = +1)
  const s = o.s, x0 = hx0 + s;
  const tk = clamp((t - (lag * (1 - q)) / 2) / (1 - lag));
  const e = ioc(tk);
  const a0 = Math.atan2(x0, Rz), rho0 = Math.hypot(x0, Rz);
  const a = lerp(a0, -Math.PI + spread * q, e);
  const rho = lerp(rho0, rFinal, sm(e));
  const bend = sm(clamp(e / 0.35));
  const x = rho * Math.sin(a), z = -Rz + rho * Math.cos(a);
  return {
    x, z, y: lerp(y0, yEnd, sm(e)), yaw: a * bend, scale: lerp(1, 0.38, sm(e)),
    shade: lerp(1, 0.5, sm(clamp(-z / (Rz + 3)))), e, done: tk >= 1,
    // painter's order: anything behind the tower's plane must be drawn before the tower, anything in front after it
    behind: z < -0.02,
  };
}

// ---- dust ----------------------------------------------------------------------------------------------
// A smooth value-noise threshold map. Pixels with a low value dissolve first. The wind blows to the right, so the right-hand side
// goes first and the dust it releases drifts over ground that is already clear instead of across the picture that is still intact.
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = sm(xf), v = sm(yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x, y) { let a = 0.5, f = 1, s = 0, n = 0; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.02; } return s / n; }
export function dustThreshold(u, v) {          // u,v in 0..1 over the photograph (v up). returns 0..1
  const n = fbm(u * 7 + 3.1, v * 9 + 1.7), wind = 1 - u, lift = 0.5 - v * 0.5;
  return clamp(0.5 * n + 0.34 * wind + 0.16 * lift);
}
/** how far along its own life (0..1) a particle with threshold `thr` is, for global dust progress d (0..1). */
export const dustAge = (d, thr, span = 0.34) => clamp((d * (1 + span) - thr) / span);

// ---- rope ------------------------------------------------------------------------------------------------
// Lateral / depth offsets (world units) of the rope's centre-line at s in [0,1] (0 = top, 1 = the hook). The rope is never a
// ruler-straight line: it has a lay (a slow S-shaped meander that its stiffness keeps), it bows toward the camera under its
// own weight when slack, and it hangs in a catenary-ish curve when there is slack to take up.
export function ropeNatural(s, slack, tension, seed = 0) {
  const env = Math.sin(Math.PI * s);
  const meander = 0.055 * Math.sin(s * 6.3 + 1.1 + seed) + 0.03 * Math.sin(s * 13.7 + 0.4 + seed * 2);
  const slackSag = 0.5 * Math.sqrt(Math.max(0, slack)) * env;
  const k = lerp(1, 0.35, clamp(tension));        // a taut rope straightens
  return { lat: (meander * env + slackSag * 0.6) * k, depth: (0.09 * env * (0.4 + 0.6 * (1 - clamp(tension))) + 0.03 * Math.sin(s * 9.1 + seed)) };
}

/** The part of the rope that hangs near its free end curls in a decaying S (a rope has lay and weight, it is never ruler-straight).
 *  d = distance from the hook along the rope (world units). Zero at the hook itself so the rope always meets the ring; fades out up the rope. */
export function ropeTail(d, slack, tension, phase = 0) {
  const amp = (0.07 + 0.55 * clamp(slack, 0, 1.5)) * lerp(1, 0.3, clamp(tension));
  return amp * Math.exp(-d / 2.6) * Math.sin(d * 1.55 + phase) * sm(clamp(d / 0.45));
}
