import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const PROTECTED_RULES: Array<{ prefix: string; roles: string[] }> = [
  { prefix: '/driver/dashboard', roles: ['DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN'] },
  { prefix: '/ops', roles: ['SHOPKEEPER', 'VOLUNTEER', 'ADMIN'] },
  { prefix: '/steward', roles: ['SHOPKEEPER', 'ADMIN'] },
  { prefix: '/volunteer', roles: ['VOLUNTEER', 'ADMIN'] },
  { prefix: '/nmc-admin', roles: ['ADMIN'] },
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rule = PROTECTED_RULES.find((r) => pathname.startsWith(r.prefix));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    if (rule) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'supabase_not_configured');
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!rule) {
    return response;
  }

  if (!user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, account_status')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || profile.account_status === 'SUSPENDED') {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('error', 'account_suspended');
    return NextResponse.redirect(loginUrl);
  }

  if (!rule.roles.includes(profile.role)) {
    const unauthUrl = new URL('/unauthorized', request.url);
    unauthUrl.searchParams.set('required', rule.roles.join(','));
    unauthUrl.searchParams.set('current', profile.role);
    return NextResponse.redirect(unauthUrl);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};

