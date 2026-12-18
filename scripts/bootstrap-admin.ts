import { createClient } from '@supabase/supabase-js';

/**
 * CLI script to bootstrap the first Administrator account securely.
 * Usage:
 *   npx tsx --env-file=.env.local scripts/bootstrap-admin.ts admin@nagpur.gov.in
 */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Usage: npx tsx --env-file=.env.local scripts/bootstrap-admin.ts <registered-email>');
    process.exitCode = 1;
    return;
  }

  const rawUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const url = rawUrl?.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local.');
    process.exitCode = 1;
    return;
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Verify service-role capability first via auth.admin.listUsers
  const { data: usersData, error: adminErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 100,
  });

  if (adminErr) {
    console.error('Supabase Admin API error:', adminErr.message);
    console.error(
      'Check that SUPABASE_SERVICE_ROLE_KEY in .env.local is your project Service Role / Secret key (NOT the anon/publishable key).'
    );
    process.exitCode = 1;
    return;
  }

  const authUser = usersData?.users?.find((u) => u.email?.toLowerCase() === email);
  if (!authUser) {
    console.error(`No Supabase Auth user found for "${email}". Register at /register first.`);
    process.exitCode = 1;
    return;
  }

  const { error: upsertErr } = await supabase.from('profiles').upsert(
    {
      id: authUser.id,
      email,
      full_name:
        (authUser.user_metadata?.full_name as string | undefined) || email.split('@')[0],
      role: 'ADMIN',
      account_status: 'ACTIVE',
      badge_label: 'NMC Administrator',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (upsertErr) {
    console.error('Failed to promote user in profiles:', upsertErr.message);
    process.exitCode = 1;
    return;
  }

  await supabase.from('audit_logs').insert({
    actor_id: 'cli-bootstrap',
    actor_name: 'Bootstrap Admin CLI',
    actor_role: 'ADMIN',
    action: 'ADMIN_BOOTSTRAPPED',
    entity_type: 'profiles',
    entity_id: authUser.id,
    details: { email },
  });

  console.log(`Success: ${email} (id: ${authUser.id}) is now ADMIN.`);
}

main();
