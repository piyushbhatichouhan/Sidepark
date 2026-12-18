'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setErrorMsg('Password must be at least 8 characters and include a letter and number.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.push('/driver/dashboard');
      }, 1500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password');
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
            Set new password
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-semibold">Reset password</h1>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 px-3 py-2 text-xs text-[var(--sp-danger)]">
              {errorMsg}
            </div>
          )}

          {done ? (
            <div className="mt-4 rounded-lg border border-[var(--sp-success)]/40 bg-[var(--sp-success)]/10 p-3 text-xs">
              Password updated. Redirecting to your dashboard...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  New password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Confirm new password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!configured || busy}
                className="h-10 w-full rounded-lg bg-[var(--sp-primary)] text-sm font-medium text-[var(--sp-primary-fg)]"
              >
                {busy ? 'Updating...' : 'Update password'}
              </button>
            </form>
          )}
          <div className="mt-4 text-center text-xs">
            <Link href="/login" className="text-[var(--sp-primary)] hover:underline">
              Return to sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

