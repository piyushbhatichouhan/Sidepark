-- Migration 0002: Atomic RPC Functions & Strict Row Level Security Policies

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN' AND account_status = 'ACTIVE'
  );
$$;

-- Atomic parking slot claim with SELECT ... FOR UPDATE row-level lock
CREATE OR REPLACE FUNCTION public.claim_parking_slot(
  p_zone_id UUID,
  p_vehicle_type TEXT,
  p_vehicle_number TEXT,
  p_duration_hours INTEGER,
  p_pass_code TEXT,
  p_user_id UUID DEFAULT NULL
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
SET search_path = public
AS $$
DECLARE
  v_zone public.parking_zones%ROWTYPE;
  v_snap public.availability_snapshots%ROWTYPE;
  v_policy public.policy_rules%ROWTYPE;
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

  SELECT * INTO v_zone FROM public.parking_zones WHERE id = p_zone_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ZONE_NOT_FOUND';
  END IF;
  IF v_zone.authorization_status <> 'APPROVED' THEN
    RAISE EXCEPTION 'ZONE_NOT_APPROVED';
  END IF;
  IF v_zone.zone_kind = 'DEMONSTRATION_BASELINE' THEN
    RAISE EXCEPTION 'BASELINE_NOT_CLAIMABLE';
  END IF;

  SELECT * INTO v_policy FROM public.policy_rules WHERE id = 'default';
  IF v_zone.is_residential_micro_host THEN
    v_ist_hour := EXTRACT(HOUR FROM (v_now AT TIME ZONE COALESCE(v_policy.timezone, 'Asia/Kolkata')));
    IF v_ist_hour < COALESCE(v_zone.residential_start_hour, 11)
       OR v_ist_hour >= COALESCE(v_zone.residential_end_hour, 18) THEN
      RAISE EXCEPTION 'RESIDENTS_ONLY_WINDOW';
    END IF;
  END IF;

  SELECT * INTO v_snap FROM public.availability_snapshots WHERE zone_id = p_zone_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SNAPSHOT_NOT_FOUND';
  END IF;

  IF p_vehicle_type = '2W' THEN
    IF v_snap.claimable_2w <= 0 THEN
      RAISE EXCEPTION 'NO_2W_CAPACITY';
    END IF;
    UPDATE public.availability_snapshots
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
    UPDATE public.availability_snapshots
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

  INSERT INTO public.parking_passes (
    pass_code, zone_id, user_id, vehicle_type, vehicle_number, duration_hours, status, issued_at, expires_at
  ) VALUES (
    p_pass_code, p_zone_id, p_user_id, p_vehicle_type, UPPER(TRIM(p_vehicle_number)), p_duration_hours, 'ACTIVE', v_now, v_exp
  )
  RETURNING id, public.parking_passes.pass_code, public.parking_passes.issued_at, public.parking_passes.expires_at
  INTO v_pass_id, pass_code, issued_at, expires_at;

  pass_id := v_pass_id;

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
  VALUES (
    COALESCE(p_user_id::text, 'public-driver'),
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

-- Safe idempotent expired pass cleanup
CREATE OR REPLACE FUNCTION public.cleanup_expired_passes()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_rec IN
    SELECT p.id, p.zone_id, p.vehicle_type, z.capacity_2w, z.capacity_4w
    FROM public.parking_passes p
    JOIN public.parking_zones z ON z.id = p.zone_id
    WHERE p.status = 'ACTIVE' AND p.expires_at <= NOW()
    FOR UPDATE OF p SKIP LOCKED
  LOOP
    UPDATE public.parking_passes SET status = 'EXPIRED' WHERE id = v_rec.id;

    IF v_rec.vehicle_type = '2W' THEN
      UPDATE public.availability_snapshots
      SET claimable_2w = LEAST(v_rec.capacity_2w, claimable_2w + 1),
          active_passes_2w = GREATEST(0, active_passes_2w - 1),
          updated_at = NOW()
      WHERE zone_id = v_rec.zone_id;
    ELSE
      UPDATE public.availability_snapshots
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

-- Enable Row Level Security across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.steward_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.junction_qr_codes ENABLE ROW LEVEL SECURITY;

-- Profiles RLS: read own or admin; update only non-privileged fields on own row
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "profiles_update_own_safe_fields" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND account_status = (SELECT p.account_status FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE USING (public.is_admin());

-- Zones, snapshots, policy, QR: public read, admin write
CREATE POLICY "zones_public_read" ON public.parking_zones FOR SELECT USING (TRUE);
CREATE POLICY "zones_admin_write" ON public.parking_zones FOR ALL USING (public.is_admin());

CREATE POLICY "snapshots_public_read" ON public.availability_snapshots FOR SELECT USING (TRUE);
CREATE POLICY "snapshots_admin_write" ON public.availability_snapshots FOR ALL USING (public.is_admin());

CREATE POLICY "policy_public_read" ON public.policy_rules FOR SELECT USING (TRUE);
CREATE POLICY "policy_admin_write" ON public.policy_rules FOR ALL USING (public.is_admin());

CREATE POLICY "qr_public_read" ON public.junction_qr_codes FOR SELECT USING (TRUE);
CREATE POLICY "qr_admin_write" ON public.junction_qr_codes FOR ALL USING (public.is_admin());

-- Assignments: read own or admin, write admin only
CREATE POLICY "assignments_select_own_or_admin" ON public.parking_assignments
  FOR SELECT USING (profile_id = auth.uid() OR public.is_admin());
CREATE POLICY "assignments_admin_write" ON public.parking_assignments
  FOR ALL USING (public.is_admin());

-- Reports: read for authenticated/public discovery, insert ONLY for assigned active contributors or admin
CREATE POLICY "reports_read_all" ON public.availability_reports FOR SELECT USING (TRUE);
CREATE POLICY "reports_insert_assigned_only" ON public.availability_reports
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.parking_assignments pa
      JOIN public.profiles pr ON pr.id = pa.profile_id
      WHERE pa.profile_id = auth.uid()
        AND pa.zone_id = availability_reports.zone_id
        AND pa.active = TRUE
        AND pr.account_status = 'ACTIVE'
        AND pr.role IN ('SHOPKEEPER', 'VOLUNTEER')
    )
  );

-- Feedback: anyone can submit feedback, read all
CREATE POLICY "feedback_read_all" ON public.user_feedback FOR SELECT USING (TRUE);
CREATE POLICY "feedback_insert_public" ON public.user_feedback FOR INSERT WITH CHECK (TRUE);

-- Incidents & steward logs
CREATE POLICY "incidents_read_all" ON public.parking_incidents FOR SELECT USING (TRUE);
CREATE POLICY "incidents_admin_write" ON public.parking_incidents FOR ALL USING (public.is_admin());

CREATE POLICY "steward_logs_read_all" ON public.steward_logs FOR SELECT USING (TRUE);

-- Passes: user reads own passes, admin reads all
CREATE POLICY "passes_select_own_or_admin" ON public.parking_passes
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Audit logs: strictly admin read
CREATE POLICY "audit_admin_read" ON public.audit_logs
  FOR SELECT USING (public.is_admin());

