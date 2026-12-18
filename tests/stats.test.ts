import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dailyStats } from '../lib/stats';
import { recordObservation } from '../lib/observations';
import { query } from '../lib/db';

test(
  'day and hour boundaries split real data without double-counting',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const {
      rows: [{ id }],
    } = await query('INSERT INTO users(email) VALUES ($1) RETURNING id', [
      randomUUID() + '@example.test',
    ]);
    try {
      const now = Date.now();
      const start = now - 86400000;
      const base = {
        sessionId: randomUUID(),
        activity: 'Studying',
        badPosture: true,
        tooClose: true,
      };
      for (const mid of [start, start + 3600000]) {
        await recordObservation(id, {
          ...base,
          eventId: randomUUID(),
          startMs: mid - 2000,
          endMs: mid + 2000,
        });
      }
      const result = await dailyStats(id, now);
      assert.equal(result.userScore, null);
      assert.equal(result.affectedSeconds, 6);
      assert.equal(result.buckets[0].affectedSeconds, 4);
      assert.equal(result.buckets[1].trackedSeconds, 2);
      assert.equal(result.buckets[2].trackedSeconds, 0);
      assert.equal(result.weekSeconds, 8);
      assert.equal(result.activityBreakdown.Studying, 6);
    } finally {
      await query('DELETE FROM users WHERE id=$1', [id]);
    }
  },
);

test(
  'coach receives measured seconds split by activity, with no idle credit',
  { skip: process.env.TEST_POSTGRES !== '1' },
  async () => {
    const { getUserHistory } = await import('../lib/db');
    const email = randomUUID() + '@example.test';
    const {
      rows: [{ id }],
    } = await query('INSERT INTO users(email) VALUES ($1) RETURNING id', [email]);
    try {
      const now = Date.now();
      const base = { sessionId: randomUUID(), badPosture: true, tooClose: false };
      for (const [i, activity] of ['Studying', 'Browsing'].entries()) {
        const startMs = now - 60000 + 10000 * i;
        await recordObservation(id, {
          ...base,
          activity,
          eventId: randomUUID(),
          startMs,
          endMs: startMs + 2000,
        });
      }
      const history = await getUserHistory(email, Math.floor(now / 1000) - 3600);
      assert.deepEqual(
        history.map((r) => [r.topic, r.bad_pos, r.session_time_minutes]),
        [
          ['Studying', 2, 2 / 60],
          ['Browsing', 2, 2 / 60],
        ],
      );
    } finally {
      await query('DELETE FROM users WHERE id=$1', [id]);
    }
  },
);
