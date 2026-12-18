'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  Navigation,
  Clock,
  ShieldCheck,
  AlertTriangle,
  MessageSquarePlus,
  Check,
  Info,
  Globe,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import { DRIVER_I18N } from '@/lib/i18n';
import { NAGPUR_CLUSTERS } from '@/lib/nagpur-geo';
import type {
  ClusterSlug,
  LanguageCode,
  PublicFeedbackType,
  VehicleFilter,
  ZoneWithAvailability,
} from '@/types/sidepark';

const NagpurParkingMap = dynamic(
  () => import('@/components/map/NagpurParkingMap').then((m) => m.NagpurParkingMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] text-sm text-[var(--sp-text-muted)]">
        Loading Nagpur lane map...
      </div>
    ),
  }
);

const InAppNavigator = dynamic(
  () => import('@/components/map/InAppNavigator').then((m) => m.InAppNavigator),
  { ssr: false }
);

function getBadgeStyle(state: string): string {
  switch (state) {
    case 'AVAILABLE':
      return 'bg-[#10B981]/15 text-[#065F46] dark:text-[#6EE7B7] border-[#10B981]/30';
    case 'LIMITED':
      return 'bg-[#F59E0B]/15 text-[#92400E] dark:text-[#FCD34D] border-[#F59E0B]/30';
    case 'FULL':
    case 'TEMPORARILY_CLOSED':
      return 'bg-[#EF4444]/15 text-[#991B1B] dark:text-[#FCA5A5] border-[#EF4444]/30';
    default:
      return 'bg-[var(--sp-elevated)] text-[var(--sp-text-secondary)] border-[var(--sp-border)]';
  }
}

