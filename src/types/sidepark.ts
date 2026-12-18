export type UserRole = 'DRIVER' | 'SHOPKEEPER' | 'VOLUNTEER' | 'ADMIN';

export type VehicleType = '2W' | '4W';
export type VehicleFilter = 'ALL' | VehicleType;

export type AuthorizationStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'REJECTED'
  | 'TEMPORARILY_CLOSED';

export type AvailabilityState =
  | 'AVAILABLE'
  | 'LIMITED'
  | 'FULL'
  | 'UNKNOWN'
  | 'RESIDENTS_ONLY'
  | 'TEMPORARILY_CLOSED';

export type FreshnessCategory = 'VERY_FRESH' | 'FRESH' | 'AGING' | 'STALE';

export type ReportSourceType = 'VOLUNTEER' | 'SHOPKEEPER' | 'PUBLIC';

export type ZoneKind = 'GEOGRAPHIC_LANE' | 'DEMONSTRATION_BASELINE';

export type ClusterSlug = 'sitabuldi' | 'dharampeth' | 'sadar' | 'itwari';

export type LanguageCode = 'en' | 'hi' | 'mr';

export interface ClusterMeta {
  id: ClusterSlug;
  name: string;
  landmark: string;
  latitude: number;
  longitude: number;
  metroBufferNote: string;
}

export interface ExclusionZoneMeta {
  id: string;
  label: string;
  type: 'GATE_EXCLUSION' | 'MAIN_ROAD_BUFFER' | 'DELIVERY_DROP' | 'METRO_JUNCTION_BUFFER';
  description: string;
  isIllustrative: boolean;
  configurableNote: string;
  coordinates: [number, number][]; // [lng, lat] polygon ring
}

export interface ParkingZone {
  id: string;
  code: string;
  name: string;
  cluster_id: ClusterSlug;
  locality: string;
  zone_kind: ZoneKind;
  latitude: number;
  longitude: number;
  entry_latitude: number | null;
  entry_longitude: number | null;
  walking_distance_m: number;
  capacity_2w: number;
  capacity_4w: number;
  total_capacity: number;
  delivery_drop_bays: number;
  delivery_drop_available: number;
  delivery_window_minutes: number | null;
  is_p1_p2_aware: boolean;
  is_residential_micro_host: boolean;
  residential_start_hour: number | null;
  residential_end_hour: number | null;
  restrictions: string[];
  operating_hours: string;
  authorization_status: AuthorizationStatus;
  is_simulated_authorization: boolean;
  authorizing_authority: string;
  authorization_date: string | null;
  reference_number: string | null;
  authorization_notes: string;
  conflict_resolved_at?: string | null;
  last_modified_by: string;
  created_at: string;
  updated_at: string;
}

export interface AvailabilitySnapshot {
  zone_id: string;
  estimated_available_2w: number;
  estimated_available_4w: number;
  claimable_2w: number;
  claimable_4w: number;
  active_passes_2w: number;
  active_passes_4w: number;
  availability_state: AvailabilityState;
  freshness_category: FreshnessCategory;
  confidence_score: number; // 0-100
  confidence_label: 'HIGH' | 'MEDIUM' | 'LOW';
  conflict_flag: boolean;
  conflict_summary: string | null;
  obstruction_reported: boolean;
  obstruction_note: string | null;
  last_verified_at: string | null;
  source_breakdown: SourceContribution[];
  policy_status: PolicyEvaluation;
  updated_at: string;
}

export interface SourceContribution {
  report_id: string;
  source_type: ReportSourceType;
  reporter_name: string;
  reported_available_2w: number;
  reported_available_4w: number;
  source_weight: number;
  freshness_factor: number;
  effective_weight: number;
  freshness_category: FreshnessCategory;
  created_at: string;
  note: string | null;
}

export interface PolicyEvaluation {
  is_permitted_now: boolean;
  effective_status: 'OPEN' | 'RESIDENTS_ONLY' | 'P1_ODD_DATE' | 'P2_EVEN_DATE' | 'CLOSED';
  p1_p2_active_rule: 'NONE' | 'P1_ODD' | 'P2_EVEN';
  message: string;
  is_simulated_policy: boolean;
}

