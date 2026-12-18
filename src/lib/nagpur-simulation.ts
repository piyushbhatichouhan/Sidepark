import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';

export type TrafficScenario = 'LIVE' | 'MORNING' | 'AFTERNOON' | 'EVENING_PEAK' | 'WEEKEND';

export interface DcrNormEntry {
  srNo: string;
  occupancy: string;
  unit: string;
  congested: { car: number; scooter: number; cycle: number };
  nonCongested: { car: number; scooter: number; cycle: number };
}

/**
 * Exact norms from NIT Draft Development Control Regulations for the Nagpur Metropolitan Area 2015
 * Table No-7: Off Street Parking Norms (Pages 54-58).
 */
export const NAGPUR_DCR_TABLE_7_NORMS: DcrNormEntry[] = [
  {
    srNo: '10',
    occupancy: 'Mercantile (Markets, Shops, Commercial)',
    unit: 'per 100 sq.m carpet area',
    congested: { car: 1, scooter: 2, cycle: 2 },
    nonCongested: { car: 2, scooter: 4, cycle: 2 },
  },
  {
    srNo: '6',
    occupancy: 'Shopping Areas & Cultural Halls',
    unit: 'per 100 sq.m BUA',
    congested: { car: 1, scooter: 4, cycle: 4 },
    nonCongested: { car: 2, scooter: 8, cycle: 1 },
  },
  {
    srNo: '3',
    occupancy: 'Restaurants & Eating Places',
    unit: 'per 25 sq.m BUA',
    congested: { car: 0, scooter: 1, cycle: 1 },
    nonCongested: { car: 1, scooter: 2, cycle: 0.5 },
  },
  {
    srNo: '9',
    occupancy: 'Office / Business / IT Establishments',
    unit: 'per 100 sq.m carpet area',
    congested: { car: 1, scooter: 3, cycle: 3 },
    nonCongested: { car: 3, scooter: 4, cycle: 4 },
  },
  {
    srNo: '4',
    occupancy: 'Hospital & Medical Institutions',
    unit: 'per 20 beds or 150 sq.m BUA',
    congested: { car: 2, scooter: 2, cycle: 2 },
    nonCongested: { car: 3, scooter: 4, cycle: 4 },
  },
];

interface AreaTrafficProfile {
  clusterId: ClusterSlug;
  name: string;
  zoneType: 'Congested Area' | 'Non-Congested Transition';
  dominantNormSr: string;
  dominantLandUse: string;
  estimatedCommercialUnits: number; // in 100 sq.m units
  baseVehicles: { twoWheeler: number; fourWheeler: number; cycle: number };
  kerbObstructionPct: number;
}

const AREA_PROFILES: Record<ClusterSlug, AreaTrafficProfile> = {
  sitabuldi: {
    clusterId: 'sitabuldi',
    name: 'Sitabuldi',
    zoneType: 'Congested Area',
    dominantNormSr: 'Sr. 6 & 10',
    dominantLandUse: 'Retail Markets & Shopping',
    estimatedCommercialUnits: 42,
    baseVehicles: { twoWheeler: 168, fourWheeler: 46, cycle: 38 },
    kerbObstructionPct: 68,
  },
  dharampeth: {
    clusterId: 'dharampeth',
    name: 'Dharampeth',
    zoneType: 'Non-Congested Transition',
    dominantNormSr: 'Sr. 3 & 9',
    dominantLandUse: 'Cafes, Clinics & Offices',
    estimatedCommercialUnits: 28,
    baseVehicles: { twoWheeler: 104, fourWheeler: 39, cycle: 22 },
    kerbObstructionPct: 48,
  },
  sadar: {
    clusterId: 'sadar',
    name: 'Sadar',
    zoneType: 'Congested Area',
    dominantNormSr: 'Sr. 9 & 10',
    dominantLandUse: 'Commercial & Offices',
    estimatedCommercialUnits: 34,
    baseVehicles: { twoWheeler: 122, fourWheeler: 44, cycle: 26 },
    kerbObstructionPct: 54,
  },
  itwari: {
    clusterId: 'itwari',
    name: 'Itwari',
    zoneType: 'Congested Area',
    dominantNormSr: 'Sr. 10 & 11',
    dominantLandUse: 'Wholesale & Sarafa Bazaar',
    estimatedCommercialUnits: 48,
    baseVehicles: { twoWheeler: 194, fourWheeler: 24, cycle: 64 },
    kerbObstructionPct: 76,
  },
};

const SCENARIO_MULTIPLIER: Record<
  TrafficScenario,
  { label: string; timeLabel: string; factor2w: number; factor4w: number; factorCycle: number; openRatio: number }
