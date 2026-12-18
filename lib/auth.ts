import { cookies } from 'next/headers';
import { lookupSession, sessionName } from '@/lib/session';

export async function getSession() {
  return lookupSession((await cookies()).get(sessionName)?.value);
}
