-- Migration 0004: Explicit Schema & Table Grants for Supabase API Roles
-- Ensures service_role, authenticated, and anon have schema/table privileges
-- while Row Level Security policies enforce per-row authorization.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT SELECT ON public.parking_zones, public.availability_snapshots, public.policy_rules,
  public.junction_qr_codes, public.availability_reports, public.user_feedback,
  public.parking_incidents, public.steward_logs TO anon;

GRANT INSERT ON public.user_feedback TO anon;
GRANT EXECUTE ON FUNCTION public.claim_parking_slot(UUID, TEXT, TEXT, INTEGER, TEXT, UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_passes() TO authenticated, service_role;