export interface ZoneWithAvailability extends ParkingZone {
  snapshot: AvailabilitySnapshot;
  google_maps_url: string;
}

export interface DemoUserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  account_status?: 'ACTIVE' | 'SUSPENDED';
  assigned_zone_ids: string[];
  badge_label: string;
  created_at?: string;
}

export interface AvailabilityReport {
  id: string;
  zone_id: string;
  reporter_id: string;
  reporter_name: string;
  source_type: ReportSourceType;
  reported_available_2w: number;
  reported_available_4w: number;
  delivery_drop_available: number | null;
  is_obstruction: boolean;
  is_unauthorized_parking: boolean;
  note: string | null;
  channel: 'WEB' | 'WHATSAPP_SIM' | 'MISSED_CALL_SIM';
  created_at: string;
}

export type PublicFeedbackType =
  | 'ACCURATE'
  | 'MORE_SPACES'
  | 'FEWER_SPACES'
  | 'FULL'
  | 'BLOCKED'
  | 'UNAUTHORIZED';

export interface UserFeedback {
  id: string;
  zone_id: string;
  feedback_type: PublicFeedbackType;
  vehicle_type: VehicleType | null;
  comment: string | null;
  client_fingerprint: string;
  created_at: string;
}

export interface ParkingIncident {
  id: string;
  zone_id: string;
  reporter_id: string | null;
  reporter_name: string;
  incident_type: 'OBSTRUCTION' | 'UNAUTHORIZED_PARKING' | 'TEMPORARY_CLOSURE' | 'CONFLICT_FLAG';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  description: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface ParkingPass {
  id: string;
  pass_code: string;
  zone_id: string;
  zone_name: string;
  cluster_id: ClusterSlug;
  user_id?: string | null;
  vehicle_type: VehicleType;
  vehicle_number: string;
  duration_hours: 1 | 2;
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  issued_at: string;
  expires_at: string;
  is_demonstration: true;
  legal_notice: string;
}

export interface StewardLog {
  id: string;
  zone_id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  detail: string;
  channel: 'WEB' | 'WHATSAPP_SIM' | 'MISSED_CALL_SIM';
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PolicyRuleConfig {
  id: string;
  timezone: string; // 'Asia/Kolkata'
  p1_p2_enabled: boolean;
  p1_p2_mode: 'AUTO_ODD_EVEN' | 'FORCE_P1_ODD' | 'FORCE_P2_EVEN' | 'DISABLED';
  p1_p2_description: string;
  residential_zone_id: string;
  residential_start_hour: number;
  residential_end_hour: number;
  residential_outside_status: 'RESIDENTS_ONLY';
  is_simulated_default: true;
  updated_by: string;
  updated_at: string;
}

export interface JunctionQRCode {
  id: string;
  cluster_id: ClusterSlug;
  zone_id: string | null;
  junction_label: string;
  deep_link_path: string;
  created_by: string;
  created_at: string;
}

export interface AnalyticsSummary {
  storage_mode: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES';
  executive: {
    total_mapped_lanes: number;
    approved_lanes: number;
    pending_lanes: number;
    rejected_lanes: number;
    temporarily_closed_lanes: number;
    total_2w_capacity: number;
    total_4w_capacity: number;
    total_capacity: number;
    estimated_available_2w: number;
    estimated_available_4w: number;
    estimated_available_total: number;
    occupancy_percentage: number;
    active_passes: number;
    active_contributors: number;
    reports_today: number;
    stale_reports_count: number;
    conflict_count: number;
    open_incidents_count?: number;
    driver_accuracy_pct?: number | null;
  };
  simulated_impact: {
    label: 'DEMONSTRATION / SIMULATED';
    kerbside_vehicles_cleared: number;
    carriageway_metres_freed: number;
    search_time_reduction_min: number;
    side_lane_utilization_pct: number;
    driver_diversion_count: number;
    methodology_note: string;
  };
  cluster_breakdown: Array<{
    cluster_id: ClusterSlug;
    cluster_name: string;
    lanes: number;
    approved: number;
    capacity_2w: number;
    capacity_4w: number;
    available_2w: number;
    available_4w: number;
    occupancy_pct: number;
  }>;
  hourly_activity: Array<{
    hour: string;
    reports: number;
    passes_issued: number;
    avg_available_pct: number;
  }>;
}