> = {
  LIVE: {
    label: 'Live',
    timeLabel: 'Now',
    factor2w: 1.0,
    factor4w: 1.0,
    factorCycle: 1.0,
    openRatio: 1.0,
  },
  MORNING: {
    label: 'Morning',
    timeLabel: '10:00 AM',
    factor2w: 0.62,
    factor4w: 0.58,
    factorCycle: 0.78,
    openRatio: 0.78,
  },
  AFTERNOON: {
    label: 'Afternoon',
    timeLabel: '2:00 PM',
    factor2w: 0.84,
    factor4w: 0.8,
    factorCycle: 0.9,
    openRatio: 0.54,
  },
  EVENING_PEAK: {
    label: 'Evening Peak',
    timeLabel: '7:00 PM',
    factor2w: 1.18,
    factor4w: 1.15,
    factorCycle: 1.05,
    openRatio: 0.28,
  },
  WEEKEND: {
    label: 'Weekend',
    timeLabel: '6:30 PM',
    factor2w: 1.28,
    factor4w: 1.25,
    factorCycle: 1.1,
    openRatio: 0.18,
  },
};

export const TRAFFIC_SCENARIOS = (
  ['LIVE', 'MORNING', 'AFTERNOON', 'EVENING_PEAK', 'WEEKEND'] as TrafficScenario[]
).map((id) => ({
  id,
  label: SCENARIO_MULTIPLIER[id].label,
  timeLabel: SCENARIO_MULTIPLIER[id].timeLabel,
}));

export interface AreaSimulationSnapshot {
  clusterId: ClusterSlug;
  name: string;
  zoneType: 'Congested Area' | 'Non-Congested Transition';
  dominantNormSr: string;
  dominantLandUse: string;
  twoWheelers: number;
  fourWheelers: number;
  cycles: number;
  totalVehicles: number;
  dcrRequired2w: number;
  dcrRequired4w: number;
  dcrRequiredTotal: number;
  sideLaneCapacity: number;
  congestionIndex: number;
  hourlyTrend: Array<{
    hour: string;
    twoWheelers: number;
    fourWheelers: number;
    sideLaneCap: number;
  }>;
}

export function getAreaSimulation(
  clusterId: ClusterSlug,
  scenario: TrafficScenario,
  sideLaneCapacity: number
): AreaSimulationSnapshot {
  const profile = AREA_PROFILES[clusterId];
  const mult = SCENARIO_MULTIPLIER[scenario];

  const twoWheelers = Math.round(profile.baseVehicles.twoWheeler * mult.factor2w);
  const fourWheelers = Math.round(profile.baseVehicles.fourWheeler * mult.factor4w);
  const cycles = Math.round(profile.baseVehicles.cycle * mult.factorCycle);
  const totalVehicles = twoWheelers + fourWheelers + cycles;

  // Compute NIT DCR 2015 Table-7 off-street requirement proxy for the area's commercial BUA
  const norm =
    clusterId === 'sitabuldi'
      ? NAGPUR_DCR_TABLE_7_NORMS[1] // Shopping Sr. 6
      : clusterId === 'dharampeth'
        ? NAGPUR_DCR_TABLE_7_NORMS[3] // Office/Commercial Sr. 9
        : NAGPUR_DCR_TABLE_7_NORMS[0]; // Mercantile Sr. 10

  const rates =
    profile.zoneType === 'Congested Area' ? norm.congested : norm.nonCongested;
  const dcrRequired2w = Math.round(profile.estimatedCommercialUnits * rates.scooter * 0.55);
  const dcrRequired4w = Math.round(profile.estimatedCommercialUnits * rates.car * 0.55);
  const dcrRequiredTotal = dcrRequired2w + dcrRequired4w;

  const pressureRatio =
    sideLaneCapacity > 0 ? Math.min(98, Math.round((totalVehicles / (sideLaneCapacity * 4.2)) * 100)) : 80;

  const hourlyCurve = [
    { hour: '9a', w: 0.45 },
    { hour: '11a', w: 0.72 },
    { hour: '1p', w: 0.85 },
    { hour: '3p', w: 0.78 },
    { hour: '5p', w: 0.96 },
    { hour: '7p', w: 1.18 },
    { hour: '9p', w: 0.92 },
  ];

  const scenarioBoost = scenario === 'WEEKEND' ? 1.08 : scenario === 'MORNING' ? 0.85 : 1;

  return {
    clusterId,
    name: profile.name,
    zoneType: profile.zoneType,
    dominantNormSr: profile.dominantNormSr,
    dominantLandUse: profile.dominantLandUse,
    twoWheelers,
    fourWheelers,
    cycles,
    totalVehicles,
    dcrRequired2w,
    dcrRequired4w,
    dcrRequiredTotal,
    sideLaneCapacity,
    congestionIndex: pressureRatio,
    hourlyTrend: hourlyCurve.map((pt) => ({
      hour: pt.hour,
      twoWheelers: Math.round(profile.baseVehicles.twoWheeler * pt.w * scenarioBoost),
      fourWheelers: Math.round(profile.baseVehicles.fourWheeler * pt.w * scenarioBoost),
      sideLaneCap: sideLaneCapacity,
    })),
  };
}

