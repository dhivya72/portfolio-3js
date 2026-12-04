// Run:  node --test tests/
// Verifies the choreography maths against the REAL aircraft.glb geometry (no browser needed).
// v12: chapter 1 is  halftone portrait + ribbon of cards -> portal card is driven to the screen -> runway page: aircraft climbs from bottom-centre, companies reveal left / right alternately.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readGLB } from './glb-reader.mjs';
import { detectPassengerWindows } from '../js/windows.js';
import * as C from '../js/choreo.js';

const ASPECTS = [16 / 9, 4 / 3, 21 / 9, 9 / 19.5];
const prims = readGLB(new URL('../assets/models/aircraft.glb', import.meta.url).pathname);

// model-space bbox centre = the pivot used by the browser (Box3.getCenter of the whole model)
const all = prims.flatMap((p) => Array.from(p.positions));
const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < all.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], all[i + k]); mx[k] = Math.max(mx[k], all[i + k]); }
const PIVOT = mn.map((v, k) => (v + mx[k]) / 2);

const glass = prims.filter((p) => /стекл|glass/i.test(p.material.name));
const found = { left: [], right: [] };
for (const g of glass) { const w = detectPassengerWindows(g.positions, g.index); found.left.push(...w.left); found.right.push(...w.right); }
for (const s of ['left', 'right']) found[s].sort((a, b) => a.center[0] - b.center[0]);
const WIN_INDEX = 3;

const ndc = (cam, aspect, p) => C.projectPoint(cam, aspect, p);
// every 7th REAL mesh vertex (not bbox corners, which are far more conservative than the actual silhouette)
const REAL = [];
for (const p of prims) for (let i = 0; i < p.positions.length; i += 21) REAL.push([p.positions[i], p.positions[i + 1], p.positions[i + 2]]);
const hull = (pose) => REAL.map((q) => C.toWorld(q, pose, PIVOT));

test('GLB exposes 8 real passenger windows per side, 0.311 x 0.479, nose -> tail', () => {
  assert.equal(found.right.length, 8); assert.equal(found.left.length, 8);
  const w = found.right[WIN_INDEX];
  assert.ok(Math.abs(w.width - 0.311) < 0.01 && Math.abs(w.height - 0.479) < 0.01);
  assert.ok(w.normal[2] > 0.95 && w.normal[1] > 0.1 && w.normal[1] < 0.35); // faces +Z, tilted slightly up
  for (let i = 1; i < 8; i++) assert.ok(found.right[i].center[0] > found.right[i - 1].center[0]);
});

test('segments are ordered, bounded and chain: hero -> portal swell -> fly / page x5', () => {
  let prev = 0;
  for (const s of C.SEGMENTS) { assert.ok(s.start >= 0 && s.end <= C.TIMELINE_LENGTH && s.end > s.start, s.key); }
  const get = (k) => C.SEGMENTS.find((s) => s.key === k);
  for (let i = 0; i < 5; i++) {
    assert.ok(get('fly' + i).end <= get('page' + i).start + 1e-9, `fly${i} ends before page${i} opens`);
    if (i < 4) assert.ok(get('page' + i).end <= get('fly' + (i + 1)).start + 1e-9, `page${i} closes before the next leg`);
  }
  assert.ok(get('fly0').start >= get('approach').end - 1e-9, 'the aircraft only flies after the portal page is open');
  assert.ok(get('page4').end <= C.TIMELINE_LENGTH);
});

