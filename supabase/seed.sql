-- SidePark / GalliPark Nagpur — Deterministic Seed Script
-- Repeatable & idempotent. Preserves exact Nagpur coordinates, capacities,
-- restrictions, and the independent Lane A Sitabuldi Demonstration Baseline (8/20 vacant).

TRUNCATE TABLE
  junction_qr_codes,
  audit_logs,
  steward_logs,
  parking_passes,
  availability_snapshots,
  parking_incidents,
  user_feedback,
  availability_reports,
  parking_assignments,
  policy_rules,
  parking_zones,
  profiles
RESTART IDENTITY CASCADE;

-- 1. Seed Demo Accounts (3 Shopkeepers, 3 Volunteers, 1 Admin)
INSERT INTO profiles (id, email, full_name, role, badge_label, phone_simulated) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'ramesh.tea@sidepark.demo', 'Rameshrao Kulkarni (Tea Stall)', 'SHOPKEEPER', 'Modi Lane Steward', '+91-98XXX-00101'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', 'sunita.books@sidepark.demo', 'Sunita Deshmukh (Stationers)', 'SHOPKEEPER', 'Dharampeth Steward', '+91-98XXX-00102'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', 'irfan.optics@sidepark.demo', 'Irfan Sheikh (Residency Opticals)', 'SHOPKEEPER', 'Sadar Steward', '+91-98XXX-00103'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', 'ankit.vol@sidepark.demo', 'Ankit Meshram (Volunteer Lead)', 'VOLUNTEER', 'Sitabuldi Volunteer', '+91-97XXX-00201'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 'priya.vol@sidepark.demo', 'Priya Joshi (Volunteer)', 'VOLUNTEER', 'Dharampeth Volunteer', '+91-97XXX-00202'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', 'rohan.vol@sidepark.demo', 'Rohan Wankhede (Volunteer)', 'VOLUNTEER', 'Sadar Volunteer', '+91-97XXX-00203'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin.nmc@sidepark.demo', 'NMC Traffic Command (Demo Admin)', 'ADMIN', 'NMC / Traffic Admin', '+91-712-XXX-0001');

