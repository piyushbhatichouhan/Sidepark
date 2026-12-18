'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Lock, AlertCircle } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/driver/dashboard';
  const queryError = searchParams.get('error');

  const configured = isSupabaseBrowserConfigured();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    queryError === 'account_suspended'
      ? 'This account has been suspended by an administrator.'
      : queryError === 'verification_failed'
        ? 'Email verification link was invalid or expired. Please try again.'
        : null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setErrorMsg('Please verify your email address from the confirmation link before signing in.');
        } else if (error.message.toLowerCase().includes('invalid login')) {
          setErrorMsg('Incorrect email or password. Please check your credentials.');
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      const explicitRedirect = searchParams.get('redirect');
      let target =
        explicitRedirect && explicitRedirect.startsWith('/') && !explicitRedirect.startsWith('//')
          ? explicitRedirect
          : '/driver/dashboard';

      if (!explicitRedirect) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();
          if (prof?.role === 'ADMIN') target = '/nmc-admin';
          else if (prof?.role === 'SHOPKEEPER') target = '/steward';
          else if (prof?.role === 'VOLUNTEER') target = '/volunteer';
        }
      }

      router.push(target);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] text-[var(--sp-text)]">
      <Navbar />
      <main className="mx-auto flex max-w-md flex-col px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--sp-primary)]">
            <Lock className="h-4 w-4" strokeWidth={1.5} />
            SidePark Operations
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.02em]">
            Staff &amp; Admin Sign in
          </h1>
          <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
            For Volunteers, Shopkeepers, and NMC / Traffic Police Administrators managing lane
            data. Drivers do not need an account.
          </p>

          {(!configured || queryError === 'supabase_not_configured') && (
            <div className="mt-4 rounded-lg border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 p-3.5 text-xs text-[var(--sp-text)]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 text-[var(--sp-warning)]" />
                Supabase Authentication Not Configured
              </div>
              <p className="mt-1 text-[var(--sp-text-secondary)]">
                Set <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{' '}
                <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in{' '}
                <code className="font-mono">.env.local</code> to enable real authentication. Public
                parking discovery on <Link href="/find" className="underline">/find</Link> remains
                accessible without login.
              </p>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 px-3 py-2.5 text-xs text-[var(--sp-danger)]"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!configured}
                placeholder="name@example.com"
                className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-base text-[var(--sp-text)] focus-visible:border-[var(--sp-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sp-primary)] disabled:opacity-50 sm:text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-[var(--sp-primary)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!configured}
                  className="h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] pl-3 pr-10 text-base text-[var(--sp-text)] focus-visible:border-[var(--sp-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sp-primary)] disabled:opacity-50 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 text-[var(--sp-text-muted)] hover:text-[var(--sp-text)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!configured || busy}
              className="h-10 w-full rounded-lg bg-[var(--sp-primary)] text-sm font-medium text-[var(--sp-primary-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="mt-5 space-y-2 border-t border-[var(--sp-border)] pt-4 text-center text-xs text-[var(--sp-text-secondary)]">
            <div>
              New volunteer or shopkeeper?{' '}
              <Link href="/register" className="font-medium text-[var(--sp-primary)] hover:underline">
                Register for operations access
              </Link>
            </div>
            <div>
              <Link href="/" className="text-[var(--sp-text-muted)] underline hover:text-[var(--sp-text)]">
                Looking for parking? Open public finder
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--sp-bg)] p-6 text-sm text-[var(--sp-text-muted)]">
          Loading sign in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

