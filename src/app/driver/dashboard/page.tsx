'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { User, CheckCircle2, ArrowRight } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { api } from '@/lib/api-client';
import type { DemoUserProfile } from '@/types/sidepark';

export default function DriverDashboardPage() {
  const [profile, setProfile] = useState<DemoUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const profRes = await api.getProfile();
      setProfile(profRes.profile);
      setFullName(profRes.profile.name);
      setPhone(profRes.profile.phone || '');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveNotice(null);
    try {
      const res = await api.updateProfile({ full_name: fullName, phone });
      setProfile(res.profile);
      setSaveNotice('Profile updated.');
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] pb-20 text-[var(--sp-text)] md:pb-6">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sp-border)] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              Account Profile
            </h1>
            <p className="mt-1 text-sm text-[var(--sp-text-secondary)]">
              SidePark is a free public service. Manage your contact details below.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
          >
            Find parking
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-muted)]">
            Loading profile...
          </div>
        ) : error ? (
          <div className="mt-6 rounded-xl border border-[var(--sp-danger)]/40 bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-danger)]">
            {error}
          </div>
        ) : (
          <section className="mt-6 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
            <div className="flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
              <User className="h-4 w-4 text-[var(--sp-primary)]" strokeWidth={1.5} />
              <h2 className="font-display text-base font-semibold">Profile settings</h2>
            </div>

            {profile && (
              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">Email</label>
                  <input
                    type="text"
                    disabled
                    value={profile.email}
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs text-[var(--sp-text-muted)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">Role</label>
                  <input
                    type="text"
                    disabled
                    value={profile.role}
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium text-[var(--sp-text-secondary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">Full name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">Phone number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-98XXX-XXXXX"
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm"
                  />
                </div>

                {saveNotice && (
                  <div className="flex items-center gap-1.5 text-xs text-[var(--sp-success)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {saveNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-lg bg-[var(--sp-primary)] px-5 text-xs font-medium text-[var(--sp-primary-fg)]"
                >
                  {saving ? 'Saving...' : 'Save profile'}
                </button>
              </form>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
