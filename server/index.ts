import Fastify, { type FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { LocalDemoStore } from './db/local-store';
import { SupabaseStore } from './db/supabase-store';
import type { DataStore } from './db/store';
import type { AuthTokenVerifier } from './middleware/auth';
import { registerApiRoutes } from './routes/api';

if (typeof process.loadEnvFile === 'function' && process.env.NODE_ENV !== 'test') {
  for (const envPath of ['.env.local', '.env']) {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // file optional
    }
  }
}

export function buildFastifyApp(customStore?: DataStore, customVerifier?: AuthTokenVerifier) {
  const app = Fastify({ logger: false });
  const sseClients = new Set<FastifyReply>();
  const eventSubscribers = new Set<(payload: string) => void>();

  const broadcastEvent = (ev: { type: string; zoneId?: string }) => {
    const payload = `data: ${JSON.stringify({ ...ev, timestamp: new Date().toISOString() })}\n\n`;
    for (const client of sseClients) {
      try {
        client.raw.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
    for (const subscriber of eventSubscribers) {
      try {
        subscriber(payload);
      } catch {
        eventSubscribers.delete(subscriber);
      }
    }
  };

  const subscribeEvents = (fn: (payload: string) => void) => {
    eventSubscribers.add(fn);
    return () => {
      eventSubscribers.delete(fn);
    };
  };

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  let store: DataStore;
  if (customStore) {
    store = customStore;
  } else if (supabaseUrl && serviceRoleKey) {
    store = new SupabaseStore(supabaseUrl, serviceRoleKey, broadcastEvent);
  } else {
    store = new LocalDemoStore(undefined, broadcastEvent);
  }

  app.register(cookie);
  app.register(cors, {
    origin: true,
    credentials: true,
  });
  app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  registerApiRoutes(app, store, sseClients, customVerifier);

  return { app, store, subscribeEvents };
}

async function start() {
  const port = Number(process.env.API_PORT || 4000);
  const { app, store } = buildFastifyApp();
  try {
    await app.listen({ port, host: '0.0.0.0' });
    console.log(
      `[SidePark API] Fastify listening on http://127.0.0.1:${port} (mode: ${store.mode})`
    );
  } catch (err) {
    console.error('[SidePark API] Failed to start:', err);
    process.exit(1);
  }
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('server/index.ts') || process.argv[1].endsWith('server\\index.ts'));

if (isMain) {
  start();
}
