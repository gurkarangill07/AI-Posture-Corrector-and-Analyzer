import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth';
import { sessionKey, sessionName } from '@/lib/session';
import { validNewPassword, passwordRule } from '@/lib/password-policy';
import type { NextRequest } from 'next/server';
import { hashPassword, passwordMatches } from '@/lib/password';
import { query } from '@/lib/db';

export const runtime = 'nodejs';

type PasswordBody = {
  currentPassword?: string;
  newPassword?: string;
};

type UserPasswordRow = {
  id: number;
  password: string | null;
};

export async function POST(req: NextRequest) {
  const body: PasswordBody = (await req.json().catch(() => ({}))) ?? {};
  const userSession = await getSession();
  if (!userSession) return new Response('Sign in required.', { status: 401 });
  const currentPassword =
    typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword || !newPassword) {
    return new Response("Missing 'currentPassword', or 'newPassword'.", {
      status: 400
    });
  }

  if (!validNewPassword(newPassword)) {
    return new Response(passwordRule, {
      status: 400
    });
  }

  if (newPassword === currentPassword) {
    return new Response('New password must be different from current password.', {
      status: 400
    });
  }

  const existing = await query<UserPasswordRow>(
    `
      SELECT id, password
      FROM users
      WHERE id = $1
      ORDER BY id DESC
      LIMIT 1;
    `,
    [userSession.id]
  );

  const user = existing.rows[0];
  if (!user) {
    return new Response('Account not found.', { status: 404 });
  }

  if (!await passwordMatches(currentPassword, user.password)) {
    return new Response('Current password is incorrect.', { status: 401 });
  }

  const nextPasswordHash = await hashPassword(newPassword);
  const updated = await query<{ id: number }>(
    `
      WITH changed AS (
        UPDATE users SET password = $2, auth_version = auth_version + 1
        WHERE id = $1 AND password = $3 RETURNING id, auth_version
      ), retained AS (
        UPDATE auth_sessions s SET auth_version = c.auth_version
        FROM changed c WHERE s.token_hash = $4 AND s.user_id = c.id
      )
      SELECT id FROM changed;
    `,
    [user.id, nextPasswordHash, user.password, sessionKey((await cookies()).get(sessionName)?.value)]
  );

  if (!updated.rows[0]) {
    return new Response('Failed to update password.', { status: 500 });
  }

  return Response.json({ ok: true });
}
