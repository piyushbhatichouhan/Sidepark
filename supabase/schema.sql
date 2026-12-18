-- SidePark / GalliPark Nagpur — PostgreSQL / Supabase Schema
-- Normalized 12-table schema with separate 2W/4W capacities, independent legal authorization,
-- atomic slot claim RPC (SELECT ... FOR UPDATE), expired pass cleanup RPC, and RLS policies.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN')),
  badge_label TEXT NOT NULL DEFAULT '',
  phone_simulated TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. parking_zones
CREATE TABLE IF NOT EXISTS parking_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  cluster_id TEXT NOT NULL CHECK (cluster_id IN ('sitabuldi', 'dharampeth', 'sadar')),
  locality TEXT NOT NULL,
  zone_kind TEXT NOT NULL DEFAULT 'GEOGRAPHIC_LANE' CHECK (zone_kind IN ('GEOGRAPHIC_LANE', 'DEMONSTRATION_BASELINE')),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  entry_latitude DOUBLE PRECISION,
  entry_longitude DOUBLE PRECISION,
  walking_distance_m INTEGER NOT NULL CHECK (walking_distance_m >= 0),
  capacity_2w INTEGER NOT NULL CHECK (capacity_2w >= 0),
  capacity_4w INTEGER NOT NULL CHECK (capacity_4w >= 0),
  total_capacity INTEGER GENERATED ALWAYS AS (capacity_2w + capacity_4w) STORED,
  delivery_drop_bays INTEGER NOT NULL DEFAULT 0 CHECK (delivery_drop_bays >= 0),
  delivery_drop_available INTEGER NOT NULL DEFAULT 0 CHECK (delivery_drop_available >= 0 AND delivery_drop_available <= delivery_drop_bays),
  delivery_window_minutes INTEGER,
  is_p1_p2_aware BOOLEAN NOT NULL DEFAULT FALSE,
  is_residential_micro_host BOOLEAN NOT NULL DEFAULT FALSE,
  residential_start_hour INTEGER CHECK (residential_start_hour BETWEEN 0 AND 23),
  residential_end_hour INTEGER CHECK (residential_end_hour BETWEEN 0 AND 23),
  restrictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  operating_hours TEXT NOT NULL,
  authorization_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (authorization_status IN ('APPROVED', 'PENDING', 'REJECTED', 'TEMPORARILY_CLOSED')),
  is_simulated_authorization BOOLEAN NOT NULL DEFAULT TRUE,
  authorizing_authority TEXT NOT NULL DEFAULT 'Pending Review',
  authorization_date TIMESTAMPTZ,
  reference_number TEXT,
  authorization_notes TEXT NOT NULL DEFAULT 'Prototype seed record — not an official NMC bay.',
  last_modified_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parking_zones_cluster ON parking_zones(cluster_id);
CREATE INDEX IF NOT EXISTS idx_parking_zones_auth ON parking_zones(authorization_status);

-- 3. parking_assignments
CREATE TABLE IF NOT EXISTS parking_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  assignment_role TEXT NOT NULL CHECK (assignment_role IN ('SHOPKEEPER', 'VOLUNTEER')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, zone_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_profile ON parking_assignments(profile_id);

-- 4. availability_reports (append-only historical truth)
CREATE TABLE IF NOT EXISTS availability_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES profiles(id),
  reporter_name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('VOLUNTEER', 'SHOPKEEPER', 'PUBLIC')),
  reported_available_2w INTEGER NOT NULL CHECK (reported_available_2w >= 0),
  reported_available_4w INTEGER NOT NULL CHECK (reported_available_4w >= 0),
  delivery_drop_available INTEGER CHECK (delivery_drop_available >= 0),
  is_obstruction BOOLEAN NOT NULL DEFAULT FALSE,
  is_unauthorized_parking BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  channel TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'WHATSAPP_SIM', 'MISSED_CALL_SIM')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_zone_created ON availability_reports(zone_id, created_at DESC);

