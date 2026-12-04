import test from 'node:test';
import assert from 'node:assert/strict';
import { ringStrip, handAngles, dustThreshold, dustAge, ropeNatural, HANDS } from '../js/edu-motion.js';

const strips = (t, hx0 = -11.4) => Array.from({ length: 56 }, (_, k) => { const q = (k + 0.5) / 56 * 2 - 1; return ringStrip({ q, s: q * 4.9, t, hx0, y0: -0.08, yEnd: 0.6 }); });

test('hands: hour hand turns exactly 1/12 as far as the minute hand', () => {
  for (const u of [0, 0.2, 0.5, 0.8, 1]) { const a = handAngles(u); assert.ok(Math.abs((a.minute - HANDS.minute0) / 12 - (a.hour - HANDS.hour0)) < 1e-9); }
});
test('hands: start at the photographed pose, end two hours on, move smoothly and never run backwards', () => {
  const a0 = handAngles(0), a1 = handAngles(1);
  assert.equal(a0.minute, HANDS.minute0); assert.ok(Math.abs(a1.minute - HANDS.minute0 - 4 * Math.PI) < 1e-9);
  let prev = 0, maxStep = 0;
  for (let i = 1; i <= 1000; i++) { const m = handAngles(i / 1000).minute; assert.ok(m >= prev); maxStep = Math.max(maxStep, m - (prev || a0.minute)); prev = m; }
  assert.ok(maxStep < 0.06, 'no jumps (max step per 1/1000 of the range: ' + maxStep + ' rad)');
});
test('hands: far slower than before (old peak ~ 150 turns per unit of progress)', () => {
  const du = 1e-3; let peak = 0; for (let u = 0; u < 1; u += du) peak = Math.max(peak, (handAngles(u + du).minute - handAngles(u).minute) / du / (2 * Math.PI));
  const perProgress = peak / 0.35;   // hands run over 0.35 of page progress
  assert.ok(perProgress < 12, 'peak turns per unit of page progress ' + perProgress.toFixed(1));
});
test('ring: at t=0 the heading is flat, facing the viewer, in the plane of the tower, at full size', () => {
  for (const s of strips(0)) { assert.ok(Math.abs(s.z) < 1e-9); assert.ok(Math.abs(s.yaw) < 1e-9); assert.equal(s.scale, 1); assert.ok(!s.behind); }
});
test('ring: the heading starts at the left of the tower (negative x)', () => { for (const s of strips(0)) assert.ok(s.x < -6); });
test('ring: at t=1 every slice is hidden behind the tower (narrow x, deep z, small)', () => {
  for (const s of strips(1)) { assert.ok(Math.abs(s.x) < 0.9, 'x ' + s.x); assert.ok(s.z < -6, 'z ' + s.z); assert.ok(s.scale < 0.4); assert.ok(s.behind); assert.ok(s.done); }
});
test('ring: slices pass behind the tower plane gradually and continuously', () => {
  let prev = strips(0);
  for (let i = 1; i <= 200; i++) { const cur = strips(i / 200); cur.forEach((s, k) => { assert.ok(Math.hypot(s.x - prev[k].x, s.z - prev[k].z) < 1.0, 'no teleporting'); }); prev = cur; }
});
test('ring: slices nearer the tower lead, so the heading curls (bend) mid-way', () => {
  const m = strips(0.4); assert.ok(m[55].e > m[0].e + 0.05);
});
test('ring: mobile (heading directly above the tower, hx0 = 0) still orbits instead of standing still', () => {
  const a = strips(0, 0), b = strips(0.5, 0); assert.ok(Math.abs(b[28].x - a[28].x) > 2);
});
test('dust: thresholds are in 0..1, the right-hand side is released before the left', () => {
  let l = 0, r = 0, n = 0; for (let v = 0.05; v < 1; v += 0.1) for (let u = 0.02; u < 0.3; u += 0.04) { l += dustThreshold(u, v); r += dustThreshold(1 - u, v); n++; const t = dustThreshold(u, v); assert.ok(t >= 0 && t <= 1); }
  assert.ok(r / n < l / n - 0.1);
});
test('dust: every pixel is fully released by d=1 and none has started at d=0', () => {
  for (let i = 0; i < 400; i++) { const t = dustThreshold(Math.random(), Math.random()); assert.equal(dustAge(0, t), 0); assert.equal(dustAge(1, t), 1); }
});
test('rope: the natural shape is finite, vanishes at both ends and straightens under tension', () => {
  for (const s of [0, 1]) { const o = ropeNatural(s, 0.5, 0); assert.ok(Math.abs(o.lat) < 1e-9); }
  const slack = ropeNatural(0.5, 0.8, 0), taut = ropeNatural(0.5, 0, 1); assert.ok(Math.abs(slack.lat) > Math.abs(taut.lat));
});
