import { getLeaderboard } from '@/lib/db';
import { getSession } from '@/lib/auth';

export async function GET() {
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });
  return Response.json({
    updatedAt: Math.floor(Date.now() / 1000),
    entries: await getLeaderboard(user.id),
  });
}
