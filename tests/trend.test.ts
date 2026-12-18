import test from 'node:test';
import assert from 'node:assert/strict';
import { duration, trendPoint } from '../lib/trend';

test('chart gaps, clean hours and measured issue percentages are distinct', () => {
  assert.deepEqual(
    [0, 1, 2].map((i) => trendPoint({ trackedSeconds: i * 20, affectedSeconds: i === 2 ? 10 : 0 })),
    [null, 0, 25],
  );
  assert.equal(duration(0), '0s');
  assert.equal(duration(59), '59s');
  assert.equal(duration(3660), '1h 1m');
});
