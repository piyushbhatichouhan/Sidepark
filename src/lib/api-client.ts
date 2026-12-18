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
  PolicyRuleConfig,
  PublicFeedbackType,
  StewardLog,
  UserFeedback,
  VehicleType,
  ZoneWithAvailability,
} from '@/types/sidepark';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getZones: (opts?: { includeBaseline?: boolean; onlyApproved?: boolean }) => {
    const params = new URLSearchParams();
    if (opts?.includeBaseline === false) params.set('includeBaseline', 'false');
    if (opts?.onlyApproved) params.set('onlyApproved', 'true');
    return requestJson<{ storage_mode: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'; zones: ZoneWithAvailability[] }>(
      `/api/zones?${params.toString()}`
    );
  },

  getMe: () =>
    requestJson<{ user: DemoUserProfile | null; supabase_configured?: boolean }>('/api/auth/me'),

  getProfile: () => requestJson<{ profile: DemoUserProfile }>('/api/profile'),

  updateProfile: (payload: { full_name: string; phone?: string }) =>
    requestJson<{ profile: DemoUserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getDriverPasses: () => requestJson<{ passes: ParkingPass[] }>('/api/driver/passes'),

  submitReport: (payload: {
    zone_id: string;
    reported_available_2w: number;
    reported_available_4w: number;
    delivery_drop_available?: number | null;
    is_obstruction?: boolean;
    is_unauthorized_parking?: boolean;
    note?: string | null;
    channel?: 'WEB' | 'WHATSAPP_SIM' | 'MISSED_CALL_SIM';
  }) =>
    requestJson<{ report: AvailabilityReport; zone: ZoneWithAvailability }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendWhatsAppSim: (zone_id: string, command: string) =>
    requestJson<{ report: AvailabilityReport; zone: ZoneWithAvailability; bot_reply: string }>(
      '/api/steward/whatsapp',
      {
        method: 'POST',
        body: JSON.stringify({ zone_id, command }),
      }
    ),

  getReports: (zoneId?: string) =>
    requestJson<{ reports: AvailabilityReport[] }>(
      `/api/reports${zoneId ? `?zoneId=${encodeURIComponent(zoneId)}` : ''}`
    ),

  submitFeedback: (payload: {
    zone_id: string;
    feedback_type: PublicFeedbackType;
    vehicle_type?: VehicleType | null;
    comment?: string | null;
    client_fingerprint: string;
  }) =>
    requestJson<{ feedback: UserFeedback; zone: ZoneWithAvailability }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  claimPass: (payload: {
    zone_id: string;
    vehicle_type: VehicleType;
    vehicle_number: string;
    duration_hours: 1 | 2;
  }) =>
    requestJson<{ pass: ParkingPass; remaining_2w: number; remaining_4w: number }>(
      '/api/passes/claim',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  cleanupPasses: () =>
    requestJson<{ ok: boolean; released_count: number }>('/api/passes/cleanup', {
      method: 'POST',
      body: '{}',
    }),

  listPasses: (q?: string) =>
    requestJson<{ passes: ParkingPass[] }>(
      `/api/passes${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  getIncidents: (status?: 'OPEN' | 'RESOLVED' | 'DISMISSED') =>
    requestJson<{ incidents: ParkingIncident[] }>(
      `/api/incidents${status ? `?status=${status}` : ''}`
    ),

  resolveIncident: (
    incidentId: string,
    payload: { status: 'RESOLVED' | 'DISMISSED'; note: string }
  ) =>
    requestJson<{ incident: ParkingIncident }>(`/api/incidents/${incidentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getStewardLogs: (zoneId?: string) =>
    requestJson<{ logs: StewardLog[] }>(
      `/api/steward-logs${zoneId ? `?zoneId=${encodeURIComponent(zoneId)}` : ''}`
    ),

  getAuditLogs: () => requestJson<{ logs: AuditLog[] }>('/api/audit-logs'),

  getAdminUsers: () => requestJson<{ users: DemoUserProfile[] }>('/api/admin/users'),

  updateAdminUserRole: (
    userId: string,
    payload: {
      role: DemoUserProfile['role'];
      account_status: 'ACTIVE' | 'SUSPENDED';
      badge_label?: string;
    }
  ) =>
    requestJson<{ user: DemoUserProfile }>(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  setAdminUserAssignments: (userId: string, zone_ids: string[]) =>
    requestJson<{ user: DemoUserProfile }>(`/api/admin/users/${userId}/assignments`, {
      method: 'PUT',
      body: JSON.stringify({ zone_ids }),
    }),

  createZone: (payload: {
    code: string;
    name: string;
    cluster_id: ClusterSlug;
    locality: string;
    latitude: number;
    longitude: number;
    walking_distance_m: number;
    capacity_2w: number;
    capacity_4w: number;
    delivery_drop_bays?: number;
    is_p1_p2_aware?: boolean;
    is_residential_micro_host?: boolean;
    restrictions?: string[];
    operating_hours?: string;
  }) =>
    requestJson<{ zone: ZoneWithAvailability }>('/api/zones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateZone: (
    zoneId: string,
    payload: Partial<{
      name: string;
      capacity_2w: number;
      capacity_4w: number;
      operating_hours: string;
      is_p1_p2_aware: boolean;
      is_residential_micro_host: boolean;
      residential_start_hour: number | null;
      residential_end_hour: number | null;
    }>
  ) =>
    requestJson<{ zone: ZoneWithAvailability }>(`/api/zones/${zoneId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateAuthorization: (
    zoneId: string,
    payload: {
      authorization_status: AuthorizationStatus;
      authorizing_authority: string;
      reference_number?: string | null;
      authorization_notes: string;
    }
  ) =>
    requestJson<{ zone: ZoneWithAvailability }>(`/api/zones/${zoneId}/authorization`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resolveConflict: (
    zoneId: string,
    payload: {
      resolution: 'ACCEPT_VOLUNTEER' | 'ACCEPT_SHOPKEEPER' | 'MANUAL_OVERRIDE' | 'DISMISS';
      override_available_2w?: number;
      override_available_4w?: number;
      note: string;
    }
  ) =>
    requestJson<{ zone: ZoneWithAvailability }>(`/api/admin/conflicts/${zoneId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPolicy: () => requestJson<{ policy: PolicyRuleConfig }>('/api/policy'),

  updatePolicy: (
    payload: Partial<{
      p1_p2_enabled: boolean;
      p1_p2_mode: 'AUTO_ODD_EVEN' | 'FORCE_P1_ODD' | 'FORCE_P2_EVEN' | 'DISABLED';
      p1_p2_description: string;
      residential_start_hour: number;
      residential_end_hour: number;
    }>
  ) =>
    requestJson<{ policy: PolicyRuleConfig }>('/api/policy', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getQRCodes: () => requestJson<{ qrCodes: JunctionQRCode[] }>('/api/qr-codes'),

  createQRCode: (payload: {
    cluster_id: ClusterSlug;
    zone_id: string | null;
    junction_label: string;
  }) =>
    requestJson<{ qr: JunctionQRCode }>('/api/qr-codes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAnalytics: () => requestJson<AnalyticsSummary>('/api/analytics'),

  getRoute: (params: {
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    profile: 'driving' | 'foot';
  }) => {
    const qs = new URLSearchParams({
      fromLat: String(params.fromLat),
      fromLng: String(params.fromLng),
      toLat: String(params.toLat),
      toLng: String(params.toLng),
      profile: params.profile,
    });
    return requestJson<{
      routing_source: 'OSRM_STREET_NETWORK' | 'DIRECT_CORRIDOR_FALLBACK';
      profile: 'driving' | 'foot';
      total_distance_m: number;
      total_duration_s: number;
      geometry: { type: 'LineString'; coordinates: [number, number][] };
      steps: Array<{
        instruction: string;
        maneuver_type: string;
        modifier: string | null;
        street_name: string;
        distance_m: number;
        duration_s: number;
        location: [number, number];
      }>;
    }>(`/api/navigate?${qs.toString()}`);
  },
};
