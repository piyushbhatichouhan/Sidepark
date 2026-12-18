import { z } from 'zod';

export const vehicleTypeSchema = z.enum(['2W', '4W']);
export const clusterIdSchema = z.enum(['sitabuldi', 'dharampeth', 'sadar', 'itwari']);
export const authorizationStatusSchema = z.enum([
  'APPROVED',
  'PENDING',
  'REJECTED',
  'TEMPORARILY_CLOSED',
]);

export const loginSchema = z.object({
  email: z.string().email(),
});

export const reportSubmissionSchema = z.object({
  zone_id: z.string().uuid(),
  reported_available_2w: z.number().int().min(0).max(500),
  reported_available_4w: z.number().int().min(0).max(200),
  delivery_drop_available: z.number().int().min(0).max(50).nullable().optional(),
  is_obstruction: z.boolean().optional().default(false),
  is_unauthorized_parking: z.boolean().optional().default(false),
  note: z.string().max(400).nullable().optional(),
  channel: z.enum(['WEB', 'WHATSAPP_SIM', 'MISSED_CALL_SIM']).optional().default('WEB'),
});

export const whatsappSimSchema = z.object({
  zone_id: z.string().uuid(),
  command: z.string().min(1).max(120),
});

export const feedbackSubmissionSchema = z.object({
  zone_id: z.string().uuid(),
  feedback_type: z.enum([
    'ACCURATE',
    'MORE_SPACES',
    'FEWER_SPACES',
    'FULL',
    'BLOCKED',
    'UNAUTHORIZED',
  ]),
  vehicle_type: vehicleTypeSchema.nullable().optional(),
  comment: z.string().max(300).nullable().optional(),
  client_fingerprint: z.string().min(3).max(120).optional().default('anon-browser'),
});

export const claimPassSchema = z.object({
  zone_id: z.string().uuid(),
  vehicle_type: vehicleTypeSchema,
  vehicle_number: z
    .string()
    .trim()
    .min(4)
    .max(20)
    .regex(/^[A-Za-z0-9\-\s]+$/, 'Invalid registration format'),
  duration_hours: z.union([z.literal(1), z.literal(2)]),
});

export const createZoneSchema = z.object({
  code: z.string().trim().min(3).max(32),
  name: z.string().trim().min(3).max(120),
  cluster_id: clusterIdSchema,
  locality: z.string().trim().min(3).max(120),
  latitude: z.number().min(20.5).max(21.8),
  longitude: z.number().min(78.5).max(79.6),
  walking_distance_m: z.number().int().min(5).max(2000),
  capacity_2w: z.number().int().min(0).max(500),
  capacity_4w: z.number().int().min(0).max(200),
  delivery_drop_bays: z.number().int().min(0).max(50).optional().default(0),
  is_p1_p2_aware: z.boolean().optional().default(false),
  is_residential_micro_host: z.boolean().optional().default(false),
  residential_start_hour: z.number().int().min(0).max(23).nullable().optional(),
  residential_end_hour: z.number().int().min(0).max(23).nullable().optional(),
  restrictions: z.array(z.string().max(240)).optional().default([]),
  operating_hours: z.string().trim().min(3).max(120).optional().default('09:00 AM – 09:00 PM (Simulated)'),
});

export const updateZoneSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  capacity_2w: z.number().int().min(0).max(500).optional(),
  capacity_4w: z.number().int().min(0).max(200).optional(),
  restrictions: z.array(z.string().max(240)).optional(),
  operating_hours: z.string().trim().min(3).max(120).optional(),
  is_p1_p2_aware: z.boolean().optional(),
  is_residential_micro_host: z.boolean().optional(),
  residential_start_hour: z.number().int().min(0).max(23).nullable().optional(),
  residential_end_hour: z.number().int().min(0).max(23).nullable().optional(),
});

export const authorizationUpdateSchema = z.object({
  authorization_status: authorizationStatusSchema,
  authorizing_authority: z.string().trim().min(3).max(140),
  reference_number: z.string().trim().max(80).nullable().optional(),
  authorization_notes: z.string().trim().min(3).max(400),
});

export const resolveConflictSchema = z.object({
  resolution: z.enum(['ACCEPT_VOLUNTEER', 'ACCEPT_SHOPKEEPER', 'MANUAL_OVERRIDE', 'DISMISS']),
  override_available_2w: z.number().int().min(0).max(500).optional(),
  override_available_4w: z.number().int().min(0).max(200).optional(),
  note: z.string().trim().min(3).max(300),
});

export const policyUpdateSchema = z.object({
  p1_p2_enabled: z.boolean().optional(),
  p1_p2_mode: z.enum(['AUTO_ODD_EVEN', 'FORCE_P1_ODD', 'FORCE_P2_EVEN', 'DISABLED']).optional(),
  p1_p2_description: z.string().trim().min(3).max(240).optional(),
  residential_start_hour: z.number().int().min(0).max(23).optional(),
  residential_end_hour: z.number().int().min(0).max(23).optional(),
});

export const qrCreateSchema = z.object({
  cluster_id: clusterIdSchema,
  zone_id: z.string().uuid().nullable().optional(),
  junction_label: z.string().trim().min(3).max(120),
});

export const profileUpdateSchema = z
  .object({
    full_name: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(24).optional().default(''),
  })
  .strict();

export const adminUserRoleSchema = z.object({
  role: z.enum(['DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN']),
  account_status: z.enum(['ACTIVE', 'SUSPENDED']),
  badge_label: z.string().trim().max(60).optional(),
});

export const adminUserAssignmentsSchema = z.object({
  zone_ids: z.array(z.string().uuid()),
});

export const resolveIncidentSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  note: z.string().trim().min(2).max(300),
});

