import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt);
  return `scrypt-v1:${salt}:${key.toString('hex')}`;
}

// Recognize the previous signup format only for migration after a successful login.
// Plaintext and placeholder credentials require an independently verified reset.
export async function passwordMatches(input: string, stored: string | null) {
  if (!stored) return false;
  if (/^sha256:[a-f0-9]{64}$/.test(stored)) {
    return timingSafeEqual(createHash('sha256').update(input).digest(), Buffer.from(stored.slice(7), 'hex'));
  }
  const match = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(stored);
  return Boolean(match && timingSafeEqual(await derive(input, match[1]), Buffer.from(match[2], 'hex')));
}