-- 5. user_feedback
CREATE TABLE IF NOT EXISTS user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('ACCURATE', 'MORE_SPACES', 'FEWER_SPACES', 'FULL', 'BLOCKED', 'UNAUTHORIZED')),
  vehicle_type TEXT CHECK (vehicle_type IN ('2W', '4W')),
  comment TEXT,
  client_fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_zone_created ON user_feedback(zone_id, created_at DESC);

-- 6. parking_incidents
CREATE TABLE IF NOT EXISTS parking_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES profiles(id),
  reporter_name TEXT NOT NULL,
  incident_type TEXT NOT NULL CHECK (incident_type IN ('OBSTRUCTION', 'UNAUTHORIZED_PARKING', 'TEMPORARY_CLOSURE', 'CONFLICT_FLAG')),
  severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED', 'DISMISSED')),
  resolved_by UUID REFERENCES profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_zone_status ON parking_incidents(zone_id, status);

-- 7. availability_snapshots
CREATE TABLE IF NOT EXISTS availability_snapshots (
  zone_id UUID PRIMARY KEY REFERENCES parking_zones(id) ON DELETE CASCADE,
  estimated_available_2w INTEGER NOT NULL CHECK (estimated_available_2w >= 0),
  estimated_available_4w INTEGER NOT NULL CHECK (estimated_available_4w >= 0),
  claimable_2w INTEGER NOT NULL CHECK (claimable_2w >= 0),
  claimable_4w INTEGER NOT NULL CHECK (claimable_4w >= 0),
  active_passes_2w INTEGER NOT NULL DEFAULT 0 CHECK (active_passes_2w >= 0),
  active_passes_4w INTEGER NOT NULL DEFAULT 0 CHECK (active_passes_4w >= 0),
  availability_state TEXT NOT NULL CHECK (availability_state IN ('AVAILABLE', 'LIMITED', 'FULL', 'UNKNOWN', 'RESIDENTS_ONLY', 'TEMPORARILY_CLOSED')),
  freshness_category TEXT NOT NULL CHECK (freshness_category IN ('VERY_FRESH', 'FRESH', 'AGING', 'STALE')),
  confidence_score INTEGER NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  confidence_label TEXT NOT NULL CHECK (confidence_label IN ('HIGH', 'MEDIUM', 'LOW')),
  conflict_flag BOOLEAN NOT NULL DEFAULT FALSE,
  conflict_summary TEXT,
  obstruction_reported BOOLEAN NOT NULL DEFAULT FALSE,
  obstruction_note TEXT,
  last_verified_at TIMESTAMPTZ,
  source_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. parking_passes
CREATE TABLE IF NOT EXISTS parking_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_code TEXT UNIQUE NOT NULL,
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('2W', '4W')),
  vehicle_number TEXT NOT NULL,
  duration_hours INTEGER NOT NULL CHECK (duration_hours IN (1, 2)),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CANCELLED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  is_demonstration BOOLEAN NOT NULL DEFAULT TRUE,
  legal_notice TEXT NOT NULL DEFAULT 'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.'
);

