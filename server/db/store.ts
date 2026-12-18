import type {
  AnalyticsSummary,
  AuditLog,
  AuthorizationStatus,
  AvailabilityReport,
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

export interface ClaimSlotResult {
  pass: ParkingPass;
  remaining_2w: number;
  remaining_4w: number;
}

export interface DataStore {
  readonly mode: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES';

  getProfiles(): Promise<DemoUserProfile[]>;
  getProfileByEmail(email: string): Promise<DemoUserProfile | null>;
  getProfileById(id: string): Promise<DemoUserProfile | null>;
  updateOwnProfile(
    userId: string,
    patch: { full_name: string; phone?: string }
  ): Promise<DemoUserProfile>;
  updateUserRoleAndStatus(
    targetUserId: string,
    patch: {
      role: DemoUserProfile['role'];
      account_status: 'ACTIVE' | 'SUSPENDED';
      badge_label?: string;
    },
    actor: DemoUserProfile
  ): Promise<DemoUserProfile>;
  setUserAssignments(
    targetUserId: string,
    zoneIds: string[],
    actor: DemoUserProfile
  ): Promise<DemoUserProfile>;

  listZones(opts?: { includeBaseline?: boolean; onlyApproved?: boolean }): Promise<ZoneWithAvailability[]>;
  getZone(zoneId: string): Promise<ZoneWithAvailability | null>;

  createZone(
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
  ): Promise<ZoneWithAvailability>;

  updateZone(
    zoneId: string,
    patch: Partial<ParkingZone>,
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability>;

  updateAuthorization(
    zoneId: string,
    input: {
      authorization_status: AuthorizationStatus;
      authorizing_authority: string;
      reference_number: string | null;
      authorization_notes: string;
    },
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability>;

  submitReport(input: {
    zone_id: string;
    actor: DemoUserProfile;
    reported_available_2w: number;
    reported_available_4w: number;
    delivery_drop_available?: number | null;
    is_obstruction?: boolean;
    is_unauthorized_parking?: boolean;
    note?: string | null;
    channel: 'WEB' | 'WHATSAPP_SIM' | 'MISSED_CALL_SIM';
  }): Promise<{ report: AvailabilityReport; zone: ZoneWithAvailability }>;

  submitPublicFeedback(input: {
    zone_id: string;
    feedback_type: PublicFeedbackType;
    vehicle_type?: VehicleType | null;
    comment?: string | null;
    client_fingerprint: string;
  }): Promise<{ feedback: UserFeedback; zone: ZoneWithAvailability }>;

  claimParkingSlot(input: {
    zone_id: string;
    vehicle_type: VehicleType;
    vehicle_number: string;
    duration_hours: 1 | 2;
    user_id?: string | null;
  }): Promise<ClaimSlotResult>;

  cleanupExpiredPasses(now?: Date): Promise<{ released_count: number }>;
  listPasses(vehicleQuery?: string): Promise<ParkingPass[]>;
  listUserPasses(userId: string): Promise<ParkingPass[]>;
  getPassByCode(code: string): Promise<ParkingPass | null>;

  listReports(zoneId?: string, limit?: number): Promise<AvailabilityReport[]>;
  listFeedbacks(zoneId?: string, limit?: number): Promise<UserFeedback[]>;
  listIncidents(status?: 'OPEN' | 'RESOLVED' | 'DISMISSED'): Promise<ParkingIncident[]>;
  resolveIncident(
    incidentId: string,
    input: { status: 'RESOLVED' | 'DISMISSED'; note: string },
    actor: DemoUserProfile
  ): Promise<ParkingIncident>;
  listStewardLogs(zoneId?: string, limit?: number): Promise<StewardLog[]>;
  listAuditLogs(limit?: number): Promise<AuditLog[]>;

  resolveConflict(
    zoneId: string,
    input: {
      resolution: 'ACCEPT_VOLUNTEER' | 'ACCEPT_SHOPKEEPER' | 'MANUAL_OVERRIDE' | 'DISMISS';
      override_available_2w?: number;
      override_available_4w?: number;
      note: string;
    },
    actor: DemoUserProfile
  ): Promise<ZoneWithAvailability>;

  getPolicyRule(): Promise<PolicyRuleConfig>;
  updatePolicyRule(
    patch: Partial<PolicyRuleConfig>,
    actor: DemoUserProfile
  ): Promise<PolicyRuleConfig>;

  listQRCodes(): Promise<JunctionQRCode[]>;
  createQRCode(
    input: { cluster_id: ParkingZone['cluster_id']; zone_id: string | null; junction_label: string },
    actor: DemoUserProfile
  ): Promise<JunctionQRCode>;

  getAnalyticsSummary(): Promise<AnalyticsSummary>;
  resetDemoState(): Promise<void>;
}