export function getAllAreasComparison(
  scenario: TrafficScenario,
  zones: ZoneWithAvailability[]
): Array<{
  clusterId: ClusterSlug;
  area: string;
  twoWheelers: number;
  fourWheelers: number;
  openSlots: number;
}> {
  const clusters: ClusterSlug[] = ['sitabuldi', 'dharampeth', 'sadar', 'itwari'];
  return clusters.map((cid) => {
    const areaZones = zones.filter(
      (z) => z.cluster_id === cid && z.zone_kind === 'GEOGRAPHIC_LANE' && z.authorization_status === 'APPROVED'
    );
    const cap = areaZones.reduce((s, z) => s + z.total_capacity, 0) || 40;
    const openSlots = areaZones.reduce(
      (s, z) => s + (z.snapshot.availability_state === 'UNKNOWN' ? 0 : z.snapshot.claimable_2w + z.snapshot.claimable_4w),
      0
    );
    const sim = getAreaSimulation(cid, scenario, cap);
    return {
      clusterId: cid,
      area: sim.name,
      twoWheelers: sim.twoWheelers,
      fourWheelers: sim.fourWheelers,
      openSlots,
    };
  });
}

export function applyTrafficScenarioToZones(
  zones: ZoneWithAvailability[],
  scenario: TrafficScenario
): ZoneWithAvailability[] {
  if (scenario === 'LIVE') return zones;

  const mult = SCENARIO_MULTIPLIER[scenario];

  return zones.map((zone, idx) => {
    if (zone.zone_kind !== 'GEOGRAPHIC_LANE' || zone.authorization_status !== 'APPROVED') {
      return zone;
    }

    // Deterministic per-lane variance so lanes in Sitabuldi, Dharampeth, Sadar, Itwari
    // show realistic mixed availability (some open, some limited, some full)
    const laneBias = ((idx % 3) - 1) * 0.14;
    const effectiveOpenRatio = Math.max(0.05, Math.min(0.92, mult.openRatio + laneBias));

    const open2w = Math.max(0, Math.min(zone.capacity_2w, Math.round(zone.capacity_2w * effectiveOpenRatio)));
    const open4w = Math.max(0, Math.min(zone.capacity_4w, Math.round(zone.capacity_4w * effectiveOpenRatio)));
    const totalOpen = open2w + open4w;
    const totalCap = Math.max(1, zone.total_capacity);
    const ratio = totalOpen / totalCap;

    const availability_state: ZoneWithAvailability['snapshot']['availability_state'] =
      totalOpen === 0 ? 'FULL' : ratio <= 0.28 ? 'LIMITED' : 'AVAILABLE';

    return {
      ...zone,
      snapshot: {
        ...zone.snapshot,
        estimated_available_2w: open2w,
        estimated_available_4w: open4w,
        claimable_2w: open2w,
        claimable_4w: open4w,
        availability_state,
      },
    };
  });
}

/**
 * Simulated Itwari (4th Nagpur cluster) lanes used when the connected DB only holds the 3 initial clusters.
 */
