import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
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
import { evaluateZonePolicy } from '../services/policy-engine';
import { createDeterministicSeedState, type DemoDatabaseState } from './seed-data';
import type { ClaimSlotResult, DataStore } from './store';

export class StoreError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class LocalDemoStore implements DataStore {
  readonly mode: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES' = 'LOCAL_DEMO_STORE';
  private filePath: string;
  private state: DemoDatabaseState;
  private mutexQueue: Promise<unknown> = Promise.resolve();
  private onChange?: (event: { type: string; zoneId?: string }) => void;

  constructor(
    filePath: string = (process.env.NETLIFY || process.env.VERCEL)
      ? path.join(os.tmpdir(), 'sidepark-local-demo-db.json')
      : path.join(process.cwd(), 'data', 'local-demo-db.json'),
    onChange?: (event: { type: string; zoneId?: string }) => void
  ) {
    this.filePath = filePath;
    this.onChange = onChange;
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DemoDatabaseState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as DemoDatabaseState;
        if (Array.isArray(parsed.zones) && parsed.zones.length >= 8 && parsed.policyRule) {
          return parsed;
        }
      }
    } catch {
      // fall through to fresh seed
    }
    const seeded = createDeterministicSeedState();
    this.persistSync(seeded);
    return seeded;
  }

  private persistSync(state: DemoDatabaseState) {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  /**
   * Serializes read-modify-write critical sections to preserve strict atomicity
   * matching PostgreSQL SELECT ... FOR UPDATE behavior.
   */
  private async withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.mutexQueue.then(() => fn());
    this.mutexQueue = run.catch(() => undefined);
    return run;
  }

  private refreshSnapshot(zoneId: string, now: Date = new Date()) {
    const zone = this.state.zones.find((z) => z.id === zoneId);
    if (!zone) return;
    this.state.snapshots[zoneId] = computeZoneSnapshot(
      zone,
      this.state.reports,
      this.state.feedbacks,
      this.state.passes,
      this.state.policyRule,
      now
    );
  }

  private toZoneWithAvailability(zone: ParkingZone, now: Date = new Date()): ZoneWithAvailability {
    const snapshot = computeZoneSnapshot(
      zone,
      this.state.reports,
      this.state.feedbacks,
      this.state.passes,
      this.state.policyRule,
      now
    );
    this.state.snapshots[zone.id] = snapshot;
    return {
      ...zone,
      snapshot,
      google_maps_url: buildGoogleMapsDirectionsUrl(zone.latitude, zone.longitude),
    };
  }

  private emit(type: string, zoneId?: string) {
    this.onChange?.({ type, zoneId });
  }

  async getProfiles(): Promise<DemoUserProfile[]> {
    return this.state.profiles;
  }

  async getProfileByEmail(email: string): Promise<DemoUserProfile | null> {
    return (
      this.state.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) ?? null
    );
  }

  async getProfileById(id: string): Promise<DemoUserProfile | null> {
    return this.state.profiles.find((p) => p.id === id) ?? null;
  }

  async updateOwnProfile(
    userId: string,
    patch: { full_name: string; phone?: string }
  ): Promise<DemoUserProfile> {
    return this.withLock(() => {
      const p = this.state.profiles.find((x) => x.id === userId);
      if (!p) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'User profile not found.');
      p.name = patch.full_name.trim();
      if (patch.phone !== undefined) p.phone = patch.phone.trim();
      this.persistSync(this.state);
      return p;
    });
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
    return this.withLock(() => {
      const p = this.state.profiles.find((x) => x.id === targetUserId);
      if (!p) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'Target user not found.');
      const prevRole = p.role;
      p.role = patch.role;
      p.account_status = patch.account_status;
      if (patch.badge_label) p.badge_label = patch.badge_label;
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'USER_ROLE_UPDATED',
        entity_type: 'profiles',
        entity_id: targetUserId,
        details: { previous_role: prevRole, new_role: patch.role, account_status: patch.account_status },
        created_at: new Date().toISOString(),
      });
      this.persistSync(this.state);
      return p;
    });
  }

  async setUserAssignments(
    targetUserId: string,
    zoneIds: string[],
    actor: DemoUserProfile
  ): Promise<DemoUserProfile> {
    return this.withLock(() => {
      const p = this.state.profiles.find((x) => x.id === targetUserId);
      if (!p) throw new StoreError(404, 'PROFILE_NOT_FOUND', 'Target user not found.');
      p.assigned_zone_ids = [...new Set(zoneIds)];
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'USER_ASSIGNMENTS_UPDATED',
        entity_type: 'parking_assignments',
        entity_id: targetUserId,
        details: { zone_ids: p.assigned_zone_ids },
        created_at: new Date().toISOString(),
      });
      this.persistSync(this.state);
      return p;
    });
  }

  async listZones(opts?: {
    includeBaseline?: boolean;
    onlyApproved?: boolean;
  }): Promise<ZoneWithAvailability[]> {
    await this.cleanupExpiredPasses();
    const now = new Date();
    const includeBaseline = opts?.includeBaseline ?? true;
    const onlyApproved = opts?.onlyApproved ?? false;

    return this.state.zones
      .filter((z) => (includeBaseline ? true : z.zone_kind === 'GEOGRAPHIC_LANE'))
      .filter((z) => (onlyApproved ? z.authorization_status === 'APPROVED' : true))
      .map((z) => this.toZoneWithAvailability(z, now));
  }

  async getZone(zoneId: string): Promise<ZoneWithAvailability | null> {
    await this.cleanupExpiredPasses();
    const zone = this.state.zones.find((z) => z.id === zoneId);
    if (!zone) return null;
    return this.toZoneWithAvailability(zone, new Date());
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
    return this.withLock(() => {
      if (this.state.zones.some((z) => z.code.toLowerCase() === input.code.toLowerCase())) {
        throw new StoreError(409, 'DUPLICATE_CODE', `Lane code ${input.code} already exists.`);
      }
      const nowIso = new Date().toISOString();
      const newZone: ParkingZone = {
        ...input,
        id: crypto.randomUUID(),
        zone_kind: 'GEOGRAPHIC_LANE',
        total_capacity: input.capacity_2w + input.capacity_4w,
        delivery_drop_available: input.delivery_drop_bays,
        authorization_status: 'PENDING',
        is_simulated_authorization: true,
        authorizing_authority: 'Pending Admin Review',
        authorization_date: null,
        reference_number: null,
        authorization_notes: 'Added via NMC Command Center — pending legal authorization review.',
        last_modified_by: actor.name,
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.state.zones.push(newZone);
      this.refreshSnapshot(newZone.id);
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'ZONE_CREATED',
        entity_type: 'parking_zones',
        entity_id: newZone.id,
        details: { code: newZone.code, name: newZone.name },
        created_at: nowIso,
      });
      this.persistSync(this.state);
      this.emit('ZONE_UPDATED', newZone.id);
      return this.toZoneWithAvailability(newZone);
    });
  }

  async updateZone(
    zoneId: string,
    patch: Partial<ParkingZone>,
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability> {
    return this.withLock(() => {
      const idx = this.state.zones.findIndex((z) => z.id === zoneId);
      if (idx === -1) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
      const current = this.state.zones[idx];
      const nextCap2w = patch.capacity_2w ?? current.capacity_2w;
      const nextCap4w = patch.capacity_4w ?? current.capacity_4w;
      const updated: ParkingZone = {
        ...current,
        ...patch,
        capacity_2w: nextCap2w,
        capacity_4w: nextCap4w,
        total_capacity: nextCap2w + nextCap4w,
        last_modified_by: actor.name,
        updated_at: new Date().toISOString(),
      };
      this.state.zones[idx] = updated;
      this.refreshSnapshot(zoneId);
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'ZONE_EDITED',
        entity_type: 'parking_zones',
        entity_id: zoneId,
        details: patch as Record<string, unknown>,
        created_at: new Date().toISOString(),
      });
      this.persistSync(this.state);
      this.emit('ZONE_UPDATED', zoneId);
      return this.toZoneWithAvailability(updated);
    });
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
    return this.withLock(() => {
      const idx = this.state.zones.findIndex((z) => z.id === zoneId);
      if (idx === -1) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
      const current = this.state.zones[idx];
      const nowIso = new Date().toISOString();
      const updated: ParkingZone = {
        ...current,
        authorization_status: input.authorization_status,
        authorizing_authority: input.authorizing_authority,
        reference_number: input.reference_number,
        authorization_notes: input.authorization_notes,
        authorization_date: input.authorization_status === 'APPROVED' ? nowIso : current.authorization_date,
        last_modified_by: actor.name,
        updated_at: nowIso,
      };
      this.state.zones[idx] = updated;
      this.refreshSnapshot(zoneId);
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'AUTHORIZATION_CHANGED',
        entity_type: 'parking_zones',
        entity_id: zoneId,
        details: {
          previous: current.authorization_status,
          next: input.authorization_status,
          reference_number: input.reference_number,
        },
        created_at: nowIso,
      });
      this.persistSync(this.state);
      this.emit('AUTHORIZATION_UPDATED', zoneId);
      return this.toZoneWithAvailability(updated);
    });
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
    return this.withLock(() => {
      const zoneIdx = this.state.zones.findIndex((z) => z.id === input.zone_id);
      if (zoneIdx === -1) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
      const zone = this.state.zones[zoneIdx];

      if (input.actor.role !== 'ADMIN' && !input.actor.assigned_zone_ids.includes(zone.id)) {
        throw new StoreError(
          403,
          'UNASSIGNED_LANE',
          'You are only permitted to submit availability reports for your assigned lanes.'
        );
      }

      if (input.reported_available_2w > zone.capacity_2w) {
        throw new StoreError(
          400,
          'EXCEEDS_2W_CAPACITY',
          `Reported 2W spaces (${input.reported_available_2w}) cannot exceed capacity (${zone.capacity_2w}).`
        );
      }
      if (input.reported_available_4w > zone.capacity_4w) {
        throw new StoreError(
          400,
          'EXCEEDS_4W_CAPACITY',
          `Reported 4W spaces (${input.reported_available_4w}) cannot exceed capacity (${zone.capacity_4w}).`
        );
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const sourceType =
        input.actor.role === 'VOLUNTEER' || input.actor.role === 'ADMIN'
          ? 'VOLUNTEER'
          : 'SHOPKEEPER';

      const report: AvailabilityReport = {
        id: crypto.randomUUID(),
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
        created_at: nowIso,
      };

      this.state.reports.unshift(report);

      if (typeof input.delivery_drop_available === 'number' && zone.delivery_drop_bays > 0) {
        this.state.zones[zoneIdx] = {
          ...zone,
          delivery_drop_available: Math.min(
            zone.delivery_drop_bays,
            Math.max(0, input.delivery_drop_available)
          ),
          updated_at: nowIso,
        };
      }

      if (input.is_obstruction || input.is_unauthorized_parking) {
        this.state.incidents.unshift({
          id: crypto.randomUUID(),
          zone_id: zone.id,
          reporter_id: input.actor.id,
          reporter_name: input.actor.name,
          incident_type: input.is_unauthorized_parking ? 'UNAUTHORIZED_PARKING' : 'OBSTRUCTION',
          severity: 'MEDIUM',
          description:
            input.note ||
            (input.is_unauthorized_parking
              ? 'Unauthorized kerb/lane parking reported by steward.'
              : 'Temporary lane obstruction reported by steward.'),
          status: 'OPEN',
          resolved_by: null,
          resolved_at: null,
          created_at: nowIso,
        });
      }

      this.state.stewardLogs.unshift({
        id: crypto.randomUUID(),
        zone_id: zone.id,
        actor_id: input.actor.id,
        actor_name: input.actor.name,
        action: input.is_obstruction
          ? 'OBSTRUCTION_REPORTED'
          : input.is_unauthorized_parking
            ? 'UNAUTHORIZED_PARKING_REPORTED'
            : 'AVAILABILITY_REPORTED',
        detail: `2W: ${input.reported_available_2w}/${zone.capacity_2w}, 4W: ${input.reported_available_4w}/${zone.capacity_4w}${input.note ? ` — ${input.note}` : ''}`,
        channel: input.channel,
        created_at: nowIso,
      });

      this.refreshSnapshot(zone.id, now);
      const snap = this.state.snapshots[zone.id];
      if (snap.conflict_flag) {
        const existingOpenConflict = this.state.incidents.find(
          (i) => i.zone_id === zone.id && i.incident_type === 'CONFLICT_FLAG' && i.status === 'OPEN'
        );
        if (!existingOpenConflict) {
          this.state.incidents.unshift({
            id: crypto.randomUUID(),
            zone_id: zone.id,
            reporter_id: input.actor.id,
            reporter_name: input.actor.name,
            incident_type: 'CONFLICT_FLAG',
            severity: 'MEDIUM',
            description: snap.conflict_summary || 'Source disagreement detected.',
            status: 'OPEN',
            resolved_by: null,
            resolved_at: null,
            created_at: nowIso,
          });
        }
      }

      this.persistSync(this.state);
      this.emit('AVAILABILITY_UPDATED', zone.id);
      return { report, zone: this.toZoneWithAvailability(this.state.zones[zoneIdx], now) };
    });
  }

  async submitPublicFeedback(input: {
    zone_id: string;
    feedback_type: PublicFeedbackType;
    vehicle_type?: VehicleType | null;
    comment?: string | null;
    client_fingerprint: string;
  }): Promise<{ feedback: UserFeedback; zone: ZoneWithAvailability }> {
    return this.withLock(() => {
      const zone = this.state.zones.find((z) => z.id === input.zone_id);
      if (!zone) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');

      const now = new Date();
      // Duplicate feedback prevention (60-second cooldown per fingerprint & lane)
      const recentDup = this.state.feedbacks.find(
        (f) =>
          f.zone_id === input.zone_id &&
          f.client_fingerprint === input.client_fingerprint &&
          now.getTime() - new Date(f.created_at).getTime() < 60 * 1000
      );
      if (recentDup) {
        throw new StoreError(
          429,
          'FEEDBACK_RATE_LIMIT',
          'Feedback already recorded for this lane within the last minute. Please wait before submitting again.'
        );
      }

      const fb: UserFeedback = {
        id: crypto.randomUUID(),
        zone_id: input.zone_id,
        feedback_type: input.feedback_type,
        vehicle_type: input.vehicle_type ?? null,
        comment: input.comment ?? null,
        client_fingerprint: input.client_fingerprint,
        created_at: now.toISOString(),
      };
      this.state.feedbacks.unshift(fb);

      if (input.feedback_type === 'BLOCKED' || input.feedback_type === 'UNAUTHORIZED') {
        this.state.incidents.unshift({
          id: crypto.randomUUID(),
          zone_id: zone.id,
          reporter_id: null,
          reporter_name: 'Public Driver Feedback',
          incident_type: input.feedback_type === 'BLOCKED' ? 'OBSTRUCTION' : 'UNAUTHORIZED_PARKING',
          severity: 'MEDIUM',
          description: input.comment || `Driver feedback reported lane as ${input.feedback_type.toLowerCase()}.`,
          status: 'OPEN',
          resolved_by: null,
          resolved_at: null,
          created_at: now.toISOString(),
        });
      }

      this.refreshSnapshot(zone.id, now);
      this.persistSync(this.state);
      this.emit('FEEDBACK_SUBMITTED', zone.id);
      return { feedback: fb, zone: this.toZoneWithAvailability(zone, now) };
    });
  }

  async claimParkingSlot(input: {
    zone_id: string;
    vehicle_type: VehicleType;
    vehicle_number: string;
    duration_hours: 1 | 2;
    user_id?: string | null;
  }): Promise<ClaimSlotResult> {
    return this.withLock(async () => {
      const now = new Date();
      await this.cleanupExpiredPassesInternal(now);

      const zone = this.state.zones.find((z) => z.id === input.zone_id);
      if (!zone) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');
      if (zone.zone_kind === 'DEMONSTRATION_BASELINE') {
        throw new StoreError(
          400,
          'BASELINE_NOT_CLAIMABLE',
          'The independent baseline record is for reference only and cannot issue passes.'
        );
      }
      if (zone.authorization_status !== 'APPROVED') {
        throw new StoreError(
          403,
          'ZONE_NOT_APPROVED',
          'Only APPROVED lanes can issue demonstration passes.'
        );
      }

      const policyEval = evaluateZonePolicy(zone, this.state.policyRule, now);
      if (!policyEval.is_permitted_now) {
        throw new StoreError(403, 'POLICY_RESTRICTED', policyEval.message);
      }

      const normalizedReg = input.vehicle_number.trim().toUpperCase();
      const duplicateVehicle = this.state.passes.find(
        (p) => p.status === 'ACTIVE' && p.vehicle_number === normalizedReg
      );
      if (duplicateVehicle) {
        throw new StoreError(
          409,
          'ACTIVE_PASS_EXISTS',
          `Vehicle ${normalizedReg} already holds an active demonstration pass (${duplicateVehicle.pass_code}).`
        );
      }

      this.refreshSnapshot(zone.id, now);
      const snap = this.state.snapshots[zone.id];

      if (input.vehicle_type === '2W' && snap.claimable_2w <= 0) {
        throw new StoreError(
          409,
          'NO_2W_CAPACITY',
          'No remaining 2-wheeler demonstration slots available in this lane.'
        );
      }
      if (input.vehicle_type === '4W' && snap.claimable_4w <= 0) {
        throw new StoreError(
          409,
          'NO_4W_CAPACITY',
          'No remaining 4-wheeler demonstration slots available in this lane.'
        );
      }

      const codeSuffix = crypto.randomInt(1000, 9999);
      const prefix =
        zone.cluster_id === 'sitabuldi' ? 'STB' : zone.cluster_id === 'dharampeth' ? 'DHP' : 'SDR';
      const pass: ParkingPass = {
        id: crypto.randomUUID(),
        pass_code: `SP-${prefix}-${codeSuffix}`,
        zone_id: zone.id,
        zone_name: zone.name,
        cluster_id: zone.cluster_id,
        user_id: input.user_id ?? null,
        vehicle_type: input.vehicle_type,
        vehicle_number: normalizedReg,
        duration_hours: input.duration_hours,
        status: 'ACTIVE',
        issued_at: now.toISOString(),
        expires_at: new Date(now.getTime() + input.duration_hours * 3600000).toISOString(),
        is_demonstration: true,
        legal_notice:
          'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.',
      };

      this.state.passes.unshift(pass);
      this.refreshSnapshot(zone.id, now);
      const updatedSnap = this.state.snapshots[zone.id];

      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: 'public-driver',
        actor_name: normalizedReg,
        actor_role: 'DRIVER',
        action: 'PASS_CLAIMED',
        entity_type: 'parking_passes',
        entity_id: pass.id,
        details: {
          pass_code: pass.pass_code,
          zone_id: zone.id,
          vehicle_type: input.vehicle_type,
          duration_hours: input.duration_hours,
        },
        created_at: now.toISOString(),
      });

      this.persistSync(this.state);
      this.emit('PASS_CLAIMED', zone.id);

      return {
        pass,
        remaining_2w: updatedSnap.claimable_2w,
        remaining_4w: updatedSnap.claimable_4w,
      };
    });
  }

  private async cleanupExpiredPassesInternal(now: Date = new Date()): Promise<number> {
    let released = 0;
    const touchedZones = new Set<string>();
    for (const pass of this.state.passes) {
      if (pass.status === 'ACTIVE' && new Date(pass.expires_at).getTime() <= now.getTime()) {
        pass.status = 'EXPIRED';
        released += 1;
        touchedZones.add(pass.zone_id);
        this.state.auditLogs.unshift({
          id: crypto.randomUUID(),
          actor_id: 'system-cleanup',
          actor_name: 'Pass Expiration Cleanup',
          actor_role: 'ADMIN',
          action: 'PASS_EXPIRED_RELEASED',
          entity_type: 'parking_passes',
          entity_id: pass.id,
          details: { pass_code: pass.pass_code, zone_id: pass.zone_id, vehicle_type: pass.vehicle_type },
          created_at: now.toISOString(),
        });
      }
    }
    if (released > 0) {
      for (const zId of touchedZones) {
        this.refreshSnapshot(zId, now);
      }
      this.persistSync(this.state);
      this.emit('PASSES_EXPIRED');
    }
    return released;
  }

  async cleanupExpiredPasses(now: Date = new Date()): Promise<{ released_count: number }> {
    return this.withLock(async () => {
      const released_count = await this.cleanupExpiredPassesInternal(now);
      return { released_count };
    });
  }

  async listPasses(vehicleQuery?: string): Promise<ParkingPass[]> {
    await this.cleanupExpiredPasses();
    const q = vehicleQuery?.trim().toUpperCase();
    return this.state.passes.filter((p) =>
      q ? p.vehicle_number.includes(q) || p.pass_code.toUpperCase().includes(q) : true
    );
  }

  async listUserPasses(userId: string): Promise<ParkingPass[]> {
    await this.cleanupExpiredPasses();
    return this.state.passes.filter((p) => p.user_id === userId);
  }

  async getPassByCode(code: string): Promise<ParkingPass | null> {
    await this.cleanupExpiredPasses();
    return (
      this.state.passes.find((p) => p.pass_code.toUpperCase() === code.trim().toUpperCase()) ??
      null
    );
  }

  async listReports(zoneId?: string, limit = 50): Promise<AvailabilityReport[]> {
    return this.state.reports
      .filter((r) => (zoneId ? r.zone_id === zoneId : true))
      .slice(0, limit);
  }

  async listFeedbacks(zoneId?: string, limit = 50): Promise<UserFeedback[]> {
    return this.state.feedbacks
      .filter((f) => (zoneId ? f.zone_id === zoneId : true))
      .slice(0, limit);
  }

  async listIncidents(status?: 'OPEN' | 'RESOLVED' | 'DISMISSED'): Promise<ParkingIncident[]> {
    return this.state.incidents.filter((i) => (status ? i.status === status : true));
  }

  async resolveIncident(
    incidentId: string,
    input: { status: 'RESOLVED' | 'DISMISSED'; note: string },
    actor: DemoUserProfile
  ): Promise<ParkingIncident> {
    return this.withLock(() => {
      const inc = this.state.incidents.find((i) => i.id === incidentId);
      if (!inc) throw new StoreError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');

      if (actor.role !== 'ADMIN' && !actor.assigned_zone_ids.includes(inc.zone_id)) {
        throw new StoreError(
          403,
          'UNASSIGNED_LANE',
          'You can only resolve incidents on your assigned lanes.'
        );
      }

      const now = new Date();
      const nowIso = now.toISOString();
      inc.status = input.status;
      inc.resolved_by = actor.id;
      inc.resolved_at = nowIso;

      const zone = this.state.zones.find((z) => z.id === inc.zone_id);
      if (zone && inc.incident_type === 'OBSTRUCTION' && input.status === 'RESOLVED') {
        const snap = this.state.snapshots[zone.id];
        this.state.reports.unshift({
          id: crypto.randomUUID(),
          zone_id: zone.id,
          reporter_id: actor.id,
          reporter_name: actor.name,
          source_type: actor.role === 'SHOPKEEPER' ? 'SHOPKEEPER' : 'VOLUNTEER',
          reported_available_2w: snap?.estimated_available_2w ?? zone.capacity_2w,
          reported_available_4w: snap?.estimated_available_4w ?? zone.capacity_4w,
          delivery_drop_available: null,
          is_obstruction: false,
          is_unauthorized_parking: false,
          note: `Obstruction cleared: ${input.note}`,
          channel: 'WEB',
          created_at: nowIso,
        });
        this.refreshSnapshot(zone.id, now);
      }

      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: `INCIDENT_${input.status}`,
        entity_type: 'parking_incidents',
        entity_id: incidentId,
        details: { zone_id: inc.zone_id, note: input.note },
        created_at: nowIso,
      });

      this.persistSync(this.state);
      this.emit('INCIDENT_UPDATED', inc.zone_id);
      return inc;
    });
  }

  async listStewardLogs(zoneId?: string, limit = 40): Promise<StewardLog[]> {
    return this.state.stewardLogs
      .filter((l) => (zoneId ? l.zone_id === zoneId : true))
      .slice(0, limit);
  }

  async listAuditLogs(limit = 60): Promise<AuditLog[]> {
    return this.state.auditLogs.slice(0, limit);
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
    return this.withLock(() => {
      const zone = this.state.zones.find((z) => z.id === zoneId);
      if (!zone) throw new StoreError(404, 'ZONE_NOT_FOUND', 'Parking lane not found.');

      const now = new Date();
      const nowIso = now.toISOString();
      const zoneReports = this.state.reports.filter((r) => r.zone_id === zoneId);

      let target2w = input.override_available_2w ?? 0;
      let target4w = input.override_available_4w ?? 0;

      if (input.resolution === 'ACCEPT_VOLUNTEER') {
        const vol = zoneReports.find((r) => r.source_type === 'VOLUNTEER');
        target2w = vol?.reported_available_2w ?? 0;
        target4w = vol?.reported_available_4w ?? 0;
      } else if (input.resolution === 'ACCEPT_SHOPKEEPER') {
        const shop = zoneReports.find((r) => r.source_type === 'SHOPKEEPER');
        target2w = shop?.reported_available_2w ?? 0;
        target4w = shop?.reported_available_4w ?? 0;
      }

      if (input.resolution !== 'DISMISS') {
        this.state.reports.unshift({
          id: crypto.randomUUID(),
          zone_id: zoneId,
          reporter_id: actor.id,
          reporter_name: `${actor.name} (Conflict Resolution)`,
          source_type: 'VOLUNTEER',
          reported_available_2w: Math.min(zone.capacity_2w, Math.max(0, target2w)),
          reported_available_4w: Math.min(zone.capacity_4w, Math.max(0, target4w)),
          delivery_drop_available: null,
          is_obstruction: false,
          is_unauthorized_parking: false,
          note: `Admin resolved conflict (${input.resolution}): ${input.note}`,
          channel: 'WEB',
          created_at: nowIso,
        });
      }

      for (const inc of this.state.incidents) {
        if (inc.zone_id === zoneId && inc.status === 'OPEN') {
          inc.status = input.resolution === 'DISMISS' ? 'DISMISSED' : 'RESOLVED';
          inc.resolved_by = actor.id;
          inc.resolved_at = nowIso;
        }
      }

      zone.conflict_resolved_at = nowIso;
      this.refreshSnapshot(zoneId, now);
      // After explicit admin resolution, clear conflict flag so dashboard reflects resolved state
      if (this.state.snapshots[zoneId]) {
        this.state.snapshots[zoneId].conflict_flag = false;
        this.state.snapshots[zoneId].conflict_summary = null;
      }

      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'CONFLICT_RESOLVED',
        entity_type: 'parking_zones',
        entity_id: zoneId,
        details: { resolution: input.resolution, note: input.note, target2w, target4w },
        created_at: nowIso,
      });

      this.persistSync(this.state);
      this.emit('CONFLICT_RESOLVED', zoneId);
      return this.toZoneWithAvailability(zone, now);
    });
  }

  async getPolicyRule(): Promise<PolicyRuleConfig> {
    return this.state.policyRule;
  }

  async updatePolicyRule(
    patch: Partial<PolicyRuleConfig>,
    actor: DemoUserProfile
  ): Promise<PolicyRuleConfig> {
    return this.withLock(() => {
      const now = new Date();
      const nowIso = now.toISOString();
      this.state.policyRule = {
        ...this.state.policyRule,
        ...patch,
        updated_by: actor.name,
        updated_at: nowIso,
      };
      // Sync residential hours onto the residential micro-host zone
      const resZone = this.state.zones.find(
        (z) => z.id === this.state.policyRule.residential_zone_id
      );
      if (resZone) {
        resZone.residential_start_hour = this.state.policyRule.residential_start_hour;
        resZone.residential_end_hour = this.state.policyRule.residential_end_hour;
        resZone.updated_at = nowIso;
      }
      for (const z of this.state.zones) {
        this.refreshSnapshot(z.id, now);
      }
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'POLICY_UPDATED',
        entity_type: 'policy_rules',
        entity_id: 'default',
        details: patch as Record<string, unknown>,
        created_at: nowIso,
      });
      this.persistSync(this.state);
      this.emit('POLICY_UPDATED');
      return this.state.policyRule;
    });
  }

  async listQRCodes(): Promise<JunctionQRCode[]> {
    return this.state.qrCodes;
  }

  async createQRCode(
    input: { cluster_id: ClusterSlug; zone_id: string | null; junction_label: string },
    actor: DemoUserProfile
  ): Promise<JunctionQRCode> {
    return this.withLock(() => {
      const zoneName =
        input.cluster_id === 'sitabuldi'
          ? 'Sitabuldi'
          : input.cluster_id === 'dharampeth'
            ? 'Dharampeth'
            : 'Sadar';
      const deepLink = input.zone_id
        ? `/find?junction=${input.zone_id}&zone=${zoneName}`
        : `/find?zone=${zoneName}`;

      const qr: JunctionQRCode = {
        id: crypto.randomUUID(),
        cluster_id: input.cluster_id,
        zone_id: input.zone_id,
        junction_label: input.junction_label,
        deep_link_path: deepLink,
        created_by: actor.name,
        created_at: new Date().toISOString(),
      };
      this.state.qrCodes.unshift(qr);
      this.state.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        action: 'QR_SIGNBOARD_GENERATED',
        entity_type: 'junction_qr_codes',
        entity_id: qr.id,
        details: { junction_label: qr.junction_label, deep_link_path: qr.deep_link_path },
        created_at: qr.created_at,
      });
      this.persistSync(this.state);
      return qr;
    });
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    await this.cleanupExpiredPasses();
    const now = new Date();
    const geoZones = this.state.zones.filter((z) => z.zone_kind === 'GEOGRAPHIC_LANE');
    const enriched = geoZones.map((z) => this.toZoneWithAvailability(z, now));

    const cap2w = enriched.reduce((a, z) => a + z.capacity_2w, 0);
    const cap4w = enriched.reduce((a, z) => a + z.capacity_4w, 0);
    const totalCap = cap2w + cap4w;
    const avail2w = enriched.reduce((a, z) => a + z.snapshot.claimable_2w, 0);
    const avail4w = enriched.reduce((a, z) => a + z.snapshot.claimable_4w, 0);
    const availTotal = avail2w + avail4w;
    const occupiedTotal = Math.max(0, totalCap - availTotal);
    const occupancyPct = totalCap > 0 ? Math.round((occupiedTotal / totalCap) * 100) : 0;

    const todayStr = now.toISOString().slice(0, 10);
    const reportsToday = this.state.reports.filter((r) => r.created_at.startsWith(todayStr)).length;
    const activePasses = this.state.passes.filter((p) => p.status === 'ACTIVE').length;
    const staleCount = enriched.filter((z) => z.snapshot.freshness_category === 'STALE').length;
    const conflictCount = enriched.filter((z) => z.snapshot.conflict_flag).length;
    const activeContributors = new Set(
      this.state.reports.filter((r) => r.reporter_id).map((r) => r.reporter_id)
    ).size;

    const clusters: Array<{ id: ClusterSlug; name: string }> = [
      { id: 'sitabuldi', name: 'Sitabuldi' },
      { id: 'dharampeth', name: 'Dharampeth' },
      { id: 'sadar', name: 'Sadar' },
    ];

    const clusterBreakdown = clusters.map((c) => {
      const items = enriched.filter((z) => z.cluster_id === c.id);
      const c2 = items.reduce((a, z) => a + z.capacity_2w, 0);
      const c4 = items.reduce((a, z) => a + z.capacity_4w, 0);
      const a2 = items.reduce((a, z) => a + z.snapshot.claimable_2w, 0);
      const a4 = items.reduce((a, z) => a + z.snapshot.claimable_4w, 0);
      const cTot = c2 + c4;
      const occ = cTot > 0 ? Math.round(((cTot - (a2 + a4)) / cTot) * 100) : 0;
      return {
        cluster_id: c.id,
        cluster_name: c.name,
        lanes: items.length,
        approved: items.filter((z) => z.authorization_status === 'APPROVED').length,
        capacity_2w: c2,
        capacity_4w: c4,
        available_2w: a2,
        available_4w: a4,
        occupancy_pct: occ,
      };
    });

    // Build chart series from actual stored reports & passes grouped by local hour bucket
    const hourlyBuckets = new Map<string, { reports: number; passes: number }>();
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 3600000);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      hourlyBuckets.set(label, { reports: 0, passes: 0 });
    }
    for (const r of this.state.reports) {
      const d = new Date(r.created_at);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const bucket = hourlyBuckets.get(label);
      if (bucket) bucket.reports += 1;
    }
    for (const p of this.state.passes) {
      const d = new Date(p.issued_at);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      const bucket = hourlyBuckets.get(label);
      if (bucket) bucket.passes += 1;
    }
    const hourlyActivity = Array.from(hourlyBuckets.entries()).map(([hour, counts]) => ({
      hour,
      reports: counts.reports,
      passes_issued: counts.passes,
      avg_available_pct: totalCap > 0 ? Math.round((availTotal / totalCap) * 100) : 0,
    }));

    // Simulated traffic impact derived transparently from stored occupied side-lane capacity
    const divertedCount = Math.max(occupiedTotal, activePasses + Math.round(occupiedTotal * 0.65));
    const metresFreed = Math.round(divertedCount * 2.4);

    return {
      storage_mode: this.mode,
      executive: {
        total_mapped_lanes: enriched.length,
        approved_lanes: enriched.filter((z) => z.authorization_status === 'APPROVED').length,
        pending_lanes: enriched.filter((z) => z.authorization_status === 'PENDING').length,
        rejected_lanes: enriched.filter((z) => z.authorization_status === 'REJECTED').length,
        temporarily_closed_lanes: enriched.filter(
          (z) => z.authorization_status === 'TEMPORARILY_CLOSED'
        ).length,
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
        open_incidents_count: this.state.incidents.filter((i) => i.status === 'OPEN').length,
        driver_accuracy_pct:
          this.state.feedbacks.length > 0
            ? Math.round(
                (this.state.feedbacks.filter((f) => f.feedback_type === 'ACCURATE').length /
                  this.state.feedbacks.length) *
                  100
              )
            : null,
      },
      simulated_impact: {
        label: 'DEMONSTRATION / SIMULATED',
        kerbside_vehicles_cleared: divertedCount,
        carriageway_metres_freed: metresFreed,
        search_time_reduction_min: Number((3.4 + activePasses * 0.35).toFixed(1)),
        side_lane_utilization_pct: occupancyPct,
        driver_diversion_count: divertedCount,
        methodology_note:
          'Illustrative projection computed from stored prototype side-lane occupancy (2.4m weighted 2W/4W kerb footprint per diverted vehicle). Requires field traffic surveys before official NMC reporting.',
      },
      cluster_breakdown: clusterBreakdown,
      hourly_activity: hourlyActivity,
    };
  }

  async resetDemoState(): Promise<void> {
    await this.withLock(() => {
      this.state = createDeterministicSeedState();
      this.persistSync(this.state);
      this.emit('DEMO_RESET');
    });
  }
}
