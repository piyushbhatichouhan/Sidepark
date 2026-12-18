import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const FASTIFY_BASE = process.env.FASTIFY_INTERNAL_URL || 'http://127.0.0.1:4000';

async function resolveBearerToken(request: NextRequest): Promise<string | null> {
  const explicitAuth = request.headers.get('authorization');
  if (explicitAuth?.startsWith('Bearer ')) {
    return explicitAuth.slice(7);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  try {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll() {
          // BFF proxy does not mutate cookies
        },
      },
    });
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const search = request.nextUrl.search || '';
  const targetUrl = `${FASTIFY_BASE}/api/${path.join('/')}${search}`;

  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const token = await resolveBearerToken(request);
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  const method = request.method;
  const body =
    method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer();

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: 'no-store',
    });

    if (upstream.headers.get('content-type')?.includes('text/event-stream')) {
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const resHeaders = new Headers();
    const upContentType = upstream.headers.get('content-type');
    if (upContentType) resHeaders.set('content-type', upContentType);
    const upDisposition = upstream.headers.get('content-disposition');
    if (upDisposition) resHeaders.set('content-disposition', upDisposition);

    const payload = await upstream.arrayBuffer();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        error: 'FASTIFY_UNREACHABLE',
        message: 'SidePark Fastify API server is not running on port 4000.',
      },
      { status: 503 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PATCH = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
