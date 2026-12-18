import { getSession } from '@/lib/auth';
import { recordObservation, validObservation } from '@/lib/observations';

export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return new Response('Sign in required.', { status: 401 });
  if (req.headers.get('x-monitor-email') !== user.email)
    return new Response('Monitor account changed.', { status: 403 });
  const observation: unknown = await req.json().catch(() => null);
  if (!validObservation(observation)) return new Response('Invalid observation.', { status: 400 });
  const result = await recordObservation(user.id, observation);
  if (result === 'conflict') return new Response('Conflicting interval.', { status: 409 });
  return Response.json({ ok: true, result });
}