-- 2. Seed Exact 8 Geographical Lanes + Independent Lane A Demonstration Baseline
INSERT INTO parking_zones (
  id, code, name, cluster_id, locality, zone_kind,
  latitude, longitude, walking_distance_m,
  capacity_2w, capacity_4w, delivery_drop_bays, delivery_drop_available, delivery_window_minutes,
  is_p1_p2_aware, is_residential_micro_host, residential_start_hour, residential_end_hour,
  restrictions, operating_hours, authorization_status, is_simulated_authorization,
  authorizing_authority, authorization_date, reference_number, authorization_notes, last_modified_by
) VALUES
  -- Sitabuldi Lane 1: High availability
  ('11111111-1111-4111-8111-111111111101', 'STB-MODI-1', 'Modi Lane No. 1', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1438, 79.0841, 45, 22, 4, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Exclude Rajaram Library Gate (explicit no-parking exclusion area)"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-01',
   'Simulated prototype authorization for demonstration. Coordinates are not a verified NMC bay.', 'NMC Traffic Command (Demo Admin)'),

  -- Sitabuldi Lane 2: Conflicting reports scenario
  ('11111111-1111-4111-8111-111111111102', 'STB-MODI-2', 'Modi Lane No. 2', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1444, 79.0846, 70, 18, 8, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["30-metre buffer from Main Road"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-02',
   'Simulated prototype authorization with 30m Main Road setback.', 'NMC Traffic Command (Demo Admin)'),

  -- Sitabuldi Lane 3: Limited availability + separate delivery-drop zone
  ('11111111-1111-4111-8111-111111111103', 'STB-MODI-3', 'Modi Lane No. 3', 'sitabuldi', 'Sitabuldi (Variety Square)', 'GEOGRAPHIC_LANE',
   21.1450, 79.0851, 95, 14, 10, 2, 1, 15, FALSE, FALSE, NULL, NULL,
   '["First 15 minutes / designated delivery-drop zone separately represented (excluded from ordinary capacity)"]'::jsonb,
   '08:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '7 days', 'SIM-NMC-2027-03',
   'Includes 2 separate delivery-drop bays (15 min limit).', 'NMC Traffic Command (Demo Admin)'),

  -- Sitabuldi Lane 4: Pending authorization scenario
  ('11111111-1111-4111-8111-111111111104', 'STB-TEMPLE', 'Temple Bazar Side Pocket', 'sitabuldi', 'Sitabuldi (Temple Bazar)', 'GEOGRAPHIC_LANE',
   21.1424, 79.0849, 110, 25, 6, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Pending municipal review before driver recommendation"]'::jsonb,
   'Pending Authorization', 'PENDING', TRUE,
   'Awaiting NMC Review (Simulated)', NULL, NULL,
   'Pending authorization — must NOT be recommended to drivers until approved.', 'system'),

  -- Dharampeth Lane 5: Full occupancy + P1/P2 rule aware
  ('11111111-1111-4111-8111-111111111105', 'DHP-CANAL-A', 'Canal Road Connector Lane A', 'dharampeth', 'Dharampeth (Shankar Nagar – Laxmi Bhuvan)', 'GEOGRAPHIC_LANE',
   21.1419, 79.0634, 55, 20, 7, 0, 0, NULL, TRUE, FALSE, NULL, NULL,
   '["P1/P2 rule aware (configurable via NMC Admin)"]'::jsonb,
   '09:00 AM – 09:30 PM (P1/P2 Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '5 days', 'SIM-NMC-2027-05',
   'Retains exact 20 2W + 7 4W capacity (distinct from Lane A baseline).', 'NMC Traffic Command (Demo Admin)'),

  -- Dharampeth Lane 6: Residential Micro-Host (11:00 AM - 6:00 PM)
  ('11111111-1111-4111-8111-111111111106', 'DHP-WHC-2', 'West High Court Cross Lane 2', 'dharampeth', 'Dharampeth (West High Court)', 'GEOGRAPHIC_LANE',
   21.1408, 79.0619, 80, 12, 9, 0, 0, NULL, FALSE, TRUE, 11, 18,
   '["Residential Micro-Host: 11:00 AM – 6:00 PM demonstration window; switches to RESIDENTS_ONLY outside window (Simulated)"]'::jsonb,
   '11:00 AM – 06:00 PM Public / Else Residents Only', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '5 days', 'SIM-NMC-2027-06',
   'Simulated residential micro-host schedule.', 'NMC Traffic Command (Demo Admin)'),

  -- Sadar Lane 7: Stale availability scenario
  ('11111111-1111-4111-8111-111111111107', 'SDR-MOUNT-1', 'Mount Road Back-Lane Pocket', 'sadar', 'Sadar (Residency / Mount Road)', 'GEOGRAPHIC_LANE',
   21.1593, 79.0779, 60, 16, 8, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Back-lane access via Mount Road service turn"]'::jsonb,
   '09:00 AM – 10:00 PM (Simulated)', 'APPROVED', TRUE,
   'Simulated Demo Record (Not Official NMC Order)', NOW() - INTERVAL '4 days', 'SIM-NMC-2027-07',
   'Demonstrates stale report decay (>30 min -> UNKNOWN).', 'NMC Traffic Command (Demo Admin)'),

  -- Sadar Lane 8: Temporary closure scenario
  ('11111111-1111-4111-8111-111111111108', 'SDR-LIBERTY', 'Liberty Cinema Side Approach', 'sadar', 'Sadar (Liberty Cinema)', 'GEOGRAPHIC_LANE',
   21.1579, 79.0764, 85, 24, 6, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Evening cinema rush advisory"]'::jsonb,
   '09:00 AM – 11:00 PM (Simulated)', 'TEMPORARILY_CLOSED', TRUE,
   'Simulated Demo Record (Temporary Utility Work)', NOW() - INTERVAL '1 day', 'SIM-NMC-2027-08',
   'Temporarily closed for simulated utility maintenance.', 'NMC Traffic Command (Demo Admin)'),

  -- Mandatory Independent Demonstration Baseline (20 total, 8 vacant, 12 occupied = 40%)
  ('11111111-1111-4111-8111-111111111199', 'DEMO-LANE-A', 'Lane A — Sitabuldi Demonstration Baseline', 'sitabuldi', 'Sitabuldi (Baseline Reference)', 'DEMONSTRATION_BASELINE',
   21.1432, 79.0835, 50, 20, 0, 0, 0, NULL, FALSE, FALSE, NULL, NULL,
   '["Independent 20-space demonstration baseline (40% availability: 8 vacant, 12 occupied)"]'::jsonb,
   'Demonstration Baseline', 'APPROVED', TRUE,
   'SidePark Demonstration Baseline', NOW() - INTERVAL '10 days', 'SIM-BASE-01',
   'Distinct from Canal Road Connector Lane A.', 'system');

-- 3. Seed Policy Rules
INSERT INTO policy_rules (
  id, timezone, p1_p2_enabled, p1_p2_mode, p1_p2_description,
  residential_zone_id, residential_start_hour, residential_end_hour, residential_outside_status, is_simulated_default, updated_by
) VALUES (
  'default', 'Asia/Kolkata', TRUE, 'AUTO_ODD_EVEN',
  'Simulated P1 (Odd date) / P2 (Even date) side-lane parity rule in Asia/Kolkata.',
  '11111111-1111-4111-8111-111111111106', 11, 18, 'RESIDENTS_ONLY', TRUE, 'NMC Traffic Command (Demo Admin)'
);

-- 4. Seed Contributor Assignments
INSERT INTO parking_assignments (profile_id, zone_id, assignment_role, active) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '11111111-1111-4111-8111-111111111101', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '11111111-1111-4111-8111-111111111102', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '11111111-1111-4111-8111-111111111103', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '11111111-1111-4111-8111-111111111105', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '11111111-1111-4111-8111-111111111106', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', '11111111-1111-4111-8111-111111111107', 'SHOPKEEPER', TRUE),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', '11111111-1111-4111-8111-111111111108', 'SHOPKEEPER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111101', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111102', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111103', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111104', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '11111111-1111-4111-8111-111111111199', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', '11111111-1111-4111-8111-111111111105', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', '11111111-1111-4111-8111-111111111106', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', '11111111-1111-4111-8111-111111111107', 'VOLUNTEER', TRUE),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', '11111111-1111-4111-8111-111111111108', 'VOLUNTEER', TRUE);

