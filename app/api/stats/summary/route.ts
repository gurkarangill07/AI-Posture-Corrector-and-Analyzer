import { getSession } from '@/lib/auth';
import { dailyStats } from '@/lib/stats';

export async function GET() {
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });
  return Response.json(await dailyStats(user.id), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
