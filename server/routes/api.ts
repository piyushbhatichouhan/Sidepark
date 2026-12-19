import type { FastifyInstance, FastifyReply } from 'fastify';
import type { DataStore } from '../db/store';
import { StoreError } from '../db/local-store';
import {
  adminUserAssignmentsSchema,
  adminUserRoleSchema,
  authorizationUpdateSchema,
  claimPassSchema,
  createZoneSchema,
  feedbackSubmissionSchema,
  policyUpdateSchema,
  profileUpdateSchema,
  qrCreateSchema,
  reportSubmissionSchema,
  resolveConflictSchema,
  resolveIncidentSchema,
  updateZoneSchema,
  whatsappSimSchema,
} from '../validation/schemas';
import {
  requireRole,
  resolveActor,
  type AuthTokenVerifier,
} from '../middleware/auth';
import { parseWhatsAppCommand } from '../services/whatsapp-parser';

function handleError(err: unknown, reply: FastifyReply) {
  if (err instanceof StoreError) {
    return reply.code(err.statusCode).send({ error: err.code, message: err.message });
  }
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  return reply.code(500).send({ error: 'INTERNAL_ERROR', message: msg });
}

export function registerApiRoutes(
  app: FastifyInstance,
  store: DataStore,
  sseClients: Set<FastifyReply>,
  customVerifier?: AuthTokenVerifier
) {
  const supabaseConfigured = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );



  app.get('/', async () => ({
    ok: true,
    service: 'sidepark-fastify-api',
    note: 'This is the Fastify REST API port. Open the Next.js web application on port 3000 (or route / to :3000 in your reverse proxy).',
    health: '/api/health',
  }));

  app.get('/api/health', async () => ({
    ok: true,
    service: 'sidepark-fastify-api',
    storage_mode: store.mode,
    supabase_configured: supabaseConfigured,
    timestamp: new Date().toISOString(),
  }));

  // Realtime Server-Sent Events stream
  app.get('/api/events', async (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.write(
      `data: ${JSON.stringify({ type: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`
    );

    sseClients.add(reply);
    const keepAlive = setInterval(() => {
      try {
        reply.raw.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    request.raw.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(reply);
    });
    return reply;
  });

  // Current authenticated user & safe profile management
  app.get('/api/auth/me', async (request) => {
    const actor = await resolveActor(request, store, customVerifier);
    return { user: actor, supabase_configured: supabaseConfigured };
  });

  app.get('/api/profile', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    return { profile: actor };
  });

  app.patch('/api/profile', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    const parsed = profileUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Only full_name and phone may be updated.',
        issues: parsed.error.issues,
      });
    }
    try {
      const profile = await store.updateOwnProfile(actor.id, parsed.data);
      return { profile };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.get('/api/driver/passes', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    const passes = await store.listUserPasses(actor.id);
    return { passes };
  });

  // Zones & discovery (public read)
  app.get('/api/zones', async (request) => {
    const q = request.query as { includeBaseline?: string; onlyApproved?: string };
    const includeBaseline = q.includeBaseline !== 'false';
    const onlyApproved = q.onlyApproved === 'true';
    const zones = await store.listZones({ includeBaseline, onlyApproved });
    return { storage_mode: store.mode, zones };
  });

  app.get('/api/zones/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const zone = await store.getZone(id);
    if (!zone) return reply.code(404).send({ error: 'ZONE_NOT_FOUND', message: 'Lane not found.' });
    return { zone };
  });

  // In-app street-network turn-by-turn navigation (OSRM + direct fallback)
  app.get('/api/navigate', async (request, reply) => {
    const q = request.query as Record<string, string | undefined>;
    const fromLat = Number(q.fromLat);
    const fromLng = Number(q.fromLng);
    const toLat = Number(q.toLat);
    const toLng = Number(q.toLng);
    const profile = q.profile === 'foot' ? 'foot' : 'driving';

    if (
      !Number.isFinite(fromLat) ||
      !Number.isFinite(fromLng) ||
      !Number.isFinite(toLat) ||
      !Number.isFinite(toLng)
    ) {
      return reply.code(400).send({
        error: 'INVALID_COORDINATES',
        message: 'Valid fromLat, fromLng, toLat, and toLng are required.',
      });
    }

    const osrmProfile = profile === 'foot' ? 'foot' : 'driving';
    const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(osrmUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry: { type: 'LineString'; coordinates: [number, number][] };
            legs: Array<{
              steps: Array<{
                distance: number;
                duration: number;
                name: string;
                maneuver: {
                  type: string;
                  modifier?: string;
                  location: [number, number];
                };
              }>;
            }>;
          }>;
        };

        const route = data.routes?.[0];
        if (data.code === 'Ok' && route) {
          const steps = (route.legs?.[0]?.steps || []).map((s) => {
            const type = s.maneuver?.type || 'continue';
            const mod = s.maneuver?.modifier ? ` ${s.maneuver.modifier}` : '';
            const street = s.name ? ` onto ${s.name}` : '';
            let instruction = `Continue${street}`;
            if (type === 'depart') instruction = `Head${mod}${street}`;
            else if (type === 'arrive') instruction = 'Arrive at parking lane';
            else if (type === 'turn') instruction = `Turn${mod}${street}`;
            else if (type === 'roundabout' || type === 'rotary')
              instruction = `Take roundabout${street}`;
            else if (type === 'new name' || type === 'continue')
              instruction = `Continue${street}`;

            return {
              instruction: instruction.trim(),
              maneuver_type: type,
              modifier: s.maneuver?.modifier || null,
              street_name: s.name || '',
              distance_m: Math.round(s.distance),
              duration_s: Math.round(s.duration),
              location: s.maneuver.location,
            };
          });

          return {
            routing_source: 'OSRM_STREET_NETWORK',
            profile,
            total_distance_m: Math.round(route.distance),
            total_duration_s: Math.round(route.duration),
            geometry: route.geometry,
            steps,
          };
        }
      }
    } catch {
      // Fall through to haversine corridor fallback
    }

    // Haversine direct corridor fallback if OSRM is unreachable
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(toLat - fromLat);
    const dLng = toRad(toLng - fromLng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.sin(dLng / 2) ** 2;
    const distM = Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    const speedMps = profile === 'foot' ? 1.3 : 5.5;

    return {
      routing_source: 'DIRECT_CORRIDOR_FALLBACK',
      profile,
      total_distance_m: distM,
      total_duration_s: Math.max(15, Math.round(distM / speedMps)),
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [fromLng, fromLat],
          [toLng, toLat],
        ],
      },
      steps: [
        {
          instruction: 'Head toward target parking lane (direct corridor)',
          maneuver_type: 'depart',
          modifier: null,
          street_name: '',
          distance_m: distM,
          duration_s: Math.max(15, Math.round(distM / speedMps)),
          location: [fromLng, fromLat] as [number, number],
        },
        {
          instruction: 'Arrive at parking lane',
          maneuver_type: 'arrive',
          modifier: null,
          street_name: '',
          distance_m: 0,
          duration_s: 0,
          location: [toLng, toLat] as [number, number],
        },
      ],
    };
  });

  app.post('/api/zones', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const parsed = createZoneSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const zone = await store.createZone(
        {
          ...parsed.data,
          entry_latitude: null,
          entry_longitude: null,
          delivery_window_minutes: parsed.data.delivery_drop_bays > 0 ? 15 : null,
          residential_start_hour: parsed.data.residential_start_hour ?? null,
          residential_end_hour: parsed.data.residential_end_hour ?? null,
        },
        actor
      );
      return reply.code(201).send({ zone });
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.patch('/api/zones/:id', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { id } = request.params as { id: string };
    const parsed = updateZoneSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const zone = await store.updateZone(id, parsed.data, actor);
      return { zone };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.patch('/api/zones/:id/authorization', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { id } = request.params as { id: string };
    const parsed = authorizationUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const zone = await store.updateAuthorization(
        id,
        {
          authorization_status: parsed.data.authorization_status,
          authorizing_authority: parsed.data.authorizing_authority,
          reference_number: parsed.data.reference_number ?? null,
          authorization_notes: parsed.data.authorization_notes,
        },
        actor
      );
      return { zone };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  // Availability reporting (Shopkeepers / Volunteers / Admin)
  app.get('/api/reports', async (request) => {
    const q = request.query as { zoneId?: string; limit?: string };
    const reports = await store.listReports(q.zoneId, q.limit ? Number(q.limit) : 50);
    return { reports };
  });

  app.post('/api/reports', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    const parsed = reportSubmissionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const result = await store.submitReport({ ...parsed.data, actor });
      return reply.code(201).send(result);
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.post('/api/steward/whatsapp', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    const parsed = whatsappSimSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const zone = await store.getZone(parsed.data.zone_id);
    if (!zone) return reply.code(404).send({ error: 'ZONE_NOT_FOUND', message: 'Lane not found.' });

    const commandResult = parseWhatsAppCommand(parsed.data.command, zone);
    if ('error' in commandResult) {
      return reply.code(400).send({ error: 'INVALID_WHATSAPP_COMMAND', message: commandResult.error });
    }
    try {
      const res = await store.submitReport({
        zone_id: zone.id,
        actor,
        reported_available_2w: commandResult.available2w,
        reported_available_4w: commandResult.available4w,
        is_obstruction: commandResult.isObstruction,
        note: commandResult.summary,
        channel: 'WHATSAPP_SIM',
      });
      return {
        ...res,
        bot_reply: `SidePark Bot (Simulated): Recorded ${zone.name} — 2W: ${commandResult.available2w}/${zone.capacity_2w}, 4W: ${commandResult.available4w}/${zone.capacity_4w}.`,
      };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  // Public Driver Feedback (zero-login allowed, rate-limited)
  app.get('/api/feedback', async (request) => {
    const q = request.query as { zoneId?: string };
    const feedbacks = await store.listFeedbacks(q.zoneId, 40);
    return { feedbacks };
  });

  app.post(
    '/api/feedback',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = feedbackSubmissionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      }
      try {
        const result = await store.submitPublicFeedback(parsed.data);
        return reply.code(201).send(result);
      } catch (err) {
        return handleError(err, reply);
      }
    }
  );

  // Parking Passes (public claim allowed, attaches user_id if logged in, rate-limited)
  app.get('/api/passes', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const q = request.query as { q?: string };
    const passes = await store.listPasses(q.q);
    return { passes };
  });

  app.post(
    '/api/passes/claim',
    { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = claimPassSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      }
      const actor = await resolveActor(request, store, customVerifier);
      try {
        const result = await store.claimParkingSlot({
          ...parsed.data,
          user_id: actor?.id ?? null,
        });
        return reply.code(201).send(result);
      } catch (err) {
        return handleError(err, reply);
      }
    }
  );

  app.post('/api/passes/cleanup', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const result = await store.cleanupExpiredPasses();
    return { ok: true, ...result };
  });

  app.get('/api/passes/verify/:query', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { query } = request.params as { query: string };
    const matches = await store.listPasses(query);
    return { query, matches };
  });

  // Incidents, logs, policy, QR, analytics
  app.get('/api/incidents', async (request) => {
    const q = request.query as { status?: 'OPEN' | 'RESOLVED' | 'DISMISSED' };
    const incidents = await store.listIncidents(q.status);
    return { incidents };
  });

  app.patch('/api/incidents/:id', async (request, reply) => {
    const actor = await requireRole(
      request,
      reply,
      store,
      ['SHOPKEEPER', 'VOLUNTEER', 'ADMIN'],
      customVerifier
    );
    if (!actor) return;
    const { id } = request.params as { id: string };
    const parsed = resolveIncidentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const incident = await store.resolveIncident(id, parsed.data, actor);
      return { incident };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.get('/api/steward-logs', async (request) => {
    const q = request.query as { zoneId?: string };
    const logs = await store.listStewardLogs(q.zoneId, 40);
    return { logs };
  });

  app.get('/api/audit-logs', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const logs = await store.listAuditLogs(80);
    return { logs };
  });

  // Admin User & Assignment Management
  app.get('/api/admin/users', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const users = await store.getProfiles();
    return { users };
  });

  app.patch('/api/admin/users/:id/role', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { id } = request.params as { id: string };
    const parsed = adminUserRoleSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const user = await store.updateUserRoleAndStatus(id, parsed.data, actor);
      return { user };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.put('/api/admin/users/:id/assignments', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { id } = request.params as { id: string };
    const parsed = adminUserAssignmentsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const user = await store.setUserAssignments(id, parsed.data.zone_ids, actor);
      return { user };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.post('/api/admin/conflicts/:zoneId/resolve', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const { zoneId } = request.params as { zoneId: string };
    const parsed = resolveConflictSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const zone = await store.resolveConflict(zoneId, parsed.data, actor);
      return { zone };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.get('/api/policy', async () => {
    const policy = await store.getPolicyRule();
    return { policy };
  });

  app.patch('/api/policy', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const parsed = policyUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const policy = await store.updatePolicyRule(parsed.data, actor);
      return { policy };
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.get('/api/qr-codes', async () => {
    const qrCodes = await store.listQRCodes();
    return { qrCodes };
  });

  app.post('/api/qr-codes', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const parsed = qrCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const qr = await store.createQRCode(
        {
          cluster_id: parsed.data.cluster_id,
          zone_id: parsed.data.zone_id ?? null,
          junction_label: parsed.data.junction_label,
        },
        actor
      );
      return reply.code(201).send({ qr });
    } catch (err) {
      return handleError(err, reply);
    }
  });

  app.get('/api/analytics', async () => {
    const summary = await store.getAnalyticsSummary();
    return summary;
  });

  app.get('/api/admin/export-csv', async (request, reply) => {
    const actor = await requireRole(request, reply, store, ['ADMIN'], customVerifier);
    if (!actor) return;
    const zones = await store.listZones({ includeBaseline: true });
    const headers = [
      'Code',
      'Name',
      'Cluster',
      'Kind',
      'Latitude',
      'Longitude',
      'WalkingDistanceM',
      'Capacity2W',
      'Available2W',
      'Capacity4W',
      'Available4W',
      'AvailabilityState',
      'AuthorizationStatus',
      'SimulatedAuth',
      'Freshness',
      'ConfidencePct',
      'ConflictFlag',
    ];
    const rows = zones.map((z) =>
      [
        z.code,
        `"${z.name.replace(/"/g, '""')}"`,
        z.cluster_id,
        z.zone_kind,
        z.latitude,
        z.longitude,
        z.walking_distance_m,
        z.capacity_2w,
        z.snapshot.claimable_2w,
        z.capacity_4w,
        z.snapshot.claimable_4w,
        z.snapshot.availability_state,
        z.authorization_status,
        z.is_simulated_authorization,
        z.snapshot.freshness_category,
        z.snapshot.confidence_score,
        z.snapshot.conflict_flag,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="sidepark-nagpur-lanes.csv"');
    return csv;
  });
}
