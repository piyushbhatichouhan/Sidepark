import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildGoogleMapsDirectionsUrl } from '@/lib/nagpur-geo';
import type {
  AnalyticsSummary,
  AuditLog,
  AuthorizationStatus,
  AvailabilityReport,
  ClusterSlug,
  DemoUserProfile,
  JunctionQRCode,
  ParkingIncident,
  ParkingPass,
  ParkingZone,
  PolicyRuleConfig,
  PublicFeedbackType,
  StewardLog,
  UserFeedback,
  VehicleType,
  ZoneWithAvailability,
} from '@/types/sidepark';
import { computeZoneSnapshot } from '../services/availability-engine';
import { StoreError } from './local-store';
import type { ClaimSlotResult, DataStore } from './store';

/**
 * Full PostgreSQL-backed DataStore using Supabase service-role client (server-only).
 * Never falls back to mock/local JSON data.
 */
export class SupabaseStore implements DataStore {
  readonly mode = 'SUPABASE_POSTGRES' as const;
  private supabase: SupabaseClient;
  private onChange?: (event: { type: string; zoneId?: string }) => void;

  constructor(
    supabaseUrl: string,
    serviceRoleKey: string,
    onChange?: (event: { type: string; zoneId?: string }) => void
  ) {
    this.onChange = onChange;
    const cleanUrl = supabaseUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    this.supabase = createClient(cleanUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private emit(type: string, zoneId?: string) {
    this.onChange?.({ type, zoneId });
  }

  private mapProfile(
    row: Record<string, unknown>,
    assignedZoneIds: string[]
  ): DemoUserProfile {
    return {
      id: String(row.id),
      name: String(row.full_name || row.email || 'User'),
      email: String(row.email || ''),
      phone: row.phone ? String(row.phone) : '',
      role: row.role as DemoUserProfile['role'],
      account_status: (row.account_status as 'ACTIVE' | 'SUSPENDED') || 'ACTIVE',
      assigned_zone_ids: assignedZoneIds,
      badge_label: String(row.badge_label || row.role || 'Driver'),
      created_at: row.created_at ? String(row.created_at) : undefined,
    };
  }

  private mapZone(row: Record<string, unknown>): ParkingZone {
    return {
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      cluster_id: row.cluster_id as ClusterSlug,
      locality: String(row.locality),
      zone_kind: (row.zone_kind as ParkingZone['zone_kind']) || 'GEOGRAPHIC_LANE',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      entry_latitude: row.entry_latitude != null ? Number(row.entry_latitude) : null,
      entry_longitude: row.entry_longitude != null ? Number(row.entry_longitude) : null,
      walking_distance_m: Number(row.walking_distance_m),
      capacity_2w: Number(row.capacity_2w),
      capacity_4w: Number(row.capacity_4w),
      total_capacity: Number(row.total_capacity ?? Number(row.capacity_2w) + Number(row.capacity_4w)),
      delivery_drop_bays: Number(row.delivery_drop_bays ?? 0),
      delivery_drop_available: Number(row.delivery_drop_available ?? 0),
      delivery_window_minutes:
        row.delivery_window_minutes != null ? Number(row.delivery_window_minutes) : null,
      is_p1_p2_aware: Boolean(row.is_p1_p2_aware),
      is_residential_micro_host: Boolean(row.is_residential_micro_host),
      residential_start_hour:
        row.residential_start_hour != null ? Number(row.residential_start_hour) : null,
      residential_end_hour:
        row.residential_end_hour != null ? Number(row.residential_end_hour) : null,
      restrictions: Array.isArray(row.restrictions) ? (row.restrictions as string[]) : [],
      operating_hours: String(row.operating_hours),
      authorization_status: row.authorization_status as AuthorizationStatus,
      is_simulated_authorization: Boolean(row.is_simulated_authorization ?? true),
      authorizing_authority: String(row.authorizing_authority || ''),
      authorization_date: row.authorization_date ? String(row.authorization_date) : null,
      reference_number: row.reference_number ? String(row.reference_number) : null,
      authorization_notes: String(row.authorization_notes || ''),
      conflict_resolved_at: row.conflict_resolved_at ? String(row.conflict_resolved_at) : null,
      last_modified_by: String(row.last_modified_by || 'system'),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  async verifyAccessToken(token: string): Promise<DemoUserProfile | null> {
    const { data, error } = await this.supabase.auth.getUser(token);
    if (error || !data.user) return null;
    return this.getProfileById(data.user.id);
  }

  async getProfiles(): Promise<DemoUserProfile[]> {
    const [{ data: profiles, error }, { data: assignments }] = await Promise.all([
      this.supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      this.supabase.from('parking_assignments').select('profile_id, zone_id, active').eq('active', true),
    ]);
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);

    const assignMap = new Map<string, string[]>();
    for (const a of assignments || []) {
      const list = assignMap.get(a.profile_id) || [];
      list.push(a.zone_id);
      assignMap.set(a.profile_id, list);
    }

    return (profiles || []).map((row) =>
      this.mapProfile(row as Record<string, unknown>, assignMap.get(row.id) || [])
    );
  }

  async getProfileByEmail(email: string): Promise<DemoUserProfile | null> {
    const { data } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('email', email.toLowerCase())
      .maybeSingle();
    if (!data) return null;
    const { data: assignments } = await this.supabase
      .from('parking_assignments')
      .select('zone_id')
      .eq('profile_id', data.id)
      .eq('active', true);
    return this.mapProfile(
      data as Record<string, unknown>,
      (assignments || []).map((a) => a.zone_id)
    );
  }

  async getProfileById(id: string): Promise<DemoUserProfile | null> {
    const { data } = await this.supabase.from('profiles').select('*').eq('id', id).maybeSingle();
    if (!data) return null;
    const { data: assignments } = await this.supabase
      .from('parking_assignments')
      .select('zone_id')
      .eq('profile_id', id)
      .eq('active', true);
    return this.mapProfile(
      data as Record<string, unknown>,
      (assignments || []).map((a) => a.zone_id)
    );
  }

  async updateOwnProfile(
    userId: string,
    patch: { full_name: string; phone?: string }
  ): Promise<DemoUserProfile> {
    const { data, error } = await this.supabase
      .from('profiles')
      .update({
        full_name: patch.full_name.trim(),
        phone: patch.phone?.trim() ?? '',
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new StoreError(400, 'PROFILE_UPDATE_FAILED', error?.message || 'Unable to update profile');
    }
    const profile = await this.getProfileById(userId);
    if (!profile) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
    return profile;
  }

  async updateUserRoleAndStatus(
    targetUserId: string,
    patch: {
      role: DemoUserProfile['role'];
      account_status: 'ACTIVE' | 'SUSPENDED';
      badge_label?: string;
    },
    actor: DemoUserProfile
  ): Promise<DemoUserProfile> {
    const { data: prev } = await this.supabase
      .from('profiles')
      .select('role')
      .eq('id', targetUserId)
      .maybeSingle();

    const { error } = await this.supabase
      .from('profiles')
      .update({
        role: patch.role,
        account_status: patch.account_status,
        badge_label: patch.badge_label || patch.role,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetUserId);

    if (error) throw new StoreError(400, 'ROLE_UPDATE_FAILED', error.message);

    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'USER_ROLE_UPDATED',
      entity_type: 'profiles',
      entity_id: targetUserId,
      details: { previous_role: prev?.role, new_role: patch.role, account_status: patch.account_status },
    });

    const updated = await this.getProfileById(targetUserId);
    if (!updated) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'User not found.');
    return updated;
  }

  async setUserAssignments(
    targetUserId: string,
    zoneIds: string[],
    actor: DemoUserProfile
  ): Promise<DemoUserProfile> {
    const target = await this.getProfileById(targetUserId);
    if (!target) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'User not found.');

    const assignRole = target.role === 'VOLUNTEER' ? 'VOLUNTEER' : 'SHOPKEEPER';

    await this.supabase.from('parking_assignments').delete().eq('profile_id', targetUserId);
    const uniqueZones = [...new Set(zoneIds)];
    if (uniqueZones.length > 0) {
      const rows = uniqueZones.map((zid) => ({
        profile_id: targetUserId,
        zone_id: zid,
        assignment_role: assignRole,
        active: true,
        assigned_by: actor.id,
      }));
      const { error } = await this.supabase.from('parking_assignments').insert(rows);
      if (error) throw new StoreError(400, 'ASSIGNMENT_FAILED', error.message);
    }

    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'USER_ASSIGNMENTS_UPDATED',
      entity_type: 'parking_assignments',
      entity_id: targetUserId,
      details: { zone_ids: uniqueZones },
    });

