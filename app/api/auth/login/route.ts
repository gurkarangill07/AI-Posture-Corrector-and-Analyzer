import { cookies } from 'next/headers';
import { issueSession, sessionName, sessionLifetime } from '@/lib/session';
import type { NextRequest } from 'next/server';
import { hashPassword, passwordMatches } from '@/lib/password';
import { query } from '@/lib/db';

export const runtime = 'nodejs';

type LoginBody = {
  email?: string;
  password?: string;
};

type UserRow = {
  id: number;
  auth_version: string;
  email: string | null;
  username: string | null;
  password: string | null;
};

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export async function POST(req: NextRequest) {
  const body: LoginBody = (await req.json().catch(() => ({}))) ?? {};
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    return new Response("Missing 'email' or 'password'.", { status: 400 });
  }

  const result = await query<UserRow>(
    'SELECT id, auth_version, email, username, password FROM users WHERE email = $1 LIMIT 1;',
    [email]
  );

  const user = result.rows[0];
  if (!user || !await passwordMatches(password, user.password)) {
    return new Response('Invalid email or password.', { status: 401 });
  }

  if (user.password?.startsWith('sha256:')) {
    const updated = await query(
      'UPDATE users SET password=$1 WHERE id=$2 AND password=$3 RETURNING id',
      [await hashPassword(password), user.id, user.password]
    );
    if (!updated.rowCount) return new Response('Sign in again.', { status: 409 });
  }

  const jar = await cookies();
  const token = await issueSession(user.id, user.auth_version, jar.get(sessionName)?.value);
  jar.set(sessionName, token, {
    path: '/', maxAge: sessionLifetime, sameSite: 'lax', httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || req.nextUrl.protocol === 'https:'
  });
  return Response.json({
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      username: user.username
    }
  });
}
