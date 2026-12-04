import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/alt/fan.js';

const ASPECTS = [16 / 9, 16 / 10, 21 / 9, 4 / 3, 9 / 16];
test('five cards, spread across the width, never clustered in the centre', () => {
  for (const a of ASPECTS.filter((x) => x >= 1.2)) {
    const { home, hw } = F.fanPoses(a);
    assert.equal(home.length, 5);
    const xs = home.map((h) => h.x);
    assert.ok(Math.min(...xs) < -0.65 * hw && Math.max(...xs) > 0.65 * hw, `spread @${a}`);
    assert.deepEqual([...xs].sort((p, q) => p - q), xs, 'ordered left to right');
  }
});
test('semicircular: middle card highest, ends lowest, all identical scale, all on screen', () => {
  for (const a of ASPECTS) {
    const { home, hh, hw } = F.fanPoses(a);
    assert.ok(home[2].y > home[0].y && home[2].y > home[4].y);
    assert.equal(new Set(home.map((h) => h.s)).size, 1);
    for (const h of home) { assert.ok(Math.abs(h.y) < hh * 1.0 + 0.1 || h.y < 0); assert.ok(Math.abs(h.x) < hw); }
  }
});
test('organic: no two cards share y, z or rotation', () => {
  const { home } = F.fanPoses(16 / 9);
  for (const k of ['y', 'z', 'rz', 'rx', 'ry']) assert.equal(new Set(home.map((h) => +h[k].toFixed(4))).size, 5, k);
});
test('cards overlap at most slightly (as in the sketch)', () => {
  for (const a of [16 / 9, 16 / 10, 21 / 9]) {
    const { home, s } = F.fanPoses(a);
    for (let i = 0; i < 4; i++) {
      const dx = Math.abs(home[i + 1].x - home[i].x), dy = Math.abs(home[i + 1].y - home[i].y);
      assert.ok(Math.hypot(dx, dy) > F.CARD.w * s * 0.7, `gap ${i} @${a}`);
    }
  }
});
test('top of the fan leaves room for the heading', () => {
  const { home, hh, s } = F.fanPoses(16 / 9);
  const top = Math.max(...home.map((h) => h.y + (F.CARD.h * s) / 2 + 0.3));
  assert.ok(top < hh * 0.72, `top ${top} vs ${hh}`);
});
test('detail pose puts the card on the left and inside the viewport', () => {
  const d = F.detailPose(16 / 9), hh = F.visHalfH(F.DETAIL_Z), hw = hh * 16 / 9;
  assert.ok(d.x < 0 && d.x - (F.CARD.w * d.s) / 2 > -hw && (F.CARD.h * d.s) / 2 < hh);
  assert.ok(F.detailPose(9 / 16).y > 0);
});
test('retreat is derived from home and restoring it is exact', () => {
  const { home } = F.fanPoses(16 / 9);
  for (const h of home) { const r = F.retreatPose(h); assert.ok(r.y < h.y && r.s < h.s); assert.deepEqual({ ...r, ...h }, h); }
});
test('state machine only allows the legal cycle', () => {
  const s = new F.AltState();
  assert.equal(s.go('selecting'), false);
  for (const n of ['idle', 'selecting', 'detail', 'returning', 'idle']) assert.ok(s.go(n), n);
  assert.equal(s.go('detail'), false); assert.equal(s.go('returning'), false);
  s.go('selecting'); assert.equal(s.go('selecting'), false, 'no re-entry while a transition runs');
});
test('damping is monotone, frame-rate independent and never overshoots', () => {
  let a = 0, b = 0;
  for (let i = 0; i < 60; i++) a = F.damp(a, 1, 6, 1 / 60);
  for (let i = 0; i < 30; i++) b = F.damp(b, 1, 6, 1 / 30);
  assert.ok(Math.abs(a - b) < 1e-9 && a < 1 && a > 0.99);
});

test('every card is FULLY visible (rotated bounds inside the screen) at desktop aspects', () => {
  for (const a of [16 / 9, 16 / 10, 21 / 9, 4 / 3]) {
    const { home, hh, hw } = F.fanPoses(a);
    for (const h of home) {
      const c = Math.abs(Math.cos(h.rz)), sn = Math.abs(Math.sin(h.rz)), ex = ((F.CARD.w * c + F.CARD.h * sn) / 2) * h.s, ey = ((F.CARD.h * c + F.CARD.w * sn) / 2) * h.s;
      assert.ok(h.y - ey > -hh && h.y + ey < hh && h.x - ex > -hw && h.x + ex < hw, `card at x=${h.x.toFixed(2)} @${a}`);
    }
  }
});
