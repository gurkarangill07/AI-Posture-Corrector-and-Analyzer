import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validObservation, recordObservation } from '../lib/observations';
import { query } from '../lib/db';

const now = Date.now();
const o = {
  eventId: randomUUID(),
  sessionId: randomUUID(),
  activity: 'Studying',
  startMs: now - 4000,
  endMs: now - 2000,
  badPosture: false,
  tooClose: true,
};
test('accept only bounded samples, never selections, timers or stale/future intervals', () => {
  assert.ok(validObservation(o, now));
  for (const change of [
    { type: 'ACTIVITY_SET', eventId: null },
    { sessionId: '' },
    { startMs: now },
    { activity: 'unknown' },
    { startMs: now - 8000 },
    { startMs: now - 90000000, endMs: now - 89999000 },
    { startMs: now + 10000, endMs: now + 11000 },
    { tooClose: 1 },
  ]) {
    assert.equal(validObservation({ ...o, ...change }, now), false);
  }
});
test(
  'concurrent delivery is idempotent and conflicting retries fail',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const {
      rows: [{ id }],
    } = await query('INSERT INTO users(email) VALUES ($1) RETURNING id', [
      randomUUID() + '@example.test',
    ]);
    try {
      const results = await Promise.all(Array.from({ length: 6 }, () => recordObservation(id, o)));
      assert.equal(results.filter((r) => r === 'saved').length, 1);
      assert.equal(results.filter((r) => r === 'duplicate').length, 5);
      assert.equal(await recordObservation(id, { ...o, badPosture: true }), 'conflict');
      assert.equal(await recordObservation(id, { ...o, eventId: randomUUID() }), 'conflict');
      assert.equal(
        await recordObservation(id, {
          ...o,
          eventId: randomUUID(),
          startMs: o.endMs,
          endMs: now,
          activity: 'Browsing',
        }),
        'saved',
      );
    } finally {
      await query('DELETE FROM users WHERE id=$1', [id]);
    }
  },
);
