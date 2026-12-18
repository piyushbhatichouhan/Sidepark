-- Migration 0001: Initial Production Schema for SidePark / GalliPark Nagpur
-- Links profiles.id directly to Supabase auth.users(id) with least-privilege DRIVER default.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'DRIVER' CHECK (role IN ('DRIVER', 'SHOPKEEPER', 'VOLUNTEER', 'ADMIN')),
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'SUSPENDED')),
  badge_label TEXT NOT NULL DEFAULT 'Driver',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- Trigger: Automatically create least-privilege DRIVER profile on auth.users signup.
-- Intentionally ignores any client-supplied role metadata to prevent privilege escalation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role, account_status, badge_label)
  VALUES (
    NEW.id,
    LOWER(COALESCE(NEW.email, '')),
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(COALESCE(NEW.email, 'user'), '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    'DRIVER',
    'ACTIVE',
    'Driver'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. parking_zones
CREATE TABLE IF NOT EXISTS public.parking_zones (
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
  conflict_resolved_at TIMESTAMPTZ,
  last_modified_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parking_zones_cluster ON public.parking_zones(cluster_id);
CREATE INDEX IF NOT EXISTS idx_parking_zones_auth ON public.parking_zones(authorization_status);

-- 3. parking_assignments
CREATE TABLE IF NOT EXISTS public.parking_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  assignment_role TEXT NOT NULL CHECK (assignment_role IN ('SHOPKEEPER', 'VOLUNTEER')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, zone_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_profile ON public.parking_assignments(profile_id);
CREATE INDEX IF NOT EXISTS idx_assignments_zone ON public.parking_assignments(zone_id);

-- 4. availability_reports (append-only)
CREATE TABLE IF NOT EXISTS public.availability_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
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

CREATE INDEX IF NOT EXISTS idx_reports_zone_created ON public.availability_reports(zone_id, created_at DESC);

-- 5. user_feedback
CREATE TABLE IF NOT EXISTS public.user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('ACCURATE', 'MORE_SPACES', 'FEWER_SPACES', 'FULL', 'BLOCKED', 'UNAUTHORIZED')),
  vehicle_type TEXT CHECK (vehicle_type IN ('2W', '4W')),
  comment TEXT,
  client_fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_zone_created ON public.user_feedback(zone_id, created_at DESC);

-- 6. parking_incidents
CREATE TABLE IF NOT EXISTS public.parking_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  incident_type TEXT NOT NULL CHECK (incident_type IN ('OBSTRUCTION', 'UNAUTHORIZED_PARKING', 'TEMPORARY_CLOSURE', 'CONFLICT_FLAG')),
  severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED', 'DISMISSED')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_zone_status ON public.parking_incidents(zone_id, status);

-- 7. availability_snapshots
CREATE TABLE IF NOT EXISTS public.availability_snapshots (
  zone_id UUID PRIMARY KEY REFERENCES public.parking_zones(id) ON DELETE CASCADE,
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
CREATE TABLE IF NOT EXISTS public.parking_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_code TEXT UNIQUE NOT NULL,
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('2W', '4W')),
  vehicle_number TEXT NOT NULL,
  duration_hours INTEGER NOT NULL CHECK (duration_hours IN (1, 2)),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CANCELLED')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  is_demonstration BOOLEAN NOT NULL DEFAULT TRUE,
  legal_notice TEXT NOT NULL DEFAULT 'SidePark Demonstration Pass — Availability Claim Recorded. Not an official NMC permit or challan exemption.'
);

CREATE INDEX IF NOT EXISTS idx_passes_zone_status ON public.parking_passes(zone_id, status);
CREATE INDEX IF NOT EXISTS idx_passes_user ON public.parking_passes(user_id);
CREATE INDEX IF NOT EXISTS idx_passes_vehicle ON public.parking_passes(vehicle_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_passes_unique_active_vehicle
  ON public.parking_passes(vehicle_number) WHERE status = 'ACTIVE';

-- 9. steward_logs
CREATE TABLE IF NOT EXISTS public.steward_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id UUID NOT NULL REFERENCES public.parking_zones(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'WHATSAPP_SIM', 'MISSED_CALL_SIM')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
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

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- 11. policy_rules
CREATE TABLE IF NOT EXISTS public.policy_rules (
  id TEXT PRIMARY KEY,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  p1_p2_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  p1_p2_mode TEXT NOT NULL DEFAULT 'AUTO_ODD_EVEN' CHECK (p1_p2_mode IN ('AUTO_ODD_EVEN', 'FORCE_P1_ODD', 'FORCE_P2_EVEN', 'DISABLED')),
  p1_p2_description TEXT NOT NULL,
  residential_zone_id UUID REFERENCES public.parking_zones(id),
  residential_start_hour INTEGER NOT NULL DEFAULT 11 CHECK (residential_start_hour BETWEEN 0 AND 23),
  residential_end_hour INTEGER NOT NULL DEFAULT 18 CHECK (residential_end_hour BETWEEN 0 AND 23),
  residential_outside_status TEXT NOT NULL DEFAULT 'RESIDENTS_ONLY',
  is_simulated_default BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. junction_qr_codes
CREATE TABLE IF NOT EXISTS public.junction_qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cluster_id TEXT NOT NULL CHECK (cluster_id IN ('sitabuldi', 'dharampeth', 'sadar')),
  zone_id UUID REFERENCES public.parking_zones(id) ON DELETE SET NULL,
  junction_label TEXT NOT NULL,
  deep_link_path TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

