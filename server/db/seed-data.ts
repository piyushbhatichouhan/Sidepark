import {
  LANE_A_DEMONSTRATION_BASELINE_ID,
  NAGPUR_GEOGRAPHIC_LANES,
} from '@/lib/nagpur-geo';
import type {
  AuditLog,
  AvailabilityReport,
  AvailabilitySnapshot,
  DemoUserProfile,
  JunctionQRCode,
  ParkingIncident,
  ParkingPass,
  ParkingZone,
  PolicyRuleConfig,
  StewardLog,
  UserFeedback,
} from '@/types/sidepark';
import { computeZoneSnapshot } from '../services/availability-engine';

export interface DemoDatabaseState {
  profiles: DemoUserProfile[];
  zones: ParkingZone[];
  reports: AvailabilityReport[];
  feedbacks: UserFeedback[];
  incidents: ParkingIncident[];
  passes: ParkingPass[];
  stewardLogs: StewardLog[];
  auditLogs: AuditLog[];
  policyRule: PolicyRuleConfig;
  qrCodes: JunctionQRCode[];
  snapshots: Record<string, AvailabilitySnapshot>;
}

export function createDeterministicSeedState(now: Date = new Date()): DemoDatabaseState {
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60000).toISOString();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

  const profiles: DemoUserProfile[] = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      name: 'Rameshrao Kulkarni (Tea Stall)',
      email: 'ramesh.tea@sidepark.demo',
      role: 'SHOPKEEPER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111101',
        '11111111-1111-4111-8111-111111111102',
        '11111111-1111-4111-8111-111111111103',
      ],
      badge_label: 'Sitabuldi Lane Steward',
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
      name: 'Sunita Deshmukh (Stationers)',
      email: 'sunita.books@sidepark.demo',
      role: 'SHOPKEEPER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111105',
        '11111111-1111-4111-8111-111111111106',
      ],
      badge_label: 'Dharampeth Lane Steward',
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
      name: 'Irfan Sheikh (Residency Opticals)',
      email: 'irfan.optics@sidepark.demo',
      role: 'SHOPKEEPER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111107',
        '11111111-1111-4111-8111-111111111108',
      ],
      badge_label: 'Sadar Lane Steward',
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
      name: 'Ankit Meshram (Volunteer Lead)',
      email: 'ankit.vol@sidepark.demo',
      role: 'VOLUNTEER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111101',
        '11111111-1111-4111-8111-111111111102',
        '11111111-1111-4111-8111-111111111103',
        '11111111-1111-4111-8111-111111111104',
        LANE_A_DEMONSTRATION_BASELINE_ID,
      ],
      badge_label: 'Sitabuldi Volunteer',
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02',
      name: 'Priya Joshi (Volunteer)',
      email: 'priya.vol@sidepark.demo',
      role: 'VOLUNTEER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111105',
        '11111111-1111-4111-8111-111111111106',
      ],
      badge_label: 'Dharampeth Volunteer',
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03',
      name: 'Rohan Wankhede (Volunteer)',
      email: 'rohan.vol@sidepark.demo',
      role: 'VOLUNTEER',
      assigned_zone_ids: [
        '11111111-1111-4111-8111-111111111107',
        '11111111-1111-4111-8111-111111111108',
      ],
      badge_label: 'Sadar Volunteer',
    },
    {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      name: 'NMC Traffic Command (Demo Admin)',
      email: 'admin.nmc@sidepark.demo',
      role: 'ADMIN',
      assigned_zone_ids: [],
      badge_label: 'NMC / Traffic Admin',
    },
  ];

  const zoneAuthConfig: Record<
    string,
    {
      status: ParkingZone['authorization_status'];
      authority: string;
      date: string | null;
      ref: string | null;
      notes: string;
      deliveryAvailable: number;
    }
  > = {
    '11111111-1111-4111-8111-111111111101': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(7),
      ref: 'SIM-NMC-2027-01',
      notes: 'Simulated prototype approval. Coordinates are not a verified NMC bay.',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111102': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(7),
      ref: 'SIM-NMC-2027-02',
      notes: 'Simulated prototype approval with 30m Main Road setback.',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111103': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(7),
      ref: 'SIM-NMC-2027-03',
      notes: 'Includes 2 separate delivery-drop bays (15 min limit).',
      deliveryAvailable: 1,
    },
    '11111111-1111-4111-8111-111111111104': {
      status: 'PENDING',
      authority: 'Awaiting NMC Review (Simulated)',
      date: null,
      ref: null,
      notes: 'Pending authorization — must NOT be recommended to drivers until approved.',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111105': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(5),
      ref: 'SIM-NMC-2027-05',
      notes: 'Retains exact 20 2W + 7 4W capacity (distinct from Lane A baseline).',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111106': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(5),
      ref: 'SIM-NMC-2027-06',
      notes: 'Simulated residential micro-host schedule (11:00 AM–6:00 PM public).',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111107': {
      status: 'APPROVED',
      authority: 'Simulated Demo Record (Not Official NMC Order)',
      date: daysAgo(4),
      ref: 'SIM-NMC-2027-07',
      notes: 'Demonstrates stale report decay (>30 min -> UNKNOWN).',
      deliveryAvailable: 0,
    },
    '11111111-1111-4111-8111-111111111108': {
      status: 'TEMPORARILY_CLOSED',
      authority: 'Simulated Demo Record (Temporary Utility Work)',
      date: daysAgo(1),
      ref: 'SIM-NMC-2027-08',
      notes: 'Temporarily closed for simulated utility maintenance.',
      deliveryAvailable: 0,
    },
  };

  const zones: ParkingZone[] = [
    ...NAGPUR_GEOGRAPHIC_LANES.map((seed) => {
      const cfg = zoneAuthConfig[seed.id];
      return {
        ...seed,
        zone_kind: 'GEOGRAPHIC_LANE' as const,
        delivery_drop_available: cfg.deliveryAvailable,
        authorization_status: cfg.status,
        is_simulated_authorization: true,
        authorizing_authority: cfg.authority,
        authorization_date: cfg.date,
        reference_number: cfg.ref,
        authorization_notes: cfg.notes,
        last_modified_by: 'NMC Traffic Command (Demo Admin)',
        created_at: daysAgo(10),
        updated_at: daysAgo(1),
      };
    }),
    {
      id: LANE_A_DEMONSTRATION_BASELINE_ID,
      code: 'DEMO-LANE-A',
      name: 'Lane A — Sitabuldi Demonstration Baseline',
      cluster_id: 'sitabuldi',
      locality: 'Sitabuldi (Baseline Reference)',
      zone_kind: 'DEMONSTRATION_BASELINE',
      latitude: 21.1432,
      longitude: 79.0835,
      entry_latitude: null,
      entry_longitude: null,
      walking_distance_m: 50,
      capacity_2w: 20,
      capacity_4w: 0,
      total_capacity: 20,
      delivery_drop_bays: 0,
      delivery_drop_available: 0,
      delivery_window_minutes: null,
      is_p1_p2_aware: false,
      is_residential_micro_host: false,
      residential_start_hour: null,
      residential_end_hour: null,
      restrictions: [
        'Independent 20-space demonstration baseline (8 vacant / 12 occupied = 40% available). Distinct from Canal Road Connector Lane A.',
      ],
      operating_hours: 'Demonstration Baseline',
      authorization_status: 'APPROVED',
      is_simulated_authorization: true,
      authorizing_authority: 'SidePark Demonstration Baseline',
      authorization_date: daysAgo(10),
      reference_number: 'SIM-BASE-01',
      authorization_notes:
        'Mandatory initial volunteer baseline (20 total, 8 vacant, 12 occupied). Kept separate from geographic lanes.',
      last_modified_by: 'system',
      created_at: daysAgo(10),
      updated_at: minsAgo(4),
    },
  ];

  const policyRule: PolicyRuleConfig = {
    id: 'default',
    timezone: 'Asia/Kolkata',
    p1_p2_enabled: true,
    p1_p2_mode: 'AUTO_ODD_EVEN',
    p1_p2_description:
      'Simulated P1 (Odd date) / P2 (Even date) side-lane parity rule evaluated in Asia/Kolkata.',
    residential_zone_id: '11111111-1111-4111-8111-111111111106',
    residential_start_hour: 11,
    residential_end_hour: 18,
    residential_outside_status: 'RESIDENTS_ONLY',
    is_simulated_default: true,
    updated_by: 'NMC Traffic Command (Demo Admin)',
    updated_at: daysAgo(2),
  };

  const reports: AvailabilityReport[] = [
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
      zone_id: '11111111-1111-4111-8111-111111111101',
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
      reporter_name: 'Ankit Meshram (Volunteer Lead)',
      source_type: 'VOLUNTEER',
      reported_available_2w: 16,
      reported_available_4w: 4,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Clear entry near Variety Square; Rajaram Library Gate kept free.',
      channel: 'WEB',
      created_at: minsAgo(3),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
      zone_id: '11111111-1111-4111-8111-111111111101',
      reporter_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      reporter_name: 'Rameshrao Kulkarni (Tea Stall)',
      source_type: 'SHOPKEEPER',
      reported_available_2w: 15,
      reported_available_4w: 3,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Tea stall side clear, 2W bays moving steadily.',
      channel: 'WHATSAPP_SIM',
      created_at: minsAgo(6),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd03',
      zone_id: '11111111-1111-4111-8111-111111111102',
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
      reporter_name: 'Ankit Meshram (Volunteer Lead)',
      source_type: 'VOLUNTEER',
      reported_available_2w: 11,
      reported_available_4w: 5,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: '30m setback clear; 11 2W and 5 4W bays open.',
      channel: 'WEB',
      created_at: minsAgo(4),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd04',
      zone_id: '11111111-1111-4111-8111-111111111102',
      reporter_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      reporter_name: 'Rameshrao Kulkarni (Tea Stall)',
      source_type: 'SHOPKEEPER',
      reported_available_2w: 2,
      reported_available_4w: 1,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Delivery tempo unloading near bend; fewer spots left.',
      channel: 'WHATSAPP_SIM',
      created_at: minsAgo(2),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd05',
      zone_id: '11111111-1111-4111-8111-111111111103',
      reporter_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      reporter_name: 'Rameshrao Kulkarni (Tea Stall)',
      source_type: 'SHOPKEEPER',
      reported_available_2w: 3,
      reported_available_4w: 1,
      delivery_drop_available: 1,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Limited regular spots; 1 of 2 delivery-drop bays free.',
      channel: 'WEB',
      created_at: minsAgo(8),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd06',
      zone_id: '11111111-1111-4111-8111-111111111105',
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02',
      reporter_name: 'Priya Joshi (Volunteer)',
      source_type: 'VOLUNTEER',
      reported_available_2w: 0,
      reported_available_4w: 0,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Peak afternoon occupancy; Canal Road Connector Lane A currently full.',
      channel: 'WEB',
      created_at: minsAgo(5),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd07',
      zone_id: '11111111-1111-4111-8111-111111111106',
      reporter_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
      reporter_name: 'Sunita Deshmukh (Stationers)',
      source_type: 'SHOPKEEPER',
      reported_available_2w: 8,
      reported_available_4w: 5,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Residential micro-host open within permitted window.',
      channel: 'WEB',
      created_at: minsAgo(7),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd08',
      zone_id: '11111111-1111-4111-8111-111111111107',
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03',
      reporter_name: 'Rohan Wankhede (Volunteer)',
      source_type: 'VOLUNTEER',
      reported_available_2w: 10,
      reported_available_4w: 4,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Midday count (now stale > 45 min).',
      channel: 'WEB',
      created_at: minsAgo(48),
    },
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddd09',
      zone_id: LANE_A_DEMONSTRATION_BASELINE_ID,
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
      reporter_name: 'Ankit Meshram (Volunteer Lead)',
      source_type: 'VOLUNTEER',
      reported_available_2w: 8,
      reported_available_4w: 0,
      delivery_drop_available: null,
      is_obstruction: false,
      is_unauthorized_parking: false,
      note: 'Mandatory Lane A Sitabuldi Demonstration Baseline: 8 vacant out of 20 (12 occupied, 40%).',
      channel: 'WEB',
      created_at: minsAgo(4),
    },
  ];

  const feedbacks: UserFeedback[] = [
    {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',
      zone_id: '11111111-1111-4111-8111-111111111101',
      feedback_type: 'ACCURATE',
      vehicle_type: '2W',
      comment: 'Found space near the corner shop within 2 minutes.',
      client_fingerprint: 'seed-driver-01',
      created_at: minsAgo(12),
    },
    {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02',
      zone_id: '11111111-1111-4111-8111-111111111102',
      feedback_type: 'FEWER_SPACES',
      vehicle_type: '4W',
      comment: 'Delivery van blocking two bays temporarily.',
      client_fingerprint: 'seed-driver-02',
      created_at: minsAgo(3),
    },
  ];

  const incidents: ParkingIncident[] = [
    {
      id: 'ffffffff-ffff-4fff-8fff-ffffffffff01',
      zone_id: '11111111-1111-4111-8111-111111111102',
      reporter_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      reporter_name: 'Rameshrao Kulkarni (Tea Stall)',
      incident_type: 'CONFLICT_FLAG',
      severity: 'MEDIUM',
      description:
        'Volunteer reported 11 2W / 5 4W while Shopkeeper reported 2 2W / 1 4W on Modi Lane No. 2.',
      status: 'OPEN',
      resolved_by: null,
      resolved_at: null,
      created_at: minsAgo(2),
    },
    {
      id: 'ffffffff-ffff-4fff-8fff-ffffffffff02',
      zone_id: '11111111-1111-4111-8111-111111111108',
      reporter_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03',
      reporter_name: 'Rohan Wankhede (Volunteer)',
      incident_type: 'TEMPORARY_CLOSURE',
      severity: 'HIGH',
      description: 'Simulated utility trenching along Liberty Cinema side approach.',
      status: 'OPEN',
      resolved_by: null,
      resolved_at: null,
      created_at: hoursAgo(24),
    },
  ];

  const passes: ParkingPass[] = [
    {
      id: '99999999-9999-4999-8999-999999999901',
      pass_code: 'SP-STB-1042',
      zone_id: '11111111-1111-4111-8111-111111111101',
      zone_name: 'Modi Lane No. 1',
      cluster_id: 'sitabuldi',
      vehicle_type: '4W',
      vehicle_number: 'MH-31-AB-1234',
      duration_hours: 2,
      status: 'ACTIVE',
      issued_at: minsAgo(20),
      expires_at: new Date(now.getTime() + 100 * 60000).toISOString(),
      is_demonstration: true,
      legal_notice:
        'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.',
    },
    {
      id: '99999999-9999-4999-8999-999999999902',
      pass_code: 'SP-DHP-0911',
      zone_id: '11111111-1111-4111-8111-111111111106',
      zone_name: 'West High Court Cross Lane 2',
      cluster_id: 'dharampeth',
      vehicle_type: '2W',
      vehicle_number: 'MH-31-CD-4821',
      duration_hours: 1,
      status: 'EXPIRED',
      issued_at: hoursAgo(3),
      expires_at: hoursAgo(2),
      is_demonstration: true,
      legal_notice:
        'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.',
    },
  ];

  const stewardLogs: StewardLog[] = [
    {
      id: '77777777-7777-4777-8777-777777777701',
      zone_id: '11111111-1111-4111-8111-111111111101',
      actor_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      actor_name: 'Rameshrao Kulkarni (Tea Stall)',
      action: 'COUNT_UPDATED',
      detail: 'Reported 15 2W / 3 4W vacant via WhatsApp Simulator.',
      channel: 'WHATSAPP_SIM',
      created_at: minsAgo(6),
    },
    {
      id: '77777777-7777-4777-8777-777777777702',
      zone_id: '11111111-1111-4111-8111-111111111103',
      actor_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      actor_name: 'Rameshrao Kulkarni (Tea Stall)',
      action: 'DELIVERY_DROP_UPDATED',
      detail: 'Updated 15-min delivery-drop bays: 1 of 2 open.',
      channel: 'WEB',
      created_at: minsAgo(8),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: '66666666-6666-4666-8666-666666666601',
      actor_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      actor_name: 'NMC Traffic Command (Demo Admin)',
      actor_role: 'ADMIN',
      action: 'SEED_INITIALIZED',
      entity_type: 'system',
      entity_id: 'nagpur-seed',
      details: {
        note: 'Deterministic Nagpur seed initialized with simulated authorizations and Lane A baseline (8/20).',
      },
      created_at: minsAgo(15),
    },
  ];

  const qrCodes: JunctionQRCode[] = [
    {
      id: '55555555-5555-4555-8555-555555555501',
      cluster_id: 'sitabuldi',
      zone_id: '11111111-1111-4111-8111-111111111101',
      junction_label: 'Variety Square North Corner',
      deep_link_path: '/find?junction=11111111-1111-4111-8111-111111111101&zone=Sitabuldi',
      created_by: 'NMC Traffic Command (Demo Admin)',
      created_at: daysAgo(3),
    },
    {
      id: '55555555-5555-4555-8555-555555555502',
      cluster_id: 'dharampeth',
      zone_id: '11111111-1111-4111-8111-111111111105',
      junction_label: 'Shankar Nagar Entry',
      deep_link_path: '/find?junction=11111111-1111-4111-8111-111111111105&zone=Dharampeth',
      created_by: 'NMC Traffic Command (Demo Admin)',
      created_at: daysAgo(2),
    },
  ];

  const snapshots: Record<string, AvailabilitySnapshot> = {};
  for (const zone of zones) {
    snapshots[zone.id] = computeZoneSnapshot(zone, reports, feedbacks, passes, policyRule, now);
  }

  return {
    profiles,
    zones,
    reports,
    feedbacks,
    incidents,
    passes,
    stewardLogs,
    auditLogs,
    policyRule,
    qrCodes,
    snapshots,
  };
}

