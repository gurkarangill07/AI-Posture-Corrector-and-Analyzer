import { validAvatar } from '@/lib/avatar';
import { profileFields } from '@/lib/profile-fields';
import { getSession } from '@/lib/auth';
import type { NextRequest } from 'next/server';
import { query } from '@/lib/db';

export const runtime = 'nodejs';

type ProfileRow = {
  id: number;
  email: string | null;
  name: string | null;
  bio: string | null;
  avatar: string | null;
  username: string | null;
};

type ProfileBody = {
  name?: string;
  bio?: string;
  avatar?: string | null;
};

function toProfilePayload(row: ProfileRow) {
  return {
    email: row.email ?? '',
    name: row.name ?? '',
    bio: row.bio ?? '',
    avatar: row.avatar,
    username: row.username ?? ''
  };
}

export async function GET() {
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });

  const result = await query<ProfileRow>(
    `
      SELECT id, email, name, bio, avatar, username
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
  const fields = profileFields(body.name, body.bio);
  if (!fields) return new Response('Name must be at most 100 characters and bio at most 500.', { status: 400 });
  const { name, bio } = fields;
  if (body.avatar != null && !validAvatar(body.avatar)) {
    return new Response('Invalid profile image. Use a PNG thumbnail up to 256 pixels.', { status: 400 });
  }

  const updated = await query<ProfileRow>(
    `UPDATE users SET name = $2, bio = $3, avatar = CASE WHEN $4 THEN $5 ELSE avatar END
     WHERE id = $1 RETURNING id, email, name, bio, avatar, username;`,
    [user.id, name || null, bio || null, body.avatar !== undefined, body.avatar ?? null]
  );
  const saved = updated.rows[0];
  if (!saved) return new Response('Account not found.', { status: 404 });

  return Response.json({ ok: true, profile: toProfilePayload(saved) });
}
