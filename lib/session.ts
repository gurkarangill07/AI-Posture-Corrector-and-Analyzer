import { createHash, randomBytes } from 'node:crypto';
import { query } from '@/lib/db';

export const sessionName = 'sauron-session';
export const sessionLifetime = 7 * 24 * 60 * 60;
export type Session = { id: number; email: string };

export function sessionKey(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return createHash('sha256').update(token).digest('hex');
}

export async function lookupSession(token?: string): Promise<Session | null> {
  const hash = sessionKey(token);
  if (!hash) return null;
  const result = await query<Session>(
    `SELECT u.id, u.email FROM auth_sessions s
     JOIN users u ON u.id = s.user_id AND u.auth_version = s.auth_version
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hash]
  );
  return result.rows[0] ?? null;
}

export async function issueSession(id: number, version: string, previous?: string) {
  const token = randomBytes(32).toString('hex');
  const created = await query(
    `WITH cleanup AS (
       DELETE FROM auth_sessions WHERE token_hash = $5 OR expires_at <= now()
     )
     INSERT INTO auth_sessions (token_hash, user_id, auth_version, expires_at)
     SELECT $1, id, auth_version, now() + $4 * interval '1 second'
     FROM users WHERE id = $2 AND auth_version = $3`,
    [sessionKey(token), id, version, sessionLifetime, sessionKey(previous)]
  );
  if (!created.rowCount) throw new Error('Could not create session');
  return token;
}