for (const aspect of ASPECTS) {
  const tag = `aspect ${aspect.toFixed(2)}`;

  test(`${tag}: ribbon is an arc-length-uniform loop; the portal card parks at exactly sPortal and the pointer cannot move it`, () => {
    const vm = C.viewA(aspect), r = vm.ring;
    // uniform parametrisation: equal arc steps are (nearly) equal chords
    const chords = []; for (let i = 0; i < 80; i++) { const a = r.at(i * r.L / 80).p, b = r.at((i + 0.1) * r.L / 80).p; chords.push(C.v3.len(C.v3.sub(a, b))); }
    assert.ok(Math.max(...chords) / Math.min(...chords) < 1.03, 'cards would stretch on the curve');
    assert.ok(Math.abs(r.at(0).p[0] - r.at(r.L).p[0]) < 1e-9, 'closed loop');
    assert.ok(r.at(r.sPortal).p[0] > 0 && r.at(r.sPortal).p[2] > r.zc, 'portal card parks front-right');
    const S14 = C.stateAt(14);
    for (const px of [-1, 0, 1]) assert.ok(Math.abs(C.ringA(r, S14, 1, px) - r.sPortal) < 1e-9, 'parked');
    assert.ok(C.ringA(r, C.stateAt(0), 1, 0) > r.sPortal + 0.4 * r.L, 'ribbon travels a long way before parking');
    // all ring cards at rest stay inside the frustum horizontally (the extremes are edge-on)
    const cam = C.cameraA(vm);
    for (let i = 0; i < r.count; i++) { const n = ndc(cam, aspect, r.at(C.ringA(r, S14, 1, 0) - i * r.step).p); assert.ok(Math.abs(n.x) < 1.05, `card ${i} centre off-screen: ${n.x.toFixed(2)}`); }
  });

  test(`${tag}: halftone portrait fills the screen width, bleeds off the bottom and keeps its head inside the top edge`, () => {
    const vm = C.viewA(aspect), p = vm.portrait, cam = C.cameraA(vm);
    const c = (sx, sy) => ndc(cam, aspect, [p.x + sx * p.w / 2, p.y + sy * p.h / 2, p.z]);
    assert.ok(c(-1, -1).y < -1 && c(1, -1).y < -1, 'bleeds off the bottom');
    if (aspect > 1) assert.ok(c(-1, 1).y > 0.5, 'plane top is high on the screen');
    assert.ok(c(1, 1).y <= 1.0 && c(-1, 1).y <= 1.0, 'plane top inside the viewport');
    if (aspect > 1.45 && aspect < 2) assert.ok(c(-1, 0).x < -0.55 && c(1, 0).x > 0.55, 'wide enough to carry the bust');
  });

}

test('route: starts below the screen, stops are ordered and lie on the route, the loops pass through the crossings', () => {
  const s = C.routeAt(0); assert.ok(s.y > 1.05, 'enters from the bottom');
  for (let i = 1; i < C.STOP_U.length; i++) assert.ok(C.STOP_U[i] > C.STOP_U[i - 1], 'stops ordered along the route');
  assert.ok(Math.abs(C.STOP_U[4] - 1) < 1e-9, 'Contact is the end of the route');
  for (let i = 0; i < C.STOPS.length; i++) { const q = C.stopPoint(i); assert.ok(q.x > 0.1 && q.x < 0.9 && q.y > 0.15 && q.y < 0.85, `stop ${i} on screen`); }
  // sketch order: About is left of Experience, Experience left of Skills, Education and Contact lower right
  const p = C.STOPS.map((_, i) => C.stopPoint(i));
  assert.ok(p[0].x < p[1].x && p[1].x < p[2].x && p[3].y > p[2].y && p[4].y > p[3].y);
});

for (const aspect of ASPECTS) {
  test(`aspect ${aspect.toFixed(2)}: the aircraft is only visible on the map, flies each leg exactly to its stop and banks into the loops`, () => {
    for (const p of [0, 10, 14, 23.9]) assert.equal(C.runwayState(C.stateAt(p), aspect).visible, false, `p=${p}`);
    let maxBank = 0, last = null;
    for (let p = 24.5; p <= 100; p += 0.25) {
      const S = C.stateAt(p), r = C.runwayState(S, aspect);
      assert.ok(r.visible && Number.isFinite(r.x) && Number.isFinite(r.heading), `p=${p}`);
      if (last) assert.ok(Math.hypot(r.x - last.x, r.y - last.y) < 0.06, `no teleporting at p=${p}`);
      maxBank = Math.max(maxBank, Math.abs(r.bank)); last = r;
    }
    assert.ok(maxBank > 0.25, 'wings tilt into the loops');
    for (let i = 0; i < 5; i++) {
      const seg = C.SEGMENTS.find((s) => s.key === 'page' + i), S = C.stateAt(seg.start + 0.01), q = C.stopPoint(i), r = C.runwayState(S, aspect);
      assert.ok(Math.hypot(r.x - q.x, r.y - q.y) < 0.005, `parked at stop ${i} while its page is open`);
    }
  });
}

test('pages: only one open at a time, each opens from nothing and returns to nothing', () => {
  for (let p = 0; p <= 100; p += 0.5) { const S = C.stateAt(p); let n = 0; for (let i = 0; i < 5; i++) if (C.pageOpen(S['page' + i]) > 0) n++; assert.ok(n <= 1, `p=${p}`); }
  assert.equal(C.pageOpen(0), 0); assert.equal(C.pageOpen(1), 0); assert.equal(C.pageOpen(0.5), 1);
});

test('state is a pure function of scroll position => reversible', () => {
  for (const p of [0, 13, 30, 45, 70, 99]) assert.deepEqual(C.stateAt(p), C.stateAt(p));
});