    const updated = await this.getProfileById(targetUserId);
    return updated!;
  }

  private async recomputeAndPersistSnapshot(zone: ParkingZone): Promise<ZoneWithAvailability> {
    const now = new Date();
    const [{ data: repRows }, { data: fbRows }, { data: passRows }, policy] = await Promise.all([
      this.supabase
        .from('availability_reports')
        .select('*')
        .eq('zone_id', zone.id)
        .order('created_at', { ascending: false })
        .limit(40),
      this.supabase
        .from('user_feedback')
        .select('*')
        .eq('zone_id', zone.id)
        .order('created_at', { ascending: false })
        .limit(20),
      this.supabase
        .from('parking_passes')
        .select('*')
        .eq('zone_id', zone.id)
        .eq('status', 'ACTIVE'),
      this.getPolicyRule(),
    ]);

    const snapshot = computeZoneSnapshot(
      zone,
      (repRows || []) as AvailabilityReport[],
      (fbRows || []) as UserFeedback[],
      (passRows || []) as ParkingPass[],
      policy,
      now
    );

    await this.supabase.from('availability_snapshots').upsert({
      zone_id: zone.id,
      estimated_available_2w: snapshot.estimated_available_2w,
      estimated_available_4w: snapshot.estimated_available_4w,
      claimable_2w: snapshot.claimable_2w,
      claimable_4w: snapshot.claimable_4w,
      active_passes_2w: snapshot.active_passes_2w,
      active_passes_4w: snapshot.active_passes_4w,
      availability_state: snapshot.availability_state,
      freshness_category: snapshot.freshness_category,
      confidence_score: snapshot.confidence_score,
      confidence_label: snapshot.confidence_label,
      conflict_flag: snapshot.conflict_flag,
      conflict_summary: snapshot.conflict_summary,
      obstruction_reported: snapshot.obstruction_reported,
      obstruction_note: snapshot.obstruction_note,
      last_verified_at: snapshot.last_verified_at,
      source_breakdown: snapshot.source_breakdown,
      updated_at: snapshot.updated_at,
    });

    return {
      ...zone,
      snapshot,
      google_maps_url: buildGoogleMapsDirectionsUrl(zone.latitude, zone.longitude),
    };
  }

  async listZones(opts?: {
    includeBaseline?: boolean;
    onlyApproved?: boolean;
  }): Promise<ZoneWithAvailability[]> {
    await this.cleanupExpiredPasses();
    const includeBaseline = opts?.includeBaseline ?? true;
    const onlyApproved = opts?.onlyApproved ?? false;

    let query = this.supabase.from('parking_zones').select('*').order('code', { ascending: true });
    if (!includeBaseline) query = query.eq('zone_kind', 'GEOGRAPHIC_LANE');
    if (onlyApproved) query = query.eq('authorization_status', 'APPROVED');

    const [{ data: zRows, error }, { data: rRows }, { data: fRows }, { data: pRows }, policy] =
      await Promise.all([
        query,
        this.supabase.from('availability_reports').select('*').order('created_at', { ascending: false }).limit(200),
        this.supabase.from('user_feedback').select('*').order('created_at', { ascending: false }).limit(100),
        this.supabase.from('parking_passes').select('*').eq('status', 'ACTIVE'),
        this.getPolicyRule(),
      ]);

    if (error) throw new StoreError(500, 'DB_ERROR', error.message);

    const now = new Date();
    const reports = (rRows || []) as AvailabilityReport[];
    const feedbacks = (fRows || []) as UserFeedback[];
    const passes = (pRows || []) as ParkingPass[];

    return (zRows || []).map((row) => {
      const zone = this.mapZone(row as Record<string, unknown>);
      const snapshot = computeZoneSnapshot(zone, reports, feedbacks, passes, policy, now);
      return {
        ...zone,
        snapshot,
        google_maps_url: buildGoogleMapsDirectionsUrl(zone.latitude, zone.longitude),
      };
    });
  }

  async getZone(zoneId: string): Promise<ZoneWithAvailability | null> {
    await this.cleanupExpiredPasses();
    const { data, error } = await this.supabase
      .from('parking_zones')
      .select('*')
      .eq('id', zoneId)
      .maybeSingle();
    if (error || !data) return null;
    const zone = this.mapZone(data as Record<string, unknown>);
    return this.recomputeAndPersistSnapshot(zone);
  }

  async createZone(
    input: Omit<
      ParkingZone,
      | 'id'
      | 'total_capacity'
      | 'delivery_drop_available'
      | 'authorization_status'
      | 'is_simulated_authorization'
      | 'authorizing_authority'
      | 'authorization_date'
      | 'reference_number'
      | 'authorization_notes'
      | 'last_modified_by'
      | 'created_at'
      | 'updated_at'
      | 'zone_kind'
    >,
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability> {
    const { data, error } = await this.supabase
      .from('parking_zones')
      .insert({
        code: input.code,
        name: input.name,
        cluster_id: input.cluster_id,
        locality: input.locality,
        zone_kind: 'GEOGRAPHIC_LANE',
        latitude: input.latitude,
        longitude: input.longitude,
        walking_distance_m: input.walking_distance_m,
        capacity_2w: input.capacity_2w,
        capacity_4w: input.capacity_4w,
        delivery_drop_bays: input.delivery_drop_bays,
        delivery_drop_available: input.delivery_drop_bays,
        delivery_window_minutes: input.delivery_window_minutes,
        is_p1_p2_aware: input.is_p1_p2_aware,
        is_residential_micro_host: input.is_residential_micro_host,
        residential_start_hour: input.residential_start_hour,
        residential_end_hour: input.residential_end_hour,
        restrictions: input.restrictions,
        operating_hours: input.operating_hours,
        authorization_status: 'PENDING',
        is_simulated_authorization: true,
        authorizing_authority: 'Pending Admin Review',
        authorization_notes: 'Added via NMC Command Center — pending legal authorization review.',
        last_modified_by: actor.name,
      })
      .select('*')
      .single();

    if (error || !data) throw new StoreError(400, 'CREATE_ZONE_FAILED', error?.message || 'Error');
    const zone = this.mapZone(data as Record<string, unknown>);
    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'ZONE_CREATED',
      entity_type: 'parking_zones',
      entity_id: zone.id,
      details: { code: zone.code, name: zone.name },
    });
    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('ZONE_UPDATED', zone.id);
    return enriched;
  }

  async updateZone(
    zoneId: string,
    patch: Partial<ParkingZone>,
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability> {
    const { data, error } = await this.supabase
      .from('parking_zones')
      .update({
        ...patch,
        last_modified_by: actor.name,
        updated_at: new Date().toISOString(),
      })
      .eq('id', zoneId)
      .select('*')
      .single();

    if (error || !data) throw new StoreError(404, 'ZONE_NOT_FOUND', error?.message || 'Lane not found.');
    const zone = this.mapZone(data as Record<string, unknown>);
    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'ZONE_EDITED',
      entity_type: 'parking_zones',
      entity_id: zoneId,
      details: patch as Record<string, unknown>,
    });
    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('ZONE_UPDATED', zoneId);
    return enriched;
  }

  async updateAuthorization(
    zoneId: string,
    input: {
      authorization_status: AuthorizationStatus;
      authorizing_authority: string;
      reference_number: string | null;
      authorization_notes: string;
    },
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.supabase
      .from('parking_zones')
      .update({
        authorization_status: input.authorization_status,
        authorizing_authority: input.authorizing_authority,
        reference_number: input.reference_number,
        authorization_notes: input.authorization_notes,
        authorization_date: input.authorization_status === 'APPROVED' ? nowIso : null,
        last_modified_by: actor.name,
        updated_at: nowIso,
      })
      .eq('id', zoneId)
      .select('*')
      .single();

    if (error || !data) throw new StoreError(404, 'ZONE_NOT_FOUND', error?.message || 'Lane not found.');
    const zone = this.mapZone(data as Record<string, unknown>);
    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'AUTHORIZATION_CHANGED',
      entity_type: 'parking_zones',
      entity_id: zoneId,
      details: { next: input.authorization_status, reference_number: input.reference_number },
    });
    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('AUTHORIZATION_UPDATED', zoneId);
    return enriched;
  }

  async submitReport(input: {
    zone_id: string;
    actor: DemoUserProfile;
    reported_available_2w: number;
    reported_available_4w: number;
    delivery_drop_available?: number | null;
    is_obstruction?: boolean;
    is_unauthorized_parking?: boolean;
    note?: string | null;
    channel: 'WEB' | 'WHATSAPP_SIM' | 'MISSED_CALL_SIM';
  }): Promise<{ report: AvailabilityReport; zone: ZoneWithAvailability }> {
    const { data: zRow } = await this.supabase
      .from('parking_zones')
      .select('*')
      .eq('id', input.zone_id)
      .maybeSingle();
    if (!zRow) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
    const zone = this.mapZone(zRow as Record<string, unknown>);

    if (input.actor.role !== 'ADMIN' && !input.actor.assigned_zone_ids.includes(zone.id)) {
      throw new StoreError(
        403,
        'UNASSIGNED_LANE',
        'You are only permitted to submit availability reports for your assigned lanes.'
      );
    }
    if (input.reported_available_2w > zone.capacity_2w) {
      throw new StoreError(400, 'EXCEEDS_2W_CAPACITY', 'Reported 2W exceeds capacity.');
    }
    if (input.reported_available_4w > zone.capacity_4w) {
      throw new StoreError(400, 'EXCEEDS_4W_CAPACITY', 'Reported 4W exceeds capacity.');
    }

    const sourceType =
      input.actor.role === 'VOLUNTEER' || input.actor.role === 'ADMIN'
        ? 'VOLUNTEER'
        : 'SHOPKEEPER';

    const { data: rep, error } = await this.supabase
      .from('availability_reports')
      .insert({
        zone_id: zone.id,
        reporter_id: input.actor.id,
        reporter_name: input.actor.name,
        source_type: sourceType,
        reported_available_2w: input.reported_available_2w,
        reported_available_4w: input.reported_available_4w,
        delivery_drop_available: input.delivery_drop_available ?? null,
        is_obstruction: Boolean(input.is_obstruction),
        is_unauthorized_parking: Boolean(input.is_unauthorized_parking),
        note: input.note ?? null,
        channel: input.channel,
      })
      .select('*')
      .single();

    if (error || !rep) throw new StoreError(400, 'REPORT_FAILED', error?.message || 'Error');

    if (typeof input.delivery_drop_available === 'number' && zone.delivery_drop_bays > 0) {
      await this.supabase
        .from('parking_zones')
        .update({
          delivery_drop_available: Math.min(zone.delivery_drop_bays, Math.max(0, input.delivery_drop_available)),
        })
        .eq('id', zone.id);
    }

    if (input.is_obstruction || input.is_unauthorized_parking) {
      await this.supabase.from('parking_incidents').insert({
        zone_id: zone.id,
        reporter_id: input.actor.id,
        reporter_name: input.actor.name,
        incident_type: input.is_unauthorized_parking ? 'UNAUTHORIZED_PARKING' : 'OBSTRUCTION',
        severity: 'MEDIUM',
        description: input.note || 'Reported via steward/volunteer console.',
        status: 'OPEN',
      });
    }

    await this.supabase.from('steward_logs').insert({
      zone_id: zone.id,
      actor_id: input.actor.id,
      actor_name: input.actor.name,
      action: input.is_obstruction ? 'OBSTRUCTION_REPORTED' : 'AVAILABILITY_REPORTED',
      detail: `2W: ${input.reported_available_2w}/${zone.capacity_2w}, 4W: ${input.reported_available_4w}/${zone.capacity_4w}`,
      channel: input.channel,
    });

    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('AVAILABILITY_UPDATED', zone.id);
    return { report: rep as AvailabilityReport, zone: enriched };
  }

  async submitPublicFeedback(input: {
    zone_id: string;
    feedback_type: PublicFeedbackType;
    vehicle_type?: VehicleType | null;
    comment?: string | null;
    client_fingerprint: string;
  }): Promise<{ feedback: UserFeedback; zone: ZoneWithAvailability }> {
    const { data: zRow } = await this.supabase
      .from('parking_zones')
      .select('*')
      .eq('id', input.zone_id)
      .maybeSingle();
    if (!zRow) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
    const zone = this.mapZone(zRow as Record<string, unknown>);

    const cutoffIso = new Date(Date.now() - 60000).toISOString();
    const { data: dup } = await this.supabase
      .from('user_feedback')
      .select('id')
      .eq('zone_id', input.zone_id)
      .eq('client_fingerprint', input.client_fingerprint)
      .gte('created_at', cutoffIso)
      .limit(1);

    if (dup && dup.length > 0) {
      throw new StoreError(429, 'FEEDBACK_RATE_LIMIT', 'Please wait 1 minute before submitting again.');
    }

    const { data: fb, error } = await this.supabase
      .from('user_feedback')
      .insert({
        zone_id: input.zone_id,
        feedback_type: input.feedback_type,
        vehicle_type: input.vehicle_type ?? null,
        comment: input.comment ?? null,
        client_fingerprint: input.client_fingerprint,
      })
      .select('*')
      .single();

    if (error || !fb) throw new StoreError(400, 'FEEDBACK_FAILED', error?.message || 'Error');
    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('FEEDBACK_SUBMITTED', zone.id);
    return { feedback: fb as UserFeedback, zone: enriched };
  }

  async claimParkingSlot(input: {
    zone_id: string;
    vehicle_type: VehicleType;
    vehicle_number: string;
    duration_hours: 1 | 2;
    user_id?: string | null;
  }): Promise<ClaimSlotResult> {
    await this.cleanupExpiredPasses();
    const zone = await this.getZone(input.zone_id);
    if (!zone) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');

    const prefix =
      zone.cluster_id === 'sitabuldi' ? 'STB' : zone.cluster_id === 'dharampeth' ? 'DHP' : 'SDR';
    const passCode = `SP-${prefix}-${crypto.randomInt(1000, 9999)}`;

    const { data, error } = await this.supabase.rpc('claim_parking_slot', {
      p_zone_id: input.zone_id,
      p_vehicle_type: input.vehicle_type,
      p_vehicle_number: input.vehicle_number.trim().toUpperCase(),
      p_duration_hours: input.duration_hours,
      p_pass_code: passCode,
      p_user_id: input.user_id ?? null,
    });

    if (error) {
      throw new StoreError(409, 'CLAIM_FAILED', error.message);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const pass: ParkingPass = {
      id: row.pass_id,
      pass_code: row.pass_code,
      zone_id: input.zone_id,
      zone_name: zone.name,
      cluster_id: zone.cluster_id,
      user_id: input.user_id ?? null,
      vehicle_type: input.vehicle_type,
      vehicle_number: input.vehicle_number.trim().toUpperCase(),
      duration_hours: input.duration_hours,
      status: 'ACTIVE',
      issued_at: row.issued_at,
      expires_at: row.expires_at,
      is_demonstration: true,
      legal_notice:
        'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.',
    };

    this.emit('PASS_CLAIMED', input.zone_id);
    return {
      pass,
      remaining_2w: Number(row.remaining_2w ?? 0),
      remaining_4w: Number(row.remaining_4w ?? 0),
    };
  }

  async cleanupExpiredPasses(): Promise<{ released_count: number }> {
    const { data, error } = await this.supabase.rpc('cleanup_expired_passes');
    if (error) return { released_count: 0 };
    const released_count = Number(data ?? 0);
    if (released_count > 0) this.emit('PASSES_EXPIRED');
    return { released_count };
  }

  async listPasses(vehicleQuery?: string): Promise<ParkingPass[]> {
    await this.cleanupExpiredPasses();
    const { data: passes, error } = await this.supabase
      .from('parking_passes')
      .select('*, parking_zones(name, cluster_id)')
      .order('issued_at', { ascending: false })
      .limit(100);
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);

    const q = vehicleQuery?.trim().toUpperCase();
    return (passes || [])
      .map((p: Record<string, unknown>) => {
        const pz = p.parking_zones as { name?: string; cluster_id?: ClusterSlug } | null;
        return {
          id: String(p.id),
          pass_code: String(p.pass_code),
          zone_id: String(p.zone_id),
          zone_name: pz?.name || 'Nagpur Lane',
          cluster_id: pz?.cluster_id || 'sitabuldi',
          user_id: p.user_id ? String(p.user_id) : null,
          vehicle_type: p.vehicle_type as VehicleType,
          vehicle_number: String(p.vehicle_number),
          duration_hours: Number(p.duration_hours) as 1 | 2,
          status: p.status as ParkingPass['status'],
          issued_at: String(p.issued_at),
          expires_at: String(p.expires_at),
          is_demonstration: true as const,
          legal_notice: String(p.legal_notice),
        };
      })
      .filter((p) =>
        q ? p.vehicle_number.includes(q) || p.pass_code.toUpperCase().includes(q) : true
      );
  }

  async listUserPasses(userId: string): Promise<ParkingPass[]> {
    await this.cleanupExpiredPasses();
    const all = await this.listPasses();
    return all.filter((p) => p.user_id === userId);
  }

  async getPassByCode(code: string): Promise<ParkingPass | null> {
    const all = await this.listPasses(code);
    return all.find((p) => p.pass_code.toUpperCase() === code.trim().toUpperCase()) ?? null;
  }

  async listReports(zoneId?: string, limit = 50): Promise<AvailabilityReport[]> {
    let q = this.supabase
      .from('availability_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (zoneId) q = q.eq('zone_id', zoneId);
    const { data, error } = await q;
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as AvailabilityReport[];
  }

  async listFeedbacks(zoneId?: string, limit = 50): Promise<UserFeedback[]> {
    let q = this.supabase
      .from('user_feedback')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (zoneId) q = q.eq('zone_id', zoneId);
    const { data, error } = await q;
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as UserFeedback[];
  }

  async listIncidents(status?: 'OPEN' | 'RESOLVED' | 'DISMISSED'): Promise<ParkingIncident[]> {
    let q = this.supabase.from('parking_incidents').select('*').order('created_at', { ascending: false });
    if (status) q = q.eq('status', status);
    const { data, error } = await q;
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as ParkingIncident[];
  }

  async resolveIncident(
    incidentId: string,
    input: { status: 'RESOLVED' | 'DISMISSED'; note: string },
    actor: DemoUserProfile
  ): Promise<ParkingIncident> {
    const { data: incRow, error: fetchErr } = await this.supabase
      .from('parking_incidents')
      .select('*')
      .eq('id', incidentId)
      .maybeSingle();
    if (fetchErr || !incRow) throw new StoreError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');

    if (actor.role !== 'ADMIN' && !actor.assigned_zone_ids.includes(String(incRow.zone_id))) {
      throw new StoreError(
        403,
        'UNASSIGNED_LANE',
        'You can only resolve incidents on your assigned lanes.'
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await this.supabase
      .from('parking_incidents')
      .update({
        status: input.status,
        resolved_by: actor.id,
        resolved_at: nowIso,
      })
      .eq('id', incidentId)
      .select('*')
      .single();
    if (updErr || !updated) throw new StoreError(400, 'INCIDENT_UPDATE_FAILED', updErr?.message || 'Error');

    if (incRow.incident_type === 'OBSTRUCTION' && input.status === 'RESOLVED') {
      const zone = await this.getZone(String(incRow.zone_id));
      if (zone) {
        await this.supabase.from('availability_reports').insert({
          zone_id: zone.id,
          reporter_id: actor.id,
          reporter_name: actor.name,
          source_type: actor.role === 'SHOPKEEPER' ? 'SHOPKEEPER' : 'VOLUNTEER',
          reported_available_2w: zone.snapshot.estimated_available_2w,
          reported_available_4w: zone.snapshot.estimated_available_4w,
          is_obstruction: false,
          is_unauthorized_parking: false,
          note: `Obstruction cleared: ${input.note}`,
          channel: 'WEB',
        });
        await this.recomputeAndPersistSnapshot(zone);
      }
    }

    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: `INCIDENT_${input.status}`,
      entity_type: 'parking_incidents',
      entity_id: incidentId,
      details: { zone_id: incRow.zone_id, note: input.note },
    });

    this.emit('INCIDENT_UPDATED', String(incRow.zone_id));
    return updated as ParkingIncident;
  }

  async listStewardLogs(zoneId?: string, limit = 40): Promise<StewardLog[]> {
    let q = this.supabase
      .from('steward_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (zoneId) q = q.eq('zone_id', zoneId);
    const { data, error } = await q;
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as StewardLog[];
  }

  async listAuditLogs(limit = 60): Promise<AuditLog[]> {
    const { data, error } = await this.supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as AuditLog[];
  }

  async resolveConflict(
    zoneId: string,
    input: {
      resolution: 'ACCEPT_VOLUNTEER' | 'ACCEPT_SHOPKEEPER' | 'MANUAL_OVERRIDE' | 'DISMISS';
      override_available_2w?: number;
      override_available_4w?: number;
      note: string;
    },
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability> {
    const nowIso = new Date().toISOString();
    const { data: zRow } = await this.supabase
      .from('parking_zones')
      .update({ conflict_resolved_at: nowIso, updated_at: nowIso })
      .eq('id', zoneId)
      .select('*')
      .single();
    if (!zRow) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Lane not found.');
    const zone = this.mapZone(zRow as Record<string, unknown>);

    if (input.resolution !== 'DISMISS') {
      const reports = await this.listReports(zoneId, 20);
      let t2 = input.override_available_2w ?? 0;
      let t4 = input.override_available_4w ?? 0;
      if (input.resolution === 'ACCEPT_VOLUNTEER') {
        const v = reports.find((r) => r.source_type === 'VOLUNTEER');
        t2 = v?.reported_available_2w ?? 0;
        t4 = v?.reported_available_4w ?? 0;
      } else if (input.resolution === 'ACCEPT_SHOPKEEPER') {
        const s = reports.find((r) => r.source_type === 'SHOPKEEPER');
        t2 = s?.reported_available_2w ?? 0;
        t4 = s?.reported_available_4w ?? 0;
      }
      await this.supabase.from('availability_reports').insert({
        zone_id: zoneId,
        reporter_id: actor.id,
        reporter_name: `${actor.name} (Conflict Resolution)`,
        source_type: 'VOLUNTEER',
        reported_available_2w: Math.min(zone.capacity_2w, Math.max(0, t2)),
        reported_available_4w: Math.min(zone.capacity_4w, Math.max(0, t4)),
        note: `Admin resolved conflict (${input.resolution}): ${input.note}`,
        channel: 'WEB',
      });
    }

    await this.supabase
      .from('parking_incidents')
      .update({
        status: input.resolution === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        resolved_by: actor.id,
        resolved_at: nowIso,
      })
      .eq('zone_id', zoneId)
      .eq('status', 'OPEN');

    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'CONFLICT_RESOLVED',
      entity_type: 'parking_zones',
      entity_id: zoneId,
      details: { resolution: input.resolution, note: input.note },
    });

    const enriched = await this.recomputeAndPersistSnapshot(zone);
    this.emit('CONFLICT_RESOLVED', zoneId);
    return enriched;
  }

  async getPolicyRule(): Promise<PolicyRuleConfig> {
    const { data } = await this.supabase
      .from('policy_rules')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (!data) {
      return {
        id: 'default',
        timezone: 'Asia/Kolkata',
        p1_p2_enabled: true,
        p1_p2_mode: 'AUTO_ODD_EVEN',
        p1_p2_description: 'Simulated P1/P2 policy in Asia/Kolkata.',
        residential_zone_id: '11111111-1111-4111-8111-111111111106',
        residential_start_hour: 11,
        residential_end_hour: 18,
        residential_outside_status: 'RESIDENTS_ONLY',
        is_simulated_default: true,
        updated_by: 'system',
        updated_at: new Date().toISOString(),
      };
    }
    return data as PolicyRuleConfig;
  }

  async updatePolicyRule(
    patch: Partial<PolicyRuleConfig>,
    actor: DemoUserProfile
  ): Promise<PolicyRuleConfig> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.supabase
      .from('policy_rules')
      .update({ ...patch, updated_by: actor.name, updated_at: nowIso })
      .eq('id', 'default')
      .select('*')
      .single();
    if (error || !data) throw new StoreError(400, 'POLICY_UPDATE_FAILED', error?.message || 'Error');

    if (patch.residential_start_hour !== undefined || patch.residential_end_hour !== undefined) {
      await this.supabase
        .from('parking_zones')
        .update({
          residential_start_hour: data.residential_start_hour,
          residential_end_hour: data.residential_end_hour,
          updated_at: nowIso,
        })
        .eq('id', data.residential_zone_id);
    }

    await this.supabase.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action: 'POLICY_UPDATED',
      entity_type: 'policy_rules',
      entity_id: 'default',
      details: patch as Record<string, unknown>,
    });

    this.emit('POLICY_UPDATED');
    return data as PolicyRuleConfig;
  }

  async listQRCodes(): Promise<JunctionQRCode[]> {
    const { data, error } = await this.supabase
      .from('junction_qr_codes')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new StoreError(500, 'DB_ERROR', error.message);
    return (data || []) as JunctionQRCode[];
  }

  async createQRCode(
    input: { cluster_id: ClusterSlug; zone_id: string | null; junction_label: string },
    actor: DemoUserProfile
  ): Promise<JunctionQRCode> {
    const zoneName =
      input.cluster_id === 'sitabuldi'
        ? 'Sitabuldi'
        : input.cluster_id === 'dharampeth'
          ? 'Dharampeth'
          : 'Sadar';
    const deepLink = input.zone_id
      ? `/find?junction=${input.zone_id}&zone=${zoneName}`
      : `/find?zone=${zoneName}`;

    const { data, error } = await this.supabase
      .from('junction_qr_codes')
      .insert({
        cluster_id: input.cluster_id,
        zone_id: input.zone_id,
        junction_label: input.junction_label,
        deep_link_path: deepLink,
        created_by: actor.name,
      })
      .select('*')
      .single();

    if (error || !data) throw new StoreError(400, 'QR_CREATE_FAILED', error?.message || 'Error');
    return data as JunctionQRCode;
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const [zones, passes, reports, openIncidents, feedbacks] = await Promise.all([
      this.listZones({ includeBaseline: false }),
      this.listPasses(),
      this.listReports(undefined, 200),
      this.listIncidents('OPEN'),
      this.listFeedbacks(undefined, 100),
    ]);

    const cap2w = zones.reduce((a, z) => a + z.capacity_2w, 0);
    const cap4w = zones.reduce((a, z) => a + z.capacity_4w, 0);
    const totalCap = cap2w + cap4w;
    const avail2w = zones.reduce((a, z) => a + z.snapshot.claimable_2w, 0);
    const avail4w = zones.reduce((a, z) => a + z.snapshot.claimable_4w, 0);
    const availTotal = avail2w + avail4w;
    const occupiedTotal = Math.max(0, totalCap - availTotal);
    const occupancyPct = totalCap > 0 ? Math.round((occupiedTotal / totalCap) * 100) : 0;

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const reportsToday = reports.filter((r) => r.created_at.startsWith(todayStr)).length;
    const activePasses = passes.filter((p) => p.status === 'ACTIVE').length;
    const staleCount = zones.filter((z) => z.snapshot.freshness_category === 'STALE').length;
    const conflictCount = zones.filter((z) => z.snapshot.conflict_flag).length;
    const activeContributors = new Set(reports.filter((r) => r.reporter_id).map((r) => r.reporter_id)).size;

    const clusters: Array<{ id: ClusterSlug; name: string }> = [
      { id: 'sitabuldi', name: 'Sitabuldi' },
      { id: 'dharampeth', name: 'Dharampeth' },
      { id: 'sadar', name: 'Sadar' },
    ];

    const clusterBreakdown = clusters.map((c) => {
      const items = zones.filter((z) => z.cluster_id === c.id);
      const c2 = items.reduce((a, z) => a + z.capacity_2w, 0);
      const c4 = items.reduce((a, z) => a + z.capacity_4w, 0);
      const a2 = items.reduce((a, z) => a + z.snapshot.claimable_2w, 0);
      const a4 = items.reduce((a, z) => a + z.snapshot.claimable_4w, 0);
      const cTot = c2 + c4;
      return {
        cluster_id: c.id,
        cluster_name: c.name,
        lanes: items.length,
        approved: items.filter((z) => z.authorization_status === 'APPROVED').length,
        capacity_2w: c2,
        capacity_4w: c4,
        available_2w: a2,
        available_4w: a4,
        occupancy_pct: cTot > 0 ? Math.round(((cTot - (a2 + a4)) / cTot) * 100) : 0,
      };
    });

    const hourlyBuckets = new Map<string, { reports: number; passes: number }>();
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 3600000);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      hourlyBuckets.set(label, { reports: 0, passes: 0 });
    }
    for (const r of reports) {
      const d = new Date(r.created_at);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const b = hourlyBuckets.get(label);
      if (b) b.reports += 1;
    }
    for (const p of passes) {
      const d = new Date(p.issued_at);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const b = hourlyBuckets.get(label);
      if (b) b.passes += 1;
    }

    const hourlyActivity = Array.from(hourlyBuckets.entries()).map(([hour, counts]) => ({
      hour,
      reports: counts.reports,
      passes_issued: counts.passes,
      avg_available_pct: totalCap > 0 ? Math.round((availTotal / totalCap) * 100) : 0,
    }));

    const divertedCount = Math.max(occupiedTotal, activePasses + Math.round(occupiedTotal * 0.65));
    return {
      storage_mode: this.mode,
      executive: {
        total_mapped_lanes: zones.length,
        approved_lanes: zones.filter((z) => z.authorization_status === 'APPROVED').length,
        pending_lanes: zones.filter((z) => z.authorization_status === 'PENDING').length,
        rejected_lanes: zones.filter((z) => z.authorization_status === 'REJECTED').length,
        temporarily_closed_lanes: zones.filter((z) => z.authorization_status === 'TEMPORARILY_CLOSED').length,
        total_2w_capacity: cap2w,
        total_4w_capacity: cap4w,
        total_capacity: totalCap,
        estimated_available_2w: avail2w,
        estimated_available_4w: avail4w,
        estimated_available_total: availTotal,
        occupancy_percentage: occupancyPct,
        active_passes: activePasses,
        active_contributors: activeContributors,
        reports_today: reportsToday,
        stale_reports_count: staleCount,
        conflict_count: conflictCount,
        open_incidents_count: openIncidents.length,
        driver_accuracy_pct:
          feedbacks.length > 0
            ? Math.round(
                (feedbacks.filter((f) => f.feedback_type === 'ACCURATE').length / feedbacks.length) *
                  100
              )
            : null,
      },
      simulated_impact: {
        label: 'DEMONSTRATION / SIMULATED',
        kerbside_vehicles_cleared: divertedCount,
        carriageway_metres_freed: Math.round(divertedCount * 2.4),
        search_time_reduction_min: Number((3.4 + activePasses * 0.35).toFixed(1)),
        side_lane_utilization_pct: occupancyPct,
        driver_diversion_count: divertedCount,
        methodology_note:
          'Illustrative projection computed from stored PostgreSQL side-lane occupancy (2.4m weighted 2W/4W kerb footprint per diverted vehicle).',
      },
      cluster_breakdown: clusterBreakdown,
      hourly_activity: hourlyActivity,
    };
  }

  async resetDemoState(): Promise<void> {
    throw new StoreError(
      403,
      'NOT_ALLOWED_IN_POSTGRES',
      'Resetting live PostgreSQL state via API is disabled; use Supabase migrations/seeds.'
    );
  }
}
