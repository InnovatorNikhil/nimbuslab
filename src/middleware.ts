import { NextResponse, type NextRequest } from 'next/server';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { verifySessionToken } from '@/lib/jwt';

/**
 * Edge Middleware provides fast UX route gating and role separation.
 * Security enforcement ALWAYS happens again inside backend API Route Handlers.
 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SYSTEM_CONFIG.auth.cookieName)?.value;

  const isAdminRoute = pathname.startsWith('/admin');
  const isDashboardRoute = pathname.startsWith('/dashboard');
  const isAuthPage = pathname === '/login' || pathname === '/register';

  if (!isAdminRoute && !isDashboardRoute && !isAuthPage) {
    return NextResponse.next();
  }

  const session = token ? await verifySessionToken(token) : null;

  if (isAuthPage) {
    if (session) {
      const target = session.role === 'ADMIN' ? '/admin' : '/dashboard';
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAdminRoute && session.role !== 'ADMIN') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (isDashboardRoute && session.role === 'ADMIN') {
    return NextResponse.redirect(new URL('/admin', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/dashboard/:path*', '/login', '/register'],
};
