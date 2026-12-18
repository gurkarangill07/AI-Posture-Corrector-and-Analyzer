import { cookies } from 'next/headers';
import { sessionKey, sessionName } from '@/lib/session';
import { query } from '@/lib/db';

export async function POST() {
  const jar = await cookies();
  const hash = sessionKey(jar.get(sessionName)?.value);
  if (hash) await query('DELETE FROM auth_sessions WHERE token_hash = $1', [hash]);
  jar.delete(sessionName);
  return Response.json({ ok: true });
}
