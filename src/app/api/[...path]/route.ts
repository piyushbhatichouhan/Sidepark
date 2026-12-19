import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { FastifyInstance } from 'fastify';
import { buildFastifyApp } from '../../../../server/index';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXTERNAL_FASTIFY_URL = process.env.FASTIFY_INTERNAL_URL || '';
let externalFastifyUnavailableUntil = 0;

interface EmbeddedFastifyHandle {
  app: FastifyInstance;
  subscribeEvents: (fn: (payload: string) => void) => () => void;
}

let cachedAppPromise: Promise<EmbeddedFastifyHandle> | null = null;

async function getEmbeddedFastify(): Promise<EmbeddedFastifyHandle> {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      const { app, subscribeEvents } = buildFastifyApp();
      await app.ready();
      return { app, subscribeEvents };
    })();
  }
  return cachedAppPromise;
}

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

async function handleWithEmbeddedFastify(
  request: NextRequest,
  apiPath: string,
  search: string,
  token: string | null
) {
  const { app, subscribeEvents } = await getEmbeddedFastify();

  if (apiPath === '/api/events') {
    const isServerless = Boolean(process.env.NETLIFY || process.env.VERCEL);
    if (isServerless) {
      const payload = `data: ${JSON.stringify({
        type: 'CONNECTED',
        mode: 'serverless',
        timestamp: new Date().toISOString(),
      })}\n\n`;
      return new NextResponse(payload, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let keepAlive: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`
          )
        );

        unsubscribe = subscribeEvents((payload) => {
          try {
            controller.enqueue(encoder.encode(payload));
          } catch {
            unsubscribe?.();
            if (keepAlive) clearInterval(keepAlive);
          }
        });

        keepAlive = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': keepalive\n\n'));
          } catch {
            unsubscribe?.();
            if (keepAlive) clearInterval(keepAlive);
          }
        }, 20000);
      },
      cancel() {
        unsubscribe?.();
        if (keepAlive) clearInterval(keepAlive);
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  const headers: Record<string, string> = {};
  const cookie = request.headers.get('cookie');
  if (cookie) headers.cookie = cookie;
  const contentType = request.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;
  if (token) headers.authorization = `Bearer ${token}`;

  const method = request.method as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  const payload =
    method === 'GET' ? undefined : Buffer.from(await request.arrayBuffer());

  const res = await app.inject({
    method,
    url: `${apiPath}${search}`,
    headers,
    payload,
  });

  const resHeaders = new Headers();
  const resContentType = res.headers['content-type'];
  if (typeof resContentType === 'string') {
    resHeaders.set('content-type', resContentType);
  }
  const resDisposition = res.headers['content-disposition'];
  if (typeof resDisposition === 'string') {
    resHeaders.set('content-disposition', resDisposition);
  }

  return new NextResponse(new Uint8Array(res.rawPayload), {
    status: res.statusCode,
    headers: resHeaders,
  });
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const apiPath = `/api/${path.join('/')}`;
  const search = request.nextUrl.search || '';
  const token = await resolveBearerToken(request);

  const isServerless = Boolean(process.env.NETLIFY || process.env.VERCEL);
  const isLoopbackExternal = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(
    EXTERNAL_FASTIFY_URL
  );

  // Use embedded Fastify directly when no external Fastify URL is configured,
  // when a loopback URL is set inside a serverless runtime, or while cooled down
  if (
    !EXTERNAL_FASTIFY_URL ||
    (isServerless && isLoopbackExternal) ||
    Date.now() < externalFastifyUnavailableUntil
  ) {
    try {
      return await handleWithEmbeddedFastify(request, apiPath, search, token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Embedded API error';
      return NextResponse.json(
        { error: 'INTERNAL_API_ERROR', message: msg },
        { status: 500 }
      );
    }
  }

  const targetUrl = `${EXTERNAL_FASTIFY_URL}${apiPath}${search}`;
  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  if (token) headers.set('authorization', `Bearer ${token}`);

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
    // Cache connection failure briefly so single-port deployments don't retry ECONNREFUSED on every request
    externalFastifyUnavailableUntil = Date.now() + 30_000;
    // Graceful fallback to embedded Fastify if external port isn't running
    try {
      return await handleWithEmbeddedFastify(request, apiPath, search, token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SidePark API server is unavailable.';
      return NextResponse.json(
        {
          error: 'INTERNAL_API_ERROR',
          message: msg,
        },
        { status: 500 }
      );
    }
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PATCH = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
