import { getSession } from '@/lib/auth';
import type { NextRequest } from 'next/server';
import { query } from '@/lib/db';

export const runtime = 'nodejs';

type ProfileRow = {
  id: number;
  email: string | null;
  name: string | null;
  lastname: string | null;
  username: string | null;
};

type ProfileBody = {
  name?: string;
  bio?: string;
};

function normalizeText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function toProfilePayload(row: ProfileRow) {
  return {
    email: row.email ?? '',
    name: row.name ?? '',
    bio: row.lastname ?? '',
    username: row.username ?? ''
  };
}

export async function GET() {
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });

  const result = await query<ProfileRow>(
    `
      SELECT id, email, name, lastname, username
      FROM users
      WHERE id = $1
      ORDER BY id DESC
      LIMIT 1;
    `,
    [user.id]
  );

  const row = result.rows[0];
  if (!row) {
    return Response.json({ profile: null }, { status: 404 });
  }

  return Response.json({ profile: toProfilePayload(row) });
}

export async function POST(req: NextRequest) {
  const body: ProfileBody = (await req.json().catch(() => ({}))) ?? {};
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });
  const name = normalizeText(body.name, 100);
  const bio = normalizeText(body.bio, 100);

  const updated = await query<ProfileRow>(
    `UPDATE users SET name = $2, lastname = $3
     WHERE id = $1 RETURNING id, email, name, lastname, username;`,
    [user.id, name || null, bio || null]
  );
  const saved = updated.rows[0];
  if (!saved) return new Response('Account not found.', { status: 404 });

  return Response.json({ ok: true, profile: toProfilePayload(saved) });
}
