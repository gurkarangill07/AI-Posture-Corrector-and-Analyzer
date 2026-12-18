import test from 'node:test';
import assert from 'node:assert/strict';
import { Observations, type Observation } from '../lib/posture/observations';
const frame = {
  activity: 'Studying',
  badPosture: false,
  tooClose: false,
} as const;
test('no idle time, lost frames, camera downtime or unfinished intervals counted', () => {
  const rows: Observation[] = [];
  const samples = new Observations('session', (o) => rows.push(o));
  samples.sample(100, null);
  samples.sample(500, frame);
  samples.sample(600, null);
  assert.equal(rows.length, 0);
  for (const t of [2000, 2500, 3000, 3500, 4000, 4500, 10000, 10500])
    samples.sample(t, frame);
  samples.flush();
  samples.flush();
  assert.deepEqual(
    rows.map((r) => [r.startMs, r.endMs]),
    [
      [2000, 4000],
      [4000, 4500],
      [10000, 10500],
    ],
  );
  assert.equal(new Set(rows.map((r) => r.eventId)).size, 3);
});
test('mode and alert boundaries never relabel or overlap previous samples', () => {
  const rows: Observation[] = [];
  const samples = new Observations('session', (o) => rows.push(o));
  samples.sample(1000, frame);
  samples.sample(1200, { ...frame, activity: 'Browsing' });
  samples.sample(1400, { ...frame, activity: 'Browsing', tooClose: true });
  samples.sample(1600, null);
  assert.deepEqual(
    rows.map((r) => [r.startMs, r.endMs, r.activity, r.tooClose]),
    [
      [1000, 1200, 'Studying', false],
      [1200, 1400, 'Browsing', false],
    ],
  );
});
