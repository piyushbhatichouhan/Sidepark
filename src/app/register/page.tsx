'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { UserPlus, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';

export default function RegisterPage() {
  const configured = isSupabaseBrowserConfigured();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const validatePassword = (pw: string): string | null => {
    if (pw.length < 8) return 'Password must be at least 8 characters long.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
      return 'Password must contain at least one letter and one number.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    const pwErr = validatePassword(password);
    if (pwErr) {
      setErrorMsg(pwErr);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = window.location.origin;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/driver/dashboard`,
          data: {
            full_name: fullName.trim(),
          },
        },
      });

      if (error) {
        if (error.message.toLowerCase().includes('already registered')) {
          setErrorMsg('An account with this email already exists. Please sign in instead.');
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
        return;
      }

      setSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed');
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
            <UserPlus className="h-4 w-4" strokeWidth={1.5} />
            Operations Onboarding
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.02em]">
            Register as Contributor
          </h1>
          <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
            Register and verify your email, then an NMC Administrator will assign your Shopkeeper
            or Volunteer role and parking lanes.
          </p>

          {!configured && (
            <div className="mt-4 rounded-lg border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 p-3 text-xs">
              Supabase environment variables are not configured. Registration requires a connected
              Supabase project.
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 px-3 py-2.5 text-xs text-[var(--sp-danger)]">
              {errorMsg}
            </div>
          )}

          {success ? (
            <div className="mt-5 rounded-lg border border-[var(--sp-success)]/40 bg-[var(--sp-success)]/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[var(--sp-text)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--sp-success)]" />
                Verification email sent
              </div>
              <p className="mt-1.5 text-[var(--sp-text-secondary)]">
                We sent a confirmation link to <strong>{email}</strong>. Open that link to verify
                your account and sign in.
              </p>
              <Link
                href="/login"
                className="mt-3 inline-flex h-9 items-center rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!configured}
                  placeholder="Aarav Deshmukh"
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!configured}
                  placeholder="name@example.com"
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="reg-pw" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Password (min 8 chars, letter + number)
                </label>
                <div className="relative mt-1">
                  <input
                    id="reg-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={!configured}
                    className="h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] pl-3 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 text-[var(--sp-text-muted)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reg-pw2" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Confirm password
                </label>
                <input
                  id="reg-pw2"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={!configured}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={!configured || busy}
                className="h-10 w-full rounded-lg bg-[var(--sp-primary)] text-sm font-medium text-[var(--sp-primary-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'Creating account...' : 'Create account'}
              </button>
            </form>
          )}

          <div className="mt-5 border-t border-[var(--sp-border)] pt-4 text-center text-xs text-[var(--sp-text-secondary)]">
            Already registered?{' '}
            <Link href="/login" className="font-medium text-[var(--sp-primary)] hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

