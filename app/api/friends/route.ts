import { getSession } from '@/lib/auth';
import { listFriends, addFriend } from '@/lib/friends';

export async function GET() {
  const session = await getSession();
  if (!session) return new Response('Sign in required.', { status: 401 });
  return Response.json({ friends: await listFriends(session.id) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return new Response('Sign in required.', { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.friendIdentifier !== 'string' || !body.friendIdentifier.trim())
    return new Response('Enter a username or email.', { status: 400 });
  const result = await addFriend(session.id, body.friendIdentifier);
  if (result.error) return new Response(result.error, { status: result.status });
  return Response.json({ ok: true, ...result });
}
