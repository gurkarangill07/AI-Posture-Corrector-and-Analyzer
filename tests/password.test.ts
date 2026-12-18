import assert from 'node:assert/strict';
import test from 'node:test';
import { validNewPassword } from '../lib/password-policy';

test('registration and password updates use one password policy', () => {
  for (const invalid of [null, 123, '       ', '        ', '1234567', 'x'.repeat(257)]) {
    assert.equal(validNewPassword(invalid), false);
  }
  assert.equal(validNewPassword('  abcdef'), true);
  assert.equal(validNewPassword('a'.repeat(256)), true);
});

import { createHash } from 'node:crypto';
import { hashPassword, passwordMatches } from '../lib/password';

test('salted passwords preserve whitespace and support legacy hash migration only', async () => {
  const password = '  Example password ';
  const stored = await hashPassword(password);
  assert.notEqual(stored, await hashPassword(password));
  assert.equal(await passwordMatches(password, stored), true);
  assert.equal(await passwordMatches(password.trim(), stored), false);
  assert.equal(await passwordMatches(password, password), false);
  assert.equal(await passwordMatches(password, null), false);
  const previous = 'sha256:' + createHash('sha256').update(password).digest('hex');
  assert.equal(await passwordMatches(password, previous), true);
});
