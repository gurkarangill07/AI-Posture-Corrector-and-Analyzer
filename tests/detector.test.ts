import test from 'node:test';
import assert from 'node:assert/strict';
import { measure, Calibration, slouching } from '../lib/posture/detector';
const pose = { width: 200, x: 320, y: 225, tilt: 0, neck: 0.45, lean: 0 };
test('poorly observed landmarks and unstable calibration are rejected', () => {
  const p = Array.from({ length: 13 }, () => ({
    x: 0.4,
    y: 0.5,
    visibility: 1,
  }));
  assert.equal(measure(p, 640, 480), null);
  p[12].x = 0.6;
  p[7].y = p[8].y = 0.3;
  p[8].visibility = 0.1;
  assert.equal(measure(p, 640, 480), null);
  p[8].visibility = 1;
  assert.ok(measure(p, 640, 480));
  const c = new Calibration();
  c.add(pose);
  c.add({ ...pose, width: 300 });
  assert.equal(c.count, 0);
  for (let i = 0; i < 29; i++) assert.equal(c.add(pose), null);
  const baseline = c.add(pose)!;
  assert.equal(slouching(pose, baseline), false);
  assert.equal(slouching({ ...pose, neck: 0.28 }, baseline), true);
});
import { Proximity } from '../lib/posture/detector';
test('distance requires three seconds without tracking gaps', () => {
  const near = new Proximity();
  const close = { ...pose, width: 260 };
  for (const t of [0, 10000, 10500, 11000, 11500, 12000, 12500])
    assert.equal(near.check(t, close, pose), false);
  assert.ok(near.check(13000, close, pose));
  near.check(13100, null, pose);
  assert.equal(near.check(13200, close, pose), false);
});
import { Inactivity } from '../lib/posture/detector';
test('first inactivity alert requires 15 minutes of continuous stillness', () => {
  const still = new Inactivity();
  for (let t = 0; t < 900000; t += 500)
    assert.equal(still.check(t, pose), false);
  assert.ok(still.check(900000, pose));
  assert.equal(still.check(900500, { ...pose, x: 450 }), false);
});