-- 5. Seed Availability Reports (including Lane A 8/20 baseline and Modi Lane 2 conflict)
INSERT INTO availability_reports (
  id, zone_id, reporter_id, reporter_name, source_type,
  reported_available_2w, reported_available_4w, delivery_drop_available,
  is_obstruction, is_unauthorized_parking, note, channel, created_at
) VALUES
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', '11111111-1111-4111-8111-111111111101', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
   'Ankit Meshram (Volunteer Lead)', 'VOLUNTEER', 16, 3, NULL, FALSE, FALSE,
   'Clear entry near Variety Square; Rajaram Library Gate kept free.', 'WEB', NOW() - INTERVAL '3 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd02', '11111111-1111-4111-8111-111111111101', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
   'Rameshrao Kulkarni (Tea Stall)', 'SHOPKEEPER', 15, 3, NULL, FALSE, FALSE,
   'Tea stall side clear, 2W bays moving steadily.', 'WHATSAPP_SIM', NOW() - INTERVAL '6 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd03', '11111111-1111-4111-8111-111111111102', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
   'Ankit Meshram (Volunteer Lead)', 'VOLUNTEER', 11, 5, NULL, FALSE, FALSE,
   '30m setback clear; 11 2W and 5 4W bays open.', 'WEB', NOW() - INTERVAL '4 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd04', '11111111-1111-4111-8111-111111111102', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
   'Rameshrao Kulkarni (Tea Stall)', 'SHOPKEEPER', 2, 1, NULL, FALSE, FALSE,
   'Unexpected delivery tempo unloading; almost full.', 'WHATSAPP_SIM', NOW() - INTERVAL '2 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd05', '11111111-1111-4111-8111-111111111103', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
   'Rameshrao Kulkarni (Tea Stall)', 'SHOPKEEPER', 3, 1, 1, FALSE, FALSE,
   'Limited regular spots; 1 of 2 delivery-drop bays free.', 'WEB', NOW() - INTERVAL '8 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd06', '11111111-1111-4111-8111-111111111105', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02',
   'Priya Joshi (Volunteer)', 'VOLUNTEER', 0, 0, NULL, FALSE, FALSE,
   'Peak afternoon occupancy; lane currently full.', 'WEB', NOW() - INTERVAL '5 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd07', '11111111-1111-4111-8111-111111111106', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
   'Sunita Deshmukh (Stationers)', 'SHOPKEEPER', 8, 5, NULL, FALSE, FALSE,
   'Residential micro-host open within demonstration window.', 'WEB', NOW() - INTERVAL '7 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd08', '11111111-1111-4111-8111-111111111107', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03',
   'Rohan Wankhede (Volunteer)', 'VOLUNTEER', 10, 4, NULL, FALSE, FALSE,
   'Earlier midday check (now stale > 45 min).', 'WEB', NOW() - INTERVAL '48 minutes'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd09', '11111111-1111-4111-8111-111111111199', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
   'Ankit Meshram (Volunteer Lead)', 'VOLUNTEER', 8, 0, NULL, FALSE, FALSE,
   'Mandatory Lane A Sitabuldi Demonstration Baseline: 8 vacant out of 20 (12 occupied, 40%).', 'WEB', NOW() - INTERVAL '4 minutes');

