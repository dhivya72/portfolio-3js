// Passenger-window detection from the aircraft's real glass geometry.
//
// Pure maths (no THREE), so the exact same function runs in the browser on the loaded
// GLB and in Node tests on the raw GLB data. Input is the glass mesh's vertex positions
// and triangle indices in *model space* (the GLB's own coordinate system).
//
// Output, per side-facing glass pane: a local frame (centre on the outer surface,
// outward normal, up, right) plus the pane outline in that frame.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const madd = (o, d, s) => [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s];

/** Convex hull (Andrew monotone chain) of 2D points. Returns CCW hull. */
export function convexHull(pts) {
  const p = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

/**
 * @param {ArrayLike<number>} positions flat xyz array
 * @param {ArrayLike<number>|null} index triangle indices (null = sequential triples)
 * @param {ArrayLike<number>|null} matrix optional 4x4 column-major (THREE Matrix4.elements) to bring
 *        the mesh into model space
 * @returns {{left:Array, right:Array}} panes with outward normal -Z ("left") and +Z ("right"), sorted nose->tail (by x)
 */
export function detectPassengerWindows(positions, index, matrix = null) {
  const nVerts = Math.floor(positions.length / 3);
  const P = new Array(nVerts);
  for (let i = 0; i < nVerts; i++) {
    let x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (matrix) {
      const e = matrix;
      const nx = e[0] * x + e[4] * y + e[8] * z + e[12];
      const ny = e[1] * x + e[5] * y + e[9] * z + e[13];
      const nz = e[2] * x + e[6] * y + e[10] * z + e[14];
      x = nx; y = ny; z = nz;
    }
    P[i] = [x, y, z];
  }
  const F = [];
  if (index) for (let i = 0; i + 2 < index.length; i += 3) F.push([index[i], index[i + 1], index[i + 2]]);
  else for (let i = 0; i + 2 < nVerts; i += 3) F.push([i, i + 1, i + 2]);

  // Union-find over triangles that share a (quantised) vertex position => connected glass panes.
  const parent = F.map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const seen = new Map();
  const q = (v) => `${Math.round(v[0] * 500)},${Math.round(v[1] * 500)},${Math.round(v[2] * 500)}`;
  F.forEach((tri, t) => {
    for (const vi of tri) {
      const k = q(P[vi]);
      if (seen.has(k)) { const a = find(t), b = find(seen.get(k)); if (a !== b) parent[a] = b; } else seen.set(k, t);
    }
  });
  const groups = new Map();
  F.forEach((_, t) => { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); });

  const panes = [];
  for (const tris of groups.values()) {
    const vset = new Set();
    let nSum = [0, 0, 0], area = 0;
    for (const t of tris) {
      const [a, b, c] = F[t];
      vset.add(a); vset.add(b); vset.add(c);
      const n = cross(sub(P[b], P[a]), sub(P[c], P[a]));
      nSum = [nSum[0] + n[0], nSum[1] + n[1], nSum[2] + n[2]];
      area += len(n) / 2;
    }
    const V = [...vset].map((i) => P[i]);
    const c0 = V.reduce((s, v) => [s[0] + v[0] / V.length, s[1] + v[1] / V.length, s[2] + v[2] / V.length], [0, 0, 0]);
    let n = norm(nSum);
    // Side windows only: outward normal must point away from the centreline along Z.
    if (n[2] * c0[2] < 0) n = [-n[0], -n[1], -n[2]];
    if (Math.abs(n[2]) < 0.8) continue; // cockpit / partition panes face forward or up
    const u = norm(sub([0, 1, 0], [n[0] * n[1], n[1] * n[1], n[2] * n[1]])); // world-up projected onto the pane plane
    const r = norm(cross([-n[0], -n[1], -n[2]], u)); // viewer's right when looking at the pane from outside
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity, hmax = -Infinity;
    const ab = V.map((v) => {
      const d = sub(v, c0);
      const a = dot(d, r), b = dot(d, u), h = dot(d, n);
      amin = Math.min(amin, a); amax = Math.max(amax, a); bmin = Math.min(bmin, b); bmax = Math.max(bmax, b); hmax = Math.max(hmax, h);
      return [a, b];
    });
    const width = amax - amin, height = bmax - bmin;
    // A passenger pane is a small, portrait-ish rounded rectangle. Reject anything else.
    if (width < 0.15 || width > 0.6 || height < 0.2 || height > 0.9 || area < 0.05 || area > 0.6) continue;
    const mid = [(amin + amax) / 2, (bmin + bmax) / 2];
    const center = madd(madd(madd(c0, r, mid[0]), u, mid[1]), n, hmax); // on the outer surface
    const hull = convexHull(ab).map(([a, b]) => [a - mid[0], b - mid[1]]); // outline relative to centre
    panes.push({ center, normal: n, up: u, right: r, width, height, area, outline: hull, side: c0[2] >= 0 ? 'right' : 'left' });
  }
  const bySide = (s) => panes.filter((p) => p.side === s).sort((a, b) => a.center[0] - b.center[0]);
  return { left: bySide('left'), right: bySide('right') };
}

/** Pane outline as 3D points in model space (outer surface plane). */
export function outline3D(win) {
  return win.outline.map(([a, b]) => madd(madd(win.center, win.right, a), win.up, b));
}
