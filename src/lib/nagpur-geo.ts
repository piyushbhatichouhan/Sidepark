import type { ClusterMeta, ClusterSlug, ExclusionZoneMeta, ParkingZone } from '@/types/sidepark';

/**
 * Central Nagpur geographical seed dataset.
 * IMPORTANT: All 8 lane coordinates, cluster centers, walking distances,
 * capacities, and restrictions are preserved verbatim from the specification.
 * These are prototype seed coordinates — NOT verified legal NMC parking bays.
 */

export const NAGPUR_CLUSTERS: Record<ClusterSlug, ClusterMeta> = {
  sitabuldi: {
    id: 'sitabuldi',
    name: 'Sitabuldi',
    landmark: 'Variety Square / Sitabuldi Main Road',
    latitude: 21.1432,
    longitude: 79.0835,
    metroBufferNote: 'Sitabuldi Metro Interchange buffer (illustrative boundary)',
  },
  dharampeth: {
    id: 'dharampeth',
    name: 'Dharampeth',
    landmark: 'Shankar Nagar Square to Laxmi Bhuvan Square',
    latitude: 21.1415,
    longitude: 79.0628,
    metroBufferNote: 'Shankar Nagar / Subhash Nagar Metro feeder corridor (illustrative)',
  },
  sadar: {
    id: 'sadar',
    name: 'Sadar',
    landmark: 'Residency Road / Mount Road',
    latitude: 21.1588,
    longitude: 79.0772,
    metroBufferNote: 'Sadar Residency Road commercial junction buffer (illustrative)',
  },
  itwari: {
    id: 'itwari',
    name: 'Itwari',
    landmark: 'Shahid Chowk / Sarafa Bazaar',
    latitude: 21.1515,
    longitude: 79.1060,
    metroBufferNote: 'Itwari Wholesale & Heritage Market congested-area buffer (illustrative)',
  },
};

export interface GeographicLaneSeed {
  id: string;
  code: string;
  name: string;
  cluster_id: ClusterSlug;
  locality: string;
  latitude: number;
  longitude: number;
  entry_latitude: number | null;
  entry_longitude: number | null;
  walking_distance_m: number;
  capacity_2w: number;
  capacity_4w: number;
  total_capacity: number;
  delivery_drop_bays: number;
  delivery_window_minutes: number | null;
  is_p1_p2_aware: boolean;
  is_residential_micro_host: boolean;
  residential_start_hour: number | null;
  residential_end_hour: number | null;
  restrictions: string[];
  operating_hours: string;
}

