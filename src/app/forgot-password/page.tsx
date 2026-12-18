'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';

export default function ForgotPasswordPage() {
  const configured = isSupabaseBrowserConfigured();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error && error.status === 429) {
        setErrorMsg('Too many reset attempts. Please wait a moment before trying again.');
        return;
      }
      // Always show a neutral non-enumerating confirmation
      setSubmitted(true);
    } catch {
      setSubmitted(true);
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
            <KeyRound className="h-4 w-4" strokeWidth={1.5} />
            Account recovery
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.02em]">
            Forgot password
          </h1>
          <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
            Enter your email address to receive a password reset link.
          </p>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 px-3 py-2 text-xs text-[var(--sp-danger)]">
              {errorMsg}
            </div>
          )}

          {submitted ? (
            <div className="mt-5 rounded-lg border border-[var(--sp-success)]/40 bg-[var(--sp-success)]/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-[var(--sp-success)]" />
                Reset instructions sent
              </div>
              <p className="mt-1.5 text-[var(--sp-text-secondary)]">
                If an account exists for that email address, a password reset link has been sent.
              </p>
              <Link
                href="/login"
                className="mt-3 inline-flex h-9 items-center rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!configured}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!configured || busy}
                className="h-10 w-full rounded-lg bg-[var(--sp-primary)] text-sm font-medium text-[var(--sp-primary-fg)] disabled:opacity-50"
              >
                {busy ? 'Sending...' : 'Send reset link'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