CREATE INDEX IF NOT EXISTS idx_passes_zone_status ON parking_passes(zone_id, status);
CREATE INDEX IF NOT EXISTS idx_passes_vehicle ON parking_passes(vehicle_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_passes_unique_active_vehicle
  ON parking_passes(vehicle_number) WHERE status = 'ACTIVE';

-- 9. steward_logs
CREATE TABLE IF NOT EXISTS steward_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES parking_zones(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES profiles(id),
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'WHATSAPP_SIM', 'MISSED_CALL_SIM')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- 11. policy_rules
CREATE TABLE IF NOT EXISTS policy_rules (
  id TEXT PRIMARY KEY,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  p1_p2_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  p1_p2_mode TEXT NOT NULL DEFAULT 'AUTO_ODD_EVEN' CHECK (p1_p2_mode IN ('AUTO_ODD_EVEN', 'FORCE_P1_ODD', 'FORCE_P2_EVEN', 'DISABLED')),
  p1_p2_description TEXT NOT NULL,
  residential_zone_id UUID REFERENCES parking_zones(id),
  residential_start_hour INTEGER NOT NULL DEFAULT 11 CHECK (residential_start_hour BETWEEN 0 AND 23),
  residential_end_hour INTEGER NOT NULL DEFAULT 18 CHECK (residential_end_hour BETWEEN 0 AND 23),
  residential_outside_status TEXT NOT NULL DEFAULT 'RESIDENTS_ONLY',
  is_simulated_default BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. junction_qr_codes
CREATE TABLE IF NOT EXISTS junction_qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cluster_id TEXT NOT NULL CHECK (cluster_id IN ('sitabuldi', 'dharampeth', 'sadar')),
  zone_id UUID REFERENCES parking_zones(id),
  junction_label TEXT NOT NULL,
  deep_link_path TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic slot claim RPC with SELECT ... FOR UPDATE row locking
CREATE OR REPLACE FUNCTION claim_parking_slot(
  p_zone_id UUID,
  p_vehicle_type TEXT,
  p_vehicle_number TEXT,
  p_duration_hours INTEGER,
  p_pass_code TEXT
)
RETURNS TABLE (
  pass_id UUID,
  pass_code TEXT,
  issued_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  remaining_2w INTEGER,
  remaining_4w INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_zone parking_zones%ROWTYPE;
  v_snap availability_snapshots%ROWTYPE;
  v_policy policy_rules%ROWTYPE;
  v_ist_hour INTEGER;
  v_pass_id UUID;
  v_now TIMESTAMPTZ := NOW();
  v_exp TIMESTAMPTZ := v_now + (p_duration_hours || ' hours')::INTERVAL;
BEGIN
  IF p_vehicle_type NOT IN ('2W', '4W') THEN
    RAISE EXCEPTION 'INVALID_VEHICLE_TYPE';
  END IF;
  IF p_duration_hours NOT IN (1, 2) THEN
    RAISE EXCEPTION 'INVALID_DURATION';
  END IF;

  SELECT * INTO v_zone FROM parking_zones WHERE id = p_zone_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ZONE_NOT_FOUND';
  END IF;
  IF v_zone.authorization_status <> 'APPROVED' THEN
    RAISE EXCEPTION 'ZONE_NOT_APPROVED';
  END IF;
  IF v_zone.zone_kind = 'DEMONSTRATION_BASELINE' THEN
    RAISE EXCEPTION 'BASELINE_NOT_CLAIMABLE';
  END IF;

  -- Check residential micro-host window in Asia/Kolkata
  SELECT * INTO v_policy FROM policy_rules WHERE id = 'default';
  IF v_zone.is_residential_micro_host THEN
    v_ist_hour := EXTRACT(HOUR FROM (v_now AT TIME ZONE COALESCE(v_policy.timezone, 'Asia/Kolkata')));
    IF v_ist_hour < COALESCE(v_zone.residential_start_hour, 11)
       OR v_ist_hour >= COALESCE(v_zone.residential_end_hour, 18) THEN
      RAISE EXCEPTION 'RESIDENTS_ONLY_WINDOW';
    END IF;
  END IF;

  SELECT * INTO v_snap FROM availability_snapshots WHERE zone_id = p_zone_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SNAPSHOT_NOT_FOUND';
  END IF;

  IF p_vehicle_type = '2W' THEN
    IF v_snap.claimable_2w <= 0 THEN
      RAISE EXCEPTION 'NO_2W_CAPACITY';
    END IF;
    UPDATE availability_snapshots
    SET claimable_2w = claimable_2w - 1,
        active_passes_2w = active_passes_2w + 1,
        availability_state = CASE
          WHEN (claimable_2w - 1) = 0 AND claimable_4w = 0 THEN 'FULL'
          WHEN (claimable_2w - 1) <= 2 THEN 'LIMITED'
          ELSE availability_state
        END,
        updated_at = v_now
    WHERE zone_id = p_zone_id
    RETURNING claimable_2w, claimable_4w INTO remaining_2w, remaining_4w;
  ELSE
    IF v_snap.claimable_4w <= 0 THEN
      RAISE EXCEPTION 'NO_4W_CAPACITY';
    END IF;
    UPDATE availability_snapshots
    SET claimable_4w = claimable_4w - 1,
        active_passes_4w = active_passes_4w + 1,
        availability_state = CASE
          WHEN claimable_2w = 0 AND (claimable_4w - 1) = 0 THEN 'FULL'
          WHEN (claimable_4w - 1) <= 1 THEN 'LIMITED'
          ELSE availability_state
        END,
        updated_at = v_now
    WHERE zone_id = p_zone_id
    RETURNING claimable_2w, claimable_4w INTO remaining_2w, remaining_4w;
  END IF;

  INSERT INTO parking_passes (
    pass_code, zone_id, vehicle_type, vehicle_number, duration_hours, status, issued_at, expires_at
  ) VALUES (
    p_pass_code, p_zone_id, p_vehicle_type, UPPER(TRIM(p_vehicle_number)), p_duration_hours, 'ACTIVE', v_now, v_exp
  )
  RETURNING id, parking_passes.pass_code, parking_passes.issued_at, parking_passes.expires_at
  INTO v_pass_id, pass_code, issued_at, expires_at;

  pass_id := v_pass_id;

  INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
  VALUES (
    'public-driver',
    UPPER(TRIM(p_vehicle_number)),
    'DRIVER',
    'PASS_CLAIMED',
    'parking_passes',
    v_pass_id::text,
    jsonb_build_object('zone_id', p_zone_id, 'vehicle_type', p_vehicle_type, 'duration_hours', p_duration_hours)
  );

  RETURN NEXT;
END;
$$;

-- Safe, idempotent expired pass cleanup RPC
CREATE OR REPLACE FUNCTION cleanup_expired_passes()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rec RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_rec IN
    SELECT p.id, p.zone_id, p.vehicle_type, z.capacity_2w, z.capacity_4w
    FROM parking_passes p
    JOIN parking_zones z ON z.id = p.zone_id
    WHERE p.status = 'ACTIVE' AND p.expires_at <= NOW()
    FOR UPDATE OF p SKIP LOCKED
  LOOP
    UPDATE parking_passes SET status = 'EXPIRED' WHERE id = v_rec.id;

    IF v_rec.vehicle_type = '2W' THEN
      UPDATE availability_snapshots
      SET claimable_2w = LEAST(v_rec.capacity_2w, claimable_2w + 1),
          active_passes_2w = GREATEST(0, active_passes_2w - 1),
          updated_at = NOW()
      WHERE zone_id = v_rec.zone_id;
    ELSE
      UPDATE availability_snapshots
      SET claimable_4w = LEAST(v_rec.capacity_4w, claimable_4w + 1),
          active_passes_4w = GREATEST(0, active_passes_4w - 1),
          updated_at = NOW()
      WHERE zone_id = v_rec.zone_id;
    END IF;

    v_released := v_released + 1;
  END LOOP;

  RETURN v_released;
END;
$$;

-- Row Level Security Policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE steward_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE junction_qr_codes ENABLE ROW LEVEL SECURITY;

-- Public read access for approved/snapshot discovery & policy display
CREATE POLICY "Public read zones" ON parking_zones FOR SELECT USING (TRUE);
CREATE POLICY "Public read snapshots" ON availability_snapshots FOR SELECT USING (TRUE);
CREATE POLICY "Public read policy rules" ON policy_rules FOR SELECT USING (TRUE);
CREATE POLICY "Public read qr codes" ON junction_qr_codes FOR SELECT USING (TRUE);

-- Assigned stewards/volunteers may insert reports only for assigned zones
CREATE POLICY "Assigned contributor insert report" ON availability_reports
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM parking_assignments pa
      WHERE pa.profile_id = auth.uid()
        AND pa.zone_id = availability_reports.zone_id
        AND pa.active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM profiles pr WHERE pr.id = auth.uid() AND pr.role = 'ADMIN'
    )
  );

-- Historical reports are immutable (no UPDATE/DELETE policies for non-service users)
CREATE POLICY "Read own profile" ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Update own profile name" ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Admin-only mutations on zones, policy_rules, audit_logs
CREATE POLICY "Admin manage zones" ON parking_zones
  FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'ADMIN'));
CREATE POLICY "Admin manage policy" ON policy_rules
  FOR ALL USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'ADMIN'));
CREATE POLICY "Admin read audit" ON audit_logs
  FOR SELECT USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'ADMIN'));

