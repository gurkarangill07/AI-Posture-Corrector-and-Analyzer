import { NextResponse, type NextRequest } from 'next/server';
import { lookupSession, sessionName } from '@/lib/session';

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    // All writes are same-origin JSON. Route handlers still authorize their data.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const origin = request.headers.get('origin');
      const site = request.headers.get('sec-fetch-site');
      if ((site && site !== 'same-origin') ||
          (origin && origin !== request.nextUrl.origin &&
           origin !== `${request.nextUrl.protocol}//${request.headers.get('host')}`)) {
        return new Response('Cross-origin write denied.', { status: 403 });
      }
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return new Response('Use JSON.', { status: 415 });
      }
    }
    return NextResponse.next();
  }

  const user = await lookupSession(request.cookies.get(sessionName)?.value);
  if (!user) return NextResponse.redirect(new URL('/login', request.url));
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/api/:path*', '/dashboard/:path*', '/monitor/:path*', '/reminders/:path*',
    '/ai/:path*', '/leaderboard/:path*', '/share/:path*', '/profile/:path*'
  ]
};
