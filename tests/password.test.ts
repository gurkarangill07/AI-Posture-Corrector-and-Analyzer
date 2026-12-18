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
