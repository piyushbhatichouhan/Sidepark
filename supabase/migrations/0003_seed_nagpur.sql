-- Migration 0003: Idempotent Nagpur Geographical Seed Data
-- Preserves all 8 exact coordinates, capacities, restrictions, and Lane A baseline.
-- Never creates fake auth.users records in production.

INSERT INTO public.parking_zones (
  id, code, name, cluster_id, locality, zone_kind,
  latitude, longitude, walking_distance_m,
  capacity_2w, capacity_4w, delivery_drop_bays, delivery_drop_available, delivery_window_minutes,
  is_p1_p2_aware, is_residential_micro_host, residential_start_hour, residential_end_hour,
  restrictions, operating_hours, authorization_status, is_simulated_authorization,
  authorizing_authority, authorization_date, reference_number, authorization_notes, last_modified_by
) VALUES
  ('11111111-1111-4111-8111-111111111101', 'STB-MODI-1', 'Modi Lane No. 1', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1438, 79.0841, 45, 22, 4, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Exclude Rajaram Library Gate (explicit no-parking exclusion area)"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-01',
   'Simulated prototype authorization for demonstration. Coordinates are not a verified NMC bay.', 'system'),

  ('11111111-1111-4111-8111-111111111102', 'STB-MODI-2', 'Modi Lane No. 2', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1444, 79.0846, 70, 18, 8, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["30-metre buffer from Main Road"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-02',
   'Simulated prototype authorization with 30m Main Road setback.', 'system'),

  ('11111111-1111-4111-8111-111111111103', 'STB-MODI-3', 'Modi Lane No. 3', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1450, 79.0851, 95, 14, 10, 2, 1, 15, FALSE, FALSE, NULL, NULL,
   '["First 15 minutes / designated delivery-drop zone separately represented (excluded from ordinary capacity)"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-03',
   'Includes 2 separate delivery-drop bays (15 min limit).', 'system'),

  ('11111111-1111-4111-8111-111111111104', 'STB-TEMPLE', 'Temple Bazar Side Pocket', 'sitabuldi', 'Sitabuldi (Temple Bazar)', 'GEOGRAPHIC_LANE',
   21.1424, 79.0849, 110, 25, 6, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Pending municipal review before driver recommendation"]'::jsonb,
   'Pending Authorization', 'PENDING', TRUE,
   'Awaiting NMC Review (Simulated)', NULL, NULL,
   'Pending authorization — must NOT be recommended to drivers until approved.', 'system'),

  ('11111111-1111-4111-8111-111111111105', 'DHP-CANAL-A', 'Canal Road Connector Lane A', 'dharampeth', 'Dharampeth (Shankar Nagar – Laxmi Bhuvan)', 'GEOGRAPHIC_LANE',
   21.1419, 79.0634, 55, 20, 7, 0, 0, NULL, TRUE, FALSE, NULL, NULL,
   '["P1/P2 rule aware (configurable via NMC Admin)"]'::jsonb,
   '09:00 AM – 09:30 PM (P1/P2 Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '5 days', 'SIM-NMC-2027-05',
   'Retains exact 20 2W + 7 4W capacity (distinct from Lane A baseline).', 'system'),

  ('11111111-1111-4111-8111-111111111106', 'DHP-WHC-2', 'West High Court Cross Lane 2', 'dharampeth', 'Dharampeth (West High Court)', 'GEOGRAPHIC_LANE',
   21.1408, 79.0619, 80, 12, 9, 0, 0, NULL, FALSE, TRUE, 11, 18,
   '["Residential Micro-Host: 11:00 AM – 6:00 PM demonstration window; switches to RESIDENTS_ONLY outside window (Simulated)"]'::jsonb,
   '11:00 AM – 06:00 PM Public / Else Residents Only', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '5 days', 'SIM-NMC-2027-06',
   'Simulated residential micro-host schedule.', 'system'),

  ('11111111-1111-4111-8111-111111111107', 'SDR-MOUNT-1', 'Mount Road Back-Lane Pocket', 'sadar', 'Sadar (Residency / Mount Road)', 'GEOGRAPHIC_LANE',
   21.1593, 79.0779, 60, 16, 8, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Back-lane access via Mount Road service turn"]'::jsonb,
   '09:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '4 days', 'SIM-NMC-2027-07',
   'Demonstrates stale report decay (>30 min -> UNKNOWN).', 'system'),

  ('11111111-1111-4111-8111-111111111108', 'SDR-LIBERTY', 'Liberty Cinema Side Approach', 'sadar', 'Sadar (Liberty Cinema)', 'GEOGRAPHIC_LANE',
   21.1579, 79.0764, 85, 24, 6, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Evening cinema rush advisory"]'::jsonb,
   '09:00 AM – 11:00 PM (Simulated)', 'TEMPORARILY_CLOSED', TRUE,
   'Simulated Demo Record (Temporary Utility Work)', NOW() - INTERVAL '1 day', 'SIM-NMC-2027-08',
   'Temporarily closed for simulated utility maintenance.', 'system'),

  ('11111111-1111-4111-8111-111111111199', 'DEMO-LANE-A', 'Lane A — Sitabuldi Demonstration Baseline', 'sitabuldi', 'Sitabuldi (Baseline Reference)', 'DEMONSTRATION_BASELINE',
   21.1432, 79.0835, 50, 20, 0, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Independent 20-space demonstration baseline (40% availability: 8 vacant, 12 occupied)"]'::jsonb,
   'Demonstration Baseline', 'APPROVED', TRUE,
   'SidePark Demonstration Baseline', NOW() - INTERVAL '10 days', 'SIM-BASE-01',
   'Distinct from Canal Road Connector Lane A.', 'system')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.policy_rules (
  id, timezone, p1_p2_enabled, p1_p2_mode, p1_p2_description,
  residential_zone_id, residential_start_hour, residential_end_hour, residential_outside_status, is_simulated_default, updated_by
) VALUES (
  'default', 'Asia/Kolkata', TRUE, 'AUTO_ODD_EVEN',
  'Simulated P1 (Odd date) / P2 (Even date) side-lane parity rule in Asia/Kolkata.',
  '11111111-1111-4111-8111-111111111106', 11, 18, 'RESIDENTS_ONLY', TRUE, 'system'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.availability_reports (
  id, zone_id, reporter_id, reporter_name, source_type,
  reported_available_2w, reported_available_4w, delivery_drop_available,
  is_obstruction, is_unauthorized_parking, note, channel, created_at
) VALUES
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', '11111111-1111-4111-8111-111111111101', NULL,
   'Seeded Volunteer Baseline', 'VOLUNTEER', 16, 4, NULL, FALSE, FALSE,
   'Initial demonstration count for Modi Lane No. 1.', 'WEB', NOW() - INTERVAL '3 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd09', '11111111-1111-4111-8111-111111111199', NULL,
   'Assigned Parking Volunteer (Seed Baseline)', 'VOLUNTEER', 8, 0, NULL, FALSE, FALSE,
   'Mandatory Lane A Sitabuldi Demonstration Baseline: 8 vacant out of 20 (12 occupied, 40%).', 'WEB', NOW() - INTERVAL '4 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.availability_snapshots (
  zone_id, estimated_available_2w, estimated_available_4w, claimable_2w, claimable_4w,
  active_passes_2w, active_passes_4w, availability_state, freshness_category,
  confidence_score, confidence_label, conflict_flag, last_verified_at
) VALUES
  ('11111111-1111-4111-8111-111111111101', 16, 4, 16, 4, 0, 0, 'AVAILABLE', 'VERY_FRESH', 80, 'HIGH', FALSE, NOW() - INTERVAL '3 minutes'),
  ('11111111-1111-4111-8111-111111111102', 9, 3, 9, 3, 0, 0, 'AVAILABLE', 'FRESH', 65, 'MEDIUM', FALSE, NOW() - INTERVAL '8 minutes'),
  ('11111111-1111-4111-8111-111111111103', 3, 1, 3, 1, 0, 0, 'LIMITED', 'FRESH', 70, 'MEDIUM', FALSE, NOW() - INTERVAL '10 minutes'),
  ('11111111-1111-4111-8111-111111111104', 0, 0, 0, 0, 0, 0, 'UNKNOWN', 'STALE', 20, 'LOW', FALSE, NULL),
  ('11111111-1111-4111-8111-111111111105', 0, 0, 0, 0, 0, 0, 'FULL', 'FRESH', 78, 'HIGH', FALSE, NOW() - INTERVAL '5 minutes'),
  ('11111111-1111-4111-8111-111111111106', 8, 5, 8, 5, 0, 0, 'AVAILABLE', 'FRESH', 74, 'HIGH', FALSE, NOW() - INTERVAL '7 minutes'),
  ('11111111-1111-4111-8111-111111111107', 10, 4, 10, 4, 0, 0, 'UNKNOWN', 'STALE', 18, 'LOW', FALSE, NOW() - INTERVAL '48 minutes'),
  ('11111111-1111-4111-8111-111111111108', 0, 0, 0, 0, 0, 0, 'TEMPORARILY_CLOSED', 'STALE', 20, 'LOW', FALSE, NULL),
  ('11111111-1111-4111-8111-111111111199', 8, 0, 8, 0, 0, 0, 'AVAILABLE', 'VERY_FRESH', 85, 'HIGH', FALSE, NOW() - INTERVAL '4 minutes')
ON CONFLICT (zone_id) DO NOTHING;

INSERT INTO public.junction_qr_codes (id, cluster_id, zone_id, junction_label, deep_link_path, created_by) VALUES
  ('55555555-5555-4555-8555-555555555501', 'sitabuldi', '11111111-1111-4111-8111-111111111101', 'Variety Square North Corner', '/find?junction=11111111-1111-4111-8111-111111111101&zone=Sitabuldi', 'system'),
  ('55555555-5555-4555-8555-555555555502', 'dharampeth', '11111111-1111-4111-8111-111111111105', 'Shankar Nagar Entry', '/find?junction=11111111-1111-4111-8111-111111111105&zone=Dharampeth', 'system')
ON CONFLICT (id) DO NOTHING;