export const NAGPUR_GEOGRAPHIC_LANES: GeographicLaneSeed[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    code: 'STB-MODI-1',
    name: 'Modi Lane No. 1',
    cluster_id: 'sitabuldi',
    locality: 'Sitabuldi (Variety Square)',
    latitude: 21.1438,
    longitude: 79.0841,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 45,
    capacity_2w: 22,
    capacity_4w: 4,
    total_capacity: 26,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['Exclude Rajaram Library Gate (explicit no-parking exclusion area)'],
    operating_hours: '08:00 AM – 10:00 PM (Simulated)',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    code: 'STB-MODI-2',
    name: 'Modi Lane No. 2',
    cluster_id: 'sitabuldi',
    locality: 'Sitabuldi (Variety Square)',
    latitude: 21.1444,
    longitude: 79.0846,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 70,
    capacity_2w: 18,
    capacity_4w: 8,
    total_capacity: 26,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['30-metre buffer from Main Road'],
    operating_hours: '08:00 AM – 10:00 PM (Simulated)',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    code: 'STB-MODI-3',
    name: 'Modi Lane No. 3',
    cluster_id: 'sitabuldi',
    locality: 'Sitabuldi (Variety Square)',
    latitude: 21.1450,
    longitude: 79.0851,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 95,
    capacity_2w: 14,
    capacity_4w: 10,
    total_capacity: 24,
    delivery_drop_bays: 2,
    delivery_window_minutes: 15,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: [
      'First 15 minutes / designated delivery-drop zone separately represented (not counted as ordinary capacity)',
    ],
    operating_hours: '08:00 AM – 10:00 PM (Simulated)',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    code: 'STB-TEMPLE',
    name: 'Temple Bazar Side Pocket',
    cluster_id: 'sitabuldi',
    locality: 'Sitabuldi (Temple Bazar)',
    latitude: 21.1424,
    longitude: 79.0849,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 110,
    capacity_2w: 25,
    capacity_4w: 6,
    total_capacity: 31,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['Pending municipal review before driver recommendation'],
    operating_hours: 'Pending Authorization',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    code: 'DHP-CANAL-A',
    name: 'Canal Road Connector Lane A',
    cluster_id: 'dharampeth',
    locality: 'Dharampeth (Shankar Nagar – Laxmi Bhuvan)',
    latitude: 21.1419,
    longitude: 79.0634,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 55,
    capacity_2w: 20,
    capacity_4w: 7,
    total_capacity: 27,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: true,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['P1/P2 rule aware (configurable via NMC Admin)'],
    operating_hours: '09:00 AM – 09:30 PM (P1/P2 Simulated)',
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    code: 'DHP-WHC-2',
    name: 'West High Court Cross Lane 2',
    cluster_id: 'dharampeth',
    locality: 'Dharampeth (West High Court)',
    latitude: 21.1408,
    longitude: 79.0619,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 80,
    capacity_2w: 12,
    capacity_4w: 9,
    total_capacity: 21,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: true,
    residential_start_hour: 11,
    residential_end_hour: 18,
    restrictions: [
      'Residential Micro-Host: 11:00 AM – 6:00 PM demonstration window; switches to RESIDENTS_ONLY outside window (Simulated policy)',
    ],
    operating_hours: '11:00 AM – 06:00 PM Public / Else Residents Only',
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    code: 'SDR-MOUNT-1',
    name: 'Mount Road Back-Lane Pocket',
    cluster_id: 'sadar',
    locality: 'Sadar (Residency / Mount Road)',
    latitude: 21.1593,
    longitude: 79.0779,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 60,
    capacity_2w: 16,
    capacity_4w: 8,
    total_capacity: 24,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['Back-lane access via Mount Road service turn'],
    operating_hours: '09:00 AM – 10:00 PM (Simulated)',
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    code: 'SDR-LIBERTY',
    name: 'Liberty Cinema Side Approach',
    cluster_id: 'sadar',
    locality: 'Sadar (Liberty Cinema)',
    latitude: 21.1579,
    longitude: 79.0764,
    entry_latitude: null,
    entry_longitude: null,
    walking_distance_m: 85,
    capacity_2w: 24,
    capacity_4w: 6,
    total_capacity: 30,
    delivery_drop_bays: 0,
    delivery_window_minutes: null,
    is_p1_p2_aware: false,
    is_residential_micro_host: false,
    residential_start_hour: null,
    residential_end_hour: null,
    restrictions: ['Evening cinema rush advisory'],
    operating_hours: '09:00 AM – 11:00 PM (Simulated)',
  },
];

/**
 * Mandatory Independent Demonstration Baseline (Section 4).
 * Kept strictly distinct from Canal Road Connector Lane A (20 2W / 7 4W).
 */
export const LANE_A_DEMONSTRATION_BASELINE_ID = '11111111-1111-4111-8111-111111111199';

/**
 * Illustrative exclusion, buffer, and delivery-drop overlays.
 * Note: Rajaram Library Gate exact surveyed property bounds are not supplied;
 * geometry below is explicitly flagged as illustrative & configurable for future survey data.
 */
export const NAGPUR_EXCLUSION_ZONES: ExclusionZoneMeta[] = [
  {
    id: 'excl-rajaram-gate',
    label: 'Rajaram Library Gate Exclusion (Illustrative)',
    type: 'GATE_EXCLUSION',
    description: 'Explicit no-parking exclusion buffer adjacent to Modi Lane No. 1.',
    isIllustrative: true,
    configurableNote:
      'Configurable placeholder buffer — exact gate coordinates must be confirmed by NMC survey.',
    coordinates: [
      [79.08392, 21.14368],
      [79.08408, 21.14368],
      [79.08408, 21.14382],
      [79.08392, 21.14382],
      [79.08392, 21.14368],
    ],
  },
  {
    id: 'excl-modi2-buffer',
    label: '30m Main Road Buffer — Modi Lane No. 2 (Illustrative)',
    type: 'MAIN_ROAD_BUFFER',
    description: '30-metre junction clearance zone from Sitabuldi Main Road.',
    isIllustrative: true,
    configurableNote: 'Illustrative junction setback overlay.',
    coordinates: [
      [79.08432, 21.14428],
      [79.08452, 21.14428],
      [79.08452, 21.14445],
      [79.08432, 21.14445],
      [79.08432, 21.14428],
    ],
  },
  {
    id: 'excl-modi3-delivery',
    label: 'Modi Lane No. 3 — 15-Min Delivery-Drop Zone (Illustrative)',
    type: 'DELIVERY_DROP',
    description: 'Separately tracked commercial drop-off pocket (2 bays, excluded from general capacity).',
    isIllustrative: true,
    configurableNote: 'Illustrative sub-zone marker.',
    coordinates: [
      [79.08495, 21.14492],
      [79.08515, 21.14492],
      [79.08515, 21.14508],
      [79.08495, 21.14508],
      [79.08495, 21.14492],
    ],
  },
  {
    id: 'excl-sitabuldi-metro',
    label: 'Variety Square / Metro Interchange Buffer (Illustrative)',
    type: 'METRO_JUNCTION_BUFFER',
    description: 'High-pedestrian junction no-kerb-parking zone around Variety Square.',
    isIllustrative: true,
    configurableNote: 'Illustrative junction buffer around 21.1432, 79.0835.',
    coordinates: [
      [79.08325, 21.1430],
      [79.08375, 21.1430],
      [79.08375, 21.1434],
      [79.08325, 21.1434],
      [79.08325, 21.1430],
    ],
  },
];

