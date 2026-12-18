import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionKey, lookupSession } from '../lib/session';

test('legacy flags and missing cookies cannot create a session', async () => {
  assert.equal(await lookupSession('1'), null);
  assert.equal(await lookupSession(), null);
  assert.equal(sessionKey('x'.repeat(64)), null);
  const value = 'a'.repeat(64);
  assert.notEqual(sessionKey(value), value);
  assert.match(sessionKey(value)!, /^[0-9a-f]{64}$/);
});
