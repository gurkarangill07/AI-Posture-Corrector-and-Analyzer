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

import { validAvatar } from '../lib/avatar';

test('avatars must be bounded PNG thumbnails', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  assert.ok(validAvatar(image));
  for (const value of [null, '', 'https://example.test/photo', 'data:image/svg+xml;base64,eA==',
    image.slice(0, -8), image + 'x'.repeat(400000)]) {
    assert.equal(validAvatar(value), false);
  }
});