export function buildGoogleMapsDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/**
 * Generates an illustrative visual corridor polygon around a lane's exact coordinate.
 * Explicitly labeled illustrative — NOT a surveyed cadastral boundary.
 */
export function buildIllustrativeLaneCorridor(
  lat: number,
  lng: number,
  offsetDeg = 0.00018
): [number, number][] {
  return [
    [lng - offsetDeg, lat - offsetDeg * 0.45],
    [lng + offsetDeg, lat - offsetDeg * 0.45],
    [lng + offsetDeg, lat + offsetDeg * 0.45],
    [lng - offsetDeg, lat + offsetDeg * 0.45],
    [lng - offsetDeg, lat - offsetDeg * 0.45],
  ];
}

/**
 * Generates an illustrative walking line from the cluster center to the exact lane coordinate.
 * Labeled illustrative; never claimed to be a surveyed footpath.
 */
export function buildIllustrativeWalkingGeoJSON(zones: ParkingZone[]) {
  return {
    type: 'FeatureCollection' as const,
    features: zones
      .filter((z) => z.zone_kind === 'GEOGRAPHIC_LANE')
      .map((zone) => {
        const cluster = NAGPUR_CLUSTERS[zone.cluster_id];
        return {
          type: 'Feature' as const,
          properties: {
            zone_id: zone.id,
            name: zone.name,
            walking_distance_m: zone.walking_distance_m,
            is_illustrative: true,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: [
              [cluster.longitude, cluster.latitude],
              [zone.longitude, zone.latitude],
            ],
          },
        };
      }),
  };
}

/**
 * Generates illustrative urban massing blocks near the 3 clusters for MapLibre 3D extrusion.
 * Explicitly labeled as contextual 3D visual blocks, not surveyed building footprints.
 */
export function buildIllustrative3DBuildingsGeoJSON() {
  const blocks: Array<{ lng: number; lat: number; w: number; h: number; height: number }> = [
    // Sitabuldi context blocks
    { lng: 79.0829, lat: 21.1436, w: 0.0004, h: 0.0003, height: 18 },
    { lng: 79.0837, lat: 21.1442, w: 0.0003, h: 0.00035, height: 22 },
    { lng: 79.0844, lat: 21.1432, w: 0.00035, h: 0.0003, height: 15 },
    { lng: 79.0853, lat: 21.1446, w: 0.0003, h: 0.00035, height: 16 },
    { lng: 79.0845, lat: 21.1421, w: 0.00035, h: 0.00025, height: 14 },
    // Dharampeth context blocks
    { lng: 79.0623, lat: 21.1419, w: 0.00035, h: 0.0003, height: 16 },
    { lng: 79.0637, lat: 21.1413, w: 0.0003, h: 0.0003, height: 14 },
    { lng: 79.0615, lat: 21.1404, w: 0.0003, h: 0.00028, height: 12 },
    // Sadar context blocks
    { lng: 79.0766, lat: 21.1591, w: 0.00035, h: 0.0003, height: 19 },
    { lng: 79.0782, lat: 21.1586, w: 0.0003, h: 0.00032, height: 17 },
    { lng: 79.0760, lat: 21.1575, w: 0.00032, h: 0.00028, height: 15 },
    // Itwari context blocks (Shahid Chowk / Sarafa Bazaar)
    { lng: 79.1054, lat: 21.1518, w: 0.00035, h: 0.0003, height: 16 },
    { lng: 79.1066, lat: 21.1512, w: 0.00032, h: 0.00028, height: 14 },
    { lng: 79.1058, lat: 21.1506, w: 0.0003, h: 0.00026, height: 18 },
  ];

  return {
    type: 'FeatureCollection' as const,
    features: blocks.map((b, idx) => ({
      type: 'Feature' as const,
      properties: { id: `ctx-block-${idx}`, height: b.height, illustrative: true },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [b.lng - b.w / 2, b.lat - b.h / 2],
            [b.lng + b.w / 2, b.lat - b.h / 2],
            [b.lng + b.w / 2, b.lat + b.h / 2],
            [b.lng - b.w / 2, b.lat + b.h / 2],
            [b.lng - b.w / 2, b.lat - b.h / 2],
          ],
        ],
      },
    })),
  };
}