export function buildItwariFallbackZones(nowIso: string = new Date().toISOString()): ZoneWithAvailability[] {
  const sarafaId = '11111111-1111-4111-8111-111111111109';
  const bhandaraId = '11111111-1111-4111-8111-111111111110';

  return [
    {
      id: sarafaId,
      code: 'ITW-SARAFA-1',
      name: 'Sarafa Galli Side Pocket',
      cluster_id: 'itwari',
      locality: 'Itwari (Shahid Chowk)',
      zone_kind: 'GEOGRAPHIC_LANE',
      latitude: 21.1520,
      longitude: 79.1066,
      entry_latitude: null,
      entry_longitude: null,
      walking_distance_m: 55,
      capacity_2w: 24,
      capacity_4w: 3,
      total_capacity: 27,
      delivery_drop_bays: 2,
      delivery_drop_available: 1,
      delivery_window_minutes: 15,
      is_p1_p2_aware: true,
      is_residential_micro_host: false,
      residential_start_hour: null,
      residential_end_hour: null,
      restrictions: ['Congested Area (NIT DCR Sr. 10) · Two-wheeler priority pocket'],
      operating_hours: '09:00 AM – 09:30 PM (Simulated)',
      authorization_status: 'APPROVED',
      is_simulated_authorization: true,
      authorizing_authority: 'Simulated Demo Record (Not Official NMC Order)',
      authorization_date: nowIso,
      reference_number: 'SIM-NMC-ITW-01',
      authorization_notes: 'Simulated Itwari wholesale market side-lane pocket.',
      last_modified_by: 'Simulation Engine',
      created_at: nowIso,
      updated_at: nowIso,
      google_maps_url: 'https://www.google.com/maps/dir/?api=1&destination=21.1520,79.1066',
      snapshot: {
        zone_id: sarafaId,
        estimated_available_2w: 17,
        estimated_available_4w: 2,
        claimable_2w: 17,
        claimable_4w: 2,
        active_passes_2w: 0,
        active_passes_4w: 0,
        availability_state: 'AVAILABLE',
        freshness_category: 'VERY_FRESH',
        confidence_score: 91,
        confidence_label: 'HIGH',
        conflict_flag: false,
        conflict_summary: null,
        obstruction_reported: false,
        obstruction_note: null,
        last_verified_at: nowIso,
        source_breakdown: [
          {
            report_id: 'sim-itw-rep-1',
            source_type: 'SHOPKEEPER',
            reporter_name: 'Harish Jewellers (Itwari Steward)',
            reported_available_2w: 17,
            reported_available_4w: 2,
            source_weight: 0.85,
            freshness_factor: 1.0,
            effective_weight: 0.85,
            freshness_category: 'VERY_FRESH',
            created_at: nowIso,
            note: null,
          },
        ],
        policy_status: {
          is_permitted_now: true,
          effective_status: 'OPEN',
          p1_p2_active_rule: 'NONE',
          message: 'Open for 2W & compact 4W',
          is_simulated_policy: true,
        },
        updated_at: nowIso,
      },
    },
    {
      id: bhandaraId,
      code: 'ITW-BHN-2',
      name: 'Bhandara Road Market Lane',
      cluster_id: 'itwari',
      locality: 'Itwari (Bhandara Rd)',
      zone_kind: 'GEOGRAPHIC_LANE',
      latitude: 21.1508,
      longitude: 79.1053,
      entry_latitude: null,
      entry_longitude: null,
      walking_distance_m: 85,
      capacity_2w: 18,
      capacity_4w: 5,
      total_capacity: 23,
      delivery_drop_bays: 0,
      delivery_drop_available: 0,
      delivery_window_minutes: null,
      is_p1_p2_aware: true,
      is_residential_micro_host: false,
      residential_start_hour: null,
      residential_end_hour: null,
      restrictions: ['Loading/unloading clearway after 8 PM'],
      operating_hours: '09:00 AM – 09:00 PM (Simulated)',
      authorization_status: 'APPROVED',
      is_simulated_authorization: true,
      authorizing_authority: 'Simulated Demo Record (Not Official NMC Order)',
      authorization_date: nowIso,
      reference_number: 'SIM-NMC-ITW-02',
      authorization_notes: 'Simulated Itwari market lane.',
      last_modified_by: 'Simulation Engine',
      created_at: nowIso,
      updated_at: nowIso,
      google_maps_url: 'https://www.google.com/maps/dir/?api=1&destination=21.1508,79.1053',
      snapshot: {
        zone_id: bhandaraId,
        estimated_available_2w: 5,
        estimated_available_4w: 1,
        claimable_2w: 5,
        claimable_4w: 1,
        active_passes_2w: 0,
        active_passes_4w: 0,
        availability_state: 'LIMITED',
        freshness_category: 'FRESH',
        confidence_score: 84,
        confidence_label: 'HIGH',
        conflict_flag: false,
        conflict_summary: null,
        obstruction_reported: false,
        obstruction_note: null,
        last_verified_at: nowIso,
        source_breakdown: [
          {
            report_id: 'sim-itw-rep-2',
            source_type: 'VOLUNTEER',
            reporter_name: 'Nitin Deshpande (Itwari Volunteer)',
            reported_available_2w: 5,
            reported_available_4w: 1,
            source_weight: 1.0,
            freshness_factor: 0.95,
            effective_weight: 0.95,
            freshness_category: 'FRESH',
            created_at: nowIso,
            note: null,
          },
        ],
        policy_status: {
          is_permitted_now: true,
          effective_status: 'OPEN',
          p1_p2_active_rule: 'NONE',
          message: 'Limited capacity remaining',
          is_simulated_policy: true,
        },
        updated_at: nowIso,
      },
    },
  ];
}