-- 6. Seed Sample Public Feedback, Incidents, Passes, QR Codes, Audit Logs
INSERT INTO user_feedback (zone_id, feedback_type, vehicle_type, comment, client_fingerprint, created_at) VALUES
  ('11111111-1111-4111-8111-111111111101', 'ACCURATE', '2W', 'Found space near the corner shop within 2 minutes.', 'seed-driver-01', NOW() - INTERVAL '12 minutes'),
  ('11111111-1111-4111-8111-111111111102', 'FEWER_SPACES', '4W', 'Tempo parked near turn, fewer 4W bays left.', 'seed-driver-02', NOW() - INTERVAL '3 minutes');

INSERT INTO parking_incidents (zone_id, reporter_id, reporter_name, incident_type, severity, description, status, created_at) VALUES
  ('11111111-1111-4111-8111-111111111102', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'Rameshrao Kulkarni (Tea Stall)', 'CONFLICT_FLAG', 'MEDIUM',
   'Volunteer reported 11 2W / 5 4W while Shopkeeper reported 2 2W / 1 4W.', 'OPEN', NOW() - INTERVAL '2 minutes'),
  ('11111111-1111-4111-8111-111111111108', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', 'Rohan Wankhede (Volunteer)', 'TEMPORARY_CLOSURE', 'HIGH',
   'Simulated utility trenching along Liberty Cinema side approach.', 'OPEN', NOW() - INTERVAL '1 day');

INSERT INTO parking_passes (pass_code, zone_id, vehicle_type, vehicle_number, duration_hours, status, issued_at, expires_at) VALUES
  ('SP-STB-1042', '11111111-1111-4111-8111-111111111101', '4W', 'MH-31-AB-1234', 2, 'ACTIVE', NOW() - INTERVAL '20 minutes', NOW() + INTERVAL '100 minutes'),
  ('SP-DHP-0911', '11111111-1111-4111-8111-111111111106', '2W', 'MH-31-CD-4821', 1, 'EXPIRED', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours');

INSERT INTO junction_qr_codes (cluster_id, zone_id, junction_label, deep_link_path, created_by) VALUES
  ('sitabuldi', '11111111-1111-4111-8111-111111111101', 'Variety Square North Corner', '/find?junction=11111111-1111-4111-8111-111111111101&zone=Sitabuldi', 'NMC Traffic Command (Demo Admin)'),
  ('dharampeth', '11111111-1111-4111-8111-111111111105', 'Shankar Nagar Entry', '/find?junction=11111111-1111-4111-8111-111111111105&zone=Dharampeth', 'NMC Traffic Command (Demo Admin)');

INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details) VALUES
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'NMC Traffic Command (Demo Admin)', 'ADMIN', 'SEED_INITIALIZED', 'system', 'nagpur-seed',
   '{"note": "Deterministic Nagpur prototype seed initialized with simulated authorizations"}'::jsonb);
