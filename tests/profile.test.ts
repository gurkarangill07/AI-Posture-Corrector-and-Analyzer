import test from 'node:test';
import assert from 'node:assert/strict';
import { profileFields } from '../lib/profile-fields';

test('profile fields preserve long biographies or explicitly reject overflow', () => {
  for (const length of [0, 100, 140, 500]) {
    const bio = 'x'.repeat(length);
    assert.deepEqual(profileFields(' Name ', bio), { name: 'Name', bio });
  }
  assert.equal(profileFields('Name', 'x'.repeat(501)), null);
  assert.equal(profileFields('x'.repeat(101), ''), null);
  assert.equal(profileFields('Name', undefined), null);
});
