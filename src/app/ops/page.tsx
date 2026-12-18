import { redirect } from 'next/navigation';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase/server';

export default async function OpsPortalPage() {
  if (!isSupabaseServerConfigured()) {
    redirect('/login?error=supabase_not_configured&redirect=/ops');
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?redirect=/ops');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.role === 'ADMIN') redirect('/nmc-admin');
  if (profile?.role === 'VOLUNTEER') redirect('/volunteer');
  if (profile?.role === 'SHOPKEEPER') redirect('/steward');

  redirect('/unauthorized?required=SHOPKEEPER,VOLUNTEER,ADMIN&current=' + (profile?.role || 'DRIVER'));
}

