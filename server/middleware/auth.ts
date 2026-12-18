import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DemoUserProfile, UserRole } from '@/types/sidepark';
import type { DataStore } from '../db/store';
import { SupabaseStore } from '../db/supabase-store';

export type AuthTokenVerifier = (token: string) => Promise<DemoUserProfile | null>;

export async function resolveActor(
  request: FastifyRequest,
  store: DataStore,
  customVerifier?: AuthTokenVerifier
): Promise<DemoUserProfile | null> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  if (customVerifier) {
    return customVerifier(token);
  }

  if (store instanceof SupabaseStore) {
    return store.verifyAccessToken(token);
  }

  // Never fall back to fake authentication when Supabase is not configured.
  return null;
}

export async function requireRole(
  request: FastifyRequest,
  reply: FastifyReply,
  store: DataStore,
  allowedRoles: UserRole[],
  customVerifier?: AuthTokenVerifier
): Promise<DemoUserProfile | null> {
  const actor = await resolveActor(request, store, customVerifier);
  if (!actor) {
    reply.code(401).send({
      error: 'UNAUTHORIZED',
      message: 'Authentication required. Please sign in with your account.',
    });
    return null;
  }

  if (actor.account_status === 'SUSPENDED') {
    reply.code(403).send({
      error: 'ACCOUNT_SUSPENDED',
      message: 'Your account is currently suspended. Contact an administrator.',
    });
    return null;
  }

  if (!allowedRoles.includes(actor.role)) {
    reply.code(403).send({
      error: 'FORBIDDEN',
      message: `Role ${actor.role} is not permitted for this operation.`,
    });
    return null;
  }

  return actor;
}