function formatAge(iso: string | null): string {
  if (!iso) return 'No recent verification';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

function FindParkingContent() {
  const searchParams = useSearchParams();
  const { subscribe, notifyLocalChange } = useRealtime();

  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lang, setLang] = useState<LanguageCode>('en');
  const [clusterId, setClusterId] = useState<ClusterSlug>('sitabuldi');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilter>('ALL');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);

  // Public feedback state
  const [feedbackZone, setFeedbackZone] = useState<ZoneWithAvailability | null>(null);
  const [feedbackType, setFeedbackType] = useState<PublicFeedbackType>('ACCURATE');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [navZone, setNavZone] = useState<ZoneWithAvailability | null>(null);
  const [mobileView, setMobileView] = useState<'LIST' | 'MAP'>('LIST');

  const t = DRIVER_I18N[lang];

  const loadZones = useCallback(async () => {
    try {
      const res = await api.getZones({ includeBaseline: false });
      setZones(res.zones);
      setStorageMode(res.storage_mode);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lanes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadZones();
    const unsub = subscribe(() => {
      loadZones();
    });
    return unsub;
  }, [loadZones, subscribe]);

  // Honor QR deep link parameters (?junction=<id>&zone=Sitabuldi)
  useEffect(() => {
    const zoneParam = searchParams.get('zone')?.toLowerCase();
    const junctionParam = searchParams.get('junction');
    if (zoneParam === 'sitabuldi' || zoneParam === 'dharampeth' || zoneParam === 'sadar') {
      setClusterId(zoneParam);
    }
    if (junctionParam) {
      setSelectedZoneId(junctionParam);
    }
  }, [searchParams]);

  // Filter strictly to APPROVED geographic lanes in selected cluster & matching vehicle capacity,
  // sorted so open available lanes with shortest walk appear first.
  const recommendedZones = useMemo(() => {
    const stateRank = (s: string) => {
      if (s === 'AVAILABLE') return 0;
      if (s === 'LIMITED') return 1;
      if (s === 'UNKNOWN') return 2;
      return 3;
    };
    return zones
      .filter((z) => {
        if (z.zone_kind !== 'GEOGRAPHIC_LANE') return false;
        if (z.cluster_id !== clusterId) return false;
        if (z.authorization_status !== 'APPROVED') return false;
        if (vehicleFilter === '2W' && z.capacity_2w <= 0) return false;
        if (vehicleFilter === '4W' && z.capacity_4w <= 0) return false;
        return true;
      })
      .sort((a, b) => {
        const ra = stateRank(a.snapshot.availability_state);
        const rb = stateRank(b.snapshot.availability_state);
        if (ra !== rb) return ra - rb;
        return a.walking_distance_m - b.walking_distance_m;
      });
  }, [zones, clusterId, vehicleFilter]);

  const bestOpenZone = useMemo(() => {
    return (
      recommendedZones.find((z) => {
        if (!z.snapshot.policy_status.is_permitted_now) return false;
        if (vehicleFilter === '2W') return z.snapshot.claimable_2w > 0;
        if (vehicleFilter === '4W') return z.snapshot.claimable_4w > 0;
        return z.snapshot.claimable_2w + z.snapshot.claimable_4w > 0;
      }) ?? null
    );
  }, [recommendedZones, vehicleFilter]);

  const activeMapZone = useMemo(
    () =>
      recommendedZones.find((z) => z.id === selectedZoneId) ??
      bestOpenZone ??
      recommendedZones[0] ??
      null,
    [recommendedZones, selectedZoneId, bestOpenZone]
  );

  const hiddenNonApprovedCount = useMemo(() => {
    return zones.filter(
      (z) =>
        z.zone_kind === 'GEOGRAPHIC_LANE' &&
        z.cluster_id === clusterId &&
        z.authorization_status !== 'APPROVED'
    ).length;
  }, [zones, clusterId]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackZone) return;
    setFeedbackBusy(true);
    setFeedbackBanner(null);
    try {
      let fp = 'browser-anon';
      try {
        fp = localStorage.getItem('sp_fp') || `drv-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('sp_fp', fp);
      } catch {
        // ignore
      }
      await api.submitFeedback({
        zone_id: feedbackZone.id,
        feedback_type: feedbackType,
        vehicle_type: vehicleFilter === 'ALL' ? null : vehicleFilter,
        comment: feedbackComment.trim() || null,
        client_fingerprint: fp,
      });
      setFeedbackBanner(`Thank you. Public feedback recorded for ${feedbackZone.name}.`);
      setFeedbackZone(null);
      setFeedbackComment('');
      notifyLocalChange('FEEDBACK_SUBMITTED', feedbackZone.id);
      await loadZones();
    } catch (err) {
      setFeedbackBanner(err instanceof Error ? err.message : 'Feedback submission failed');
    } finally {
      setFeedbackBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] pb-8 text-[var(--sp-text)]">
      <Navbar storageMode={storageMode} />

      <main className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6 sm:py-6">
        {/* Top bar: Compact on mobile + Language switcher */}
        <div className="flex flex-col gap-3 border-b border-[var(--sp-border)] pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-xl font-semibold tracking-[-0.02em] sm:text-3xl">
              {t.pageTitle}
            </h1>
            <p className="mt-1 hidden max-w-2xl text-sm text-[var(--sp-text-secondary)] sm:block">
              {t.pageSubtitle}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 md:justify-end">
            <div className="flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-[var(--sp-text-muted)]" strokeWidth={1.5} />
              <div
                className="inline-flex rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs"
                role="group"
                aria-label="Language selector"
              >
                {(
                  [
                    { code: 'en', label: 'EN' },
                    { code: 'hi', label: 'हिन्दी' },
                    { code: 'mr', label: 'मराठी' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                      lang === item.code
                        ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                        : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile List / Map Toggle */}
            <div className="inline-flex rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs lg:hidden">
              <button
                type="button"
                onClick={() => setMobileView('LIST')}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  mobileView === 'LIST'
                    ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                {t.listLabel} ({recommendedZones.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileView('MAP')}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  mobileView === 'MAP'
                    ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                {t.mapLabel}
              </button>
            </div>
          </div>
        </div>

        {/* Cluster & Vehicle Filter Controls — 44px touch targets */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {(['sitabuldi', 'dharampeth', 'sadar'] as ClusterSlug[]).map((slug) => {
              const c = NAGPUR_CLUSTERS[slug];
              const active = clusterId === slug;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => {
                    setClusterId(slug);
                    setSelectedZoneId(null);
                  }}
                  className={`h-11 rounded-lg border px-3 text-sm font-medium transition-colors sm:h-10 sm:px-3.5 ${
                    active
                      ? 'border-[var(--sp-primary)] bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                      : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>

          <div
            className="grid grid-cols-3 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs sm:inline-flex"
            role="group"
            aria-label="Vehicle type filter"
          >
            {(
              [
                { id: 'ALL', label: t.vehicleAll },
                { id: '2W', label: t.vehicle2W },
                { id: '4W', label: t.vehicle4W },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setVehicleFilter(opt.id)}
                className={`h-10 rounded-md px-3 font-medium transition-colors sm:h-8 ${
                  vehicleFilter === opt.id
                    ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                    : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-Tap Quick Navigate Strip on Mobile for Drivers on the Road */}
        {bestOpenZone && !loading && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--sp-primary)]/35 bg-[var(--sp-surface)] p-3 sm:hidden">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[var(--sp-primary)]">
                {t.bestOpenLabel} · {bestOpenZone.walking_distance_m} m
              </div>
              <div className="truncate font-display text-sm font-semibold">
                {bestOpenZone.name}
              </div>
              <div className="text-xs tabular-nums text-[var(--sp-text-secondary)]">
                {bestOpenZone.snapshot.claimable_2w} 2W · {bestOpenZone.snapshot.claimable_4w} 4W
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNavZone(bestOpenZone)}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-semibold text-[var(--sp-primary-fg)]"
            >
              <Navigation className="h-4 w-4" />
              {t.getDirections}
            </button>
          </div>
        )}

        {feedbackBanner && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2.5 text-sm">
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[var(--sp-success)]" />
              {feedbackBanner}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-xs text-[var(--sp-text-muted)] hover:text-[var(--sp-text)]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Map + Lane Cards Grid */}
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={`${mobileView === 'MAP' ? 'block' : 'hidden'} lg:col-span-6 lg:block`}>
            <NagpurParkingMap
              clusterId={clusterId}
              zones={zones}
              selectedZoneId={selectedZoneId}
              onSelectZone={(id) => setSelectedZoneId(id)}
            />

            {/* Floating Selected-Lane Action Bar in Mobile Map View */}
            {activeMapZone && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3.5 lg:hidden">
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold">
                    {activeMapZone.name}
                  </div>
                  <div className="mt-0.5 text-xs tabular-nums text-[var(--sp-text-secondary)]">
                    {activeMapZone.walking_distance_m}m · {activeMapZone.snapshot.claimable_2w} 2W ·{' '}
                    {activeMapZone.snapshot.claimable_4w} 4W
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNavZone(activeMapZone)}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-semibold text-[var(--sp-primary-fg)]"
                >
                  <Navigation className="h-4 w-4" />
                  {t.getDirections}
                </button>
              </div>
            )}

            {hiddenNonApprovedCount > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-3.5 py-2.5 text-xs text-[var(--sp-text-secondary)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sp-primary)]" strokeWidth={1.5} />
                <span>
                  {hiddenNonApprovedCount} lane(s) in {NAGPUR_CLUSTERS[clusterId].name} are
                  currently Pending, Rejected, or Temporarily Closed and are withheld from driver
                  recommendations.
                </span>
              </div>
            )}
          </div>

          <div className={`${mobileView === 'LIST' ? 'block' : 'hidden'} space-y-4 lg:col-span-6 lg:block`}>
            {loading ? (
              <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-muted)]">
                Loading Nagpur side-lane availability...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-[var(--sp-danger)]/40 bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-danger)]">
                {error}
              </div>
            ) : recommendedZones.length === 0 ? (
              <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-secondary)]">
                {t.noApprovedLanes}
              </div>
            ) : (
              recommendedZones.map((zone) => {
                const snap = zone.snapshot;
                const isSelected = zone.id === selectedZoneId;

                return (
                  <article
                    key={zone.id}
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={`rounded-xl border bg-[var(--sp-surface)] p-4 transition-colors sm:p-5 ${
                      isSelected
                        ? 'border-[var(--sp-accent)] ring-1 ring-[var(--sp-accent)]'
                        : 'border-[var(--sp-border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-semibold text-[var(--sp-text)]">
                            {zone.name}
                          </h2>
                          <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--sp-text-secondary)]">
                            {t.walkMetres(zone.walking_distance_m)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--sp-text-secondary)]">
                          {zone.locality} ·{' '}
                          <span className="tabular-nums">
                            {zone.latitude.toFixed(4)}, {zone.longitude.toFixed(4)}
                          </span>
                        </p>
                      </div>

                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${getBadgeStyle(snap.availability_state)}`}
                      >
                        {t.statusLabels[snap.availability_state]}
                      </span>
                    </div>

                    {/* Separate 2W & 4W Counts (never collapsed when filtered) */}
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      {vehicleFilter !== '4W' && (
                        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
                          <div className="text-xs text-[var(--sp-text-muted)]">
                            {t.twoWheelerOpen}
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[var(--sp-text)]">
                              {snap.availability_state === 'UNKNOWN' ? '?' : snap.claimable_2w}
                            </span>
                            <span className="text-xs text-[var(--sp-text-muted)]">
                              / {zone.capacity_2w} {t.totalSuffix}
                            </span>
                          </div>
                        </div>
                      )}

                      {vehicleFilter !== '2W' && (
                        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
                          <div className="text-xs text-[var(--sp-text-muted)]">
                            {t.fourWheelerOpen}
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[var(--sp-text)]">
                              {snap.availability_state === 'UNKNOWN' ? '?' : snap.claimable_4w}
                            </span>
                            <span className="text-xs text-[var(--sp-text-muted)]">
                              / {zone.capacity_4w} {t.totalSuffix}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {zone.delivery_drop_bays > 0 && (
                      <div className="mt-2.5 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-1.5 text-xs text-[var(--sp-text-secondary)]">
                        Delivery-drop zone ({zone.delivery_window_minutes} min max):{' '}
                        <span className="font-medium tabular-nums text-[var(--sp-text)]">
                          {zone.delivery_drop_available} / {zone.delivery_drop_bays} bays open
                        </span>{' '}
                        (excluded from ordinary capacity)
                      </div>
                    )}

                    {/* Freshness, Confidence, Conflict */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--sp-text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[var(--sp-text-muted)]" strokeWidth={1.5} />
                        {t.lastVerified}: {formatAge(snap.last_verified_at)} ({snap.freshness_category.replace('_', ' ').toLowerCase()})
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ShieldCheck className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.5} />
                        {t.confidenceLabel}: {snap.confidence_score}% ({snap.confidence_label})
                        {snap.source_breakdown[0] && (
                          <span className="text-[var(--sp-text-muted)]">
                            · {t.verifiedTrustBadge}: {snap.source_breakdown[0].reporter_name.split('(')[0].trim()}
                          </span>
                        )}
                      </span>
                    </div>

                    {snap.conflict_flag && (
                      <div className="mt-2.5 flex items-start gap-1.5 rounded-md border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 px-2.5 py-1.5 text-xs text-[var(--sp-text)]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sp-warning)]" strokeWidth={1.5} />
                        <span>Needs verification: {snap.conflict_summary}</span>
                      </div>
                    )}

                    {/* Restrictions, Hours & Simulated Auth label */}
                    <div className="mt-3 space-y-1 border-t border-[var(--sp-border)] pt-3 text-xs text-[var(--sp-text-secondary)]">
                      <div>
                        <span className="font-medium text-[var(--sp-text)]">{t.hoursLabel}:</span>{' '}
                        {zone.operating_hours}
                      </div>
                      {zone.restrictions.length > 0 && (
                        <div>
                          <span className="font-medium text-[var(--sp-text)]">
                            {t.restrictionsLabel}:
                          </span>{' '}
                          {zone.restrictions.join(' · ')}
                        </div>
                      )}
                      {snap.policy_status.p1_p2_active_rule !== 'NONE' && (
                        <div className="text-[var(--sp-primary)]">
                          {snap.policy_status.message}
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--sp-text-muted)]">
                        {t.simAuthNotice} ({zone.reference_number || 'Demo Record'})
                      </div>
                    </div>

                    {/* Actions — 44px mobile touch targets */}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNavZone(zone);
                        }}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-semibold text-[var(--sp-primary-fg)] transition-opacity hover:opacity-90 sm:h-9 sm:flex-none"
                      >
                        <Navigation className="h-3.5 w-3.5" strokeWidth={1.5} />
                        {t.getDirections}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFeedbackZone(zone);
                          setFeedbackType('ACCURATE');
                        }}
                        className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-3 text-xs font-medium text-[var(--sp-text-secondary)] hover:bg-[var(--sp-elevated)] hover:text-[var(--sp-text)] sm:h-9"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        {t.reportFeedback}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* In-App Turn-by-Turn Navigation System */}
      {navZone && <InAppNavigator zone={navZone} onClose={() => setNavZone(null)} />}

      <footer className="mt-8 border-t border-[var(--sp-border)] px-4 py-4 text-center text-[11px] text-[var(--sp-text-muted)]">
        SidePark Nagpur · Prototype availability data ·{' '}
        <Link href="/ops" className="underline hover:text-[var(--sp-text)]">
          Authorized Staff &amp; NMC Portal
        </Link>
      </footer>

      {/* Public Feedback Modal */}
      {feedbackZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-lg">
            <h2 className="font-display text-lg font-semibold text-[var(--sp-text)]">
              {t.feedbackModalTitle} — {feedbackZone.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
              {t.feedbackModalSubtitle}
            </p>

            <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                {(
                  [
                    'ACCURATE',
                    'MORE_SPACES',
                    'FEWER_SPACES',
                    'FULL',
                    'BLOCKED',
                    'UNAUTHORIZED',
                  ] as PublicFeedbackType[]
                ).map((ft) => (
                  <label
                    key={ft}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                      feedbackType === ft
                        ? 'border-[var(--sp-primary)] bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                        : 'border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-secondary)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="feedbackType"
                      checked={feedbackType === ft}
                      onChange={() => setFeedbackType(ft)}
                    />
                    <span>{t.feedbackOptions[ft]}</span>
                  </label>
                ))}
              </div>

              <div>
                <label
                  htmlFor="fb-comment"
                  className="block text-xs font-medium text-[var(--sp-text-secondary)]"
                >
                  {t.optionalNoteLabel}
                </label>
                <textarea
                  id="fb-comment"
                  rows={2}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-2.5 text-xs text-[var(--sp-text)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFeedbackZone(null)}
                  className="h-10 rounded-lg border border-[var(--sp-border)] px-3 text-xs font-medium text-[var(--sp-text-secondary)]"
                >
                  {t.cancelLabel}
                </button>
                <button
                  type="submit"
                  disabled={feedbackBusy}
                  className="h-10 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
                >
                  {feedbackBusy ? t.submittingLabel : t.submitFeedbackLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FindPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--sp-bg)] p-6 text-sm text-[var(--sp-text-muted)]">
          Loading driver parking finder...
        </div>
      }
    >
      <FindParkingContent />
    </Suspense>
  );
}

