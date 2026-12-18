'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Navigation,
  Clock,
  ShieldCheck,
  AlertTriangle,
  MessageSquarePlus,
  Check,
  Globe,
  Bike,
  Car,
  ChevronDown,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import { DRIVER_I18N } from '@/lib/i18n';
import { NAGPUR_CLUSTERS } from '@/lib/nagpur-geo';
import {
  applyTrafficScenarioToZones,
  buildItwariFallbackZones,
  type TrafficScenario,
} from '@/lib/nagpur-simulation';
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

const AreaTrafficVisuals = dynamic(
  () => import('@/components/driver/AreaTrafficVisuals').then((m) => m.AreaTrafficVisuals),
  { ssr: false }
);

const HomeTwinShowcase = dynamic(
  () => import('@/components/landing/HomeTwinShowcase').then((m) => m.HomeTwinShowcase),
  { ssr: false }
);

const ParallaxStoryDeck = dynamic(
  () => import('@/components/landing/ParallaxStoryDeck').then((m) => m.ParallaxStoryDeck),
  { ssr: false }
);

function getBadgeStyle(state: string): string {
  switch (state) {
    case 'AVAILABLE':
      return 'bg-[var(--sp-status-ok-bg)] text-[var(--sp-status-ok-fg)] border-[var(--sp-status-ok-border)]';
    case 'LIMITED':
      return 'bg-[var(--sp-status-warn-bg)] text-[var(--sp-status-warn-fg)] border-[var(--sp-status-warn-border)]';
    case 'FULL':
    case 'TEMPORARILY_CLOSED':
      return 'bg-[var(--sp-status-bad-bg)] text-[var(--sp-status-bad-fg)] border-[var(--sp-status-bad-border)]';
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
  const pathname = usePathname();
  const isHome = pathname === '/';
  const reducedMotion = useReducedMotion();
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
  const [scenario, setScenario] = useState<TrafficScenario>('EVENING_PEAK');

  useEffect(() => {
    try {
      const savedSc = localStorage.getItem('sp_scenario');
      if (
        savedSc === 'LIVE' ||
        savedSc === 'MORNING' ||
        savedSc === 'AFTERNOON' ||
        savedSc === 'EVENING_PEAK' ||
        savedSc === 'WEEKEND'
      ) {
        setScenario(savedSc);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('sp_scenario', scenario);
    } catch {
      // ignore
    }
  }, [scenario]);

  const effectiveZones = useMemo(
    () => applyTrafficScenarioToZones(zones, scenario),
    [zones, scenario]
  );

  const t = DRIVER_I18N[lang];

  const loadZones = useCallback(async () => {
    try {
      const res = await api.getZones({ includeBaseline: false });
      const hasItwari = res.zones.some((z) => z.cluster_id === 'itwari');
      setZones(hasItwari ? res.zones : [...res.zones, ...buildItwariFallbackZones()]);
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

  // Honor QR deep link parameters (?junction=<id>&zone=Sitabuldi) or saved cluster
  useEffect(() => {
    const zoneParam = searchParams.get('zone')?.toLowerCase();
    const junctionParam = searchParams.get('junction');
    if (
      zoneParam === 'sitabuldi' ||
      zoneParam === 'dharampeth' ||
      zoneParam === 'sadar' ||
      zoneParam === 'itwari'
    ) {
      setClusterId(zoneParam);
    } else {
      try {
        const saved = localStorage.getItem('sp_cluster');
        if (saved === 'sitabuldi' || saved === 'dharampeth' || saved === 'sadar' || saved === 'itwari') {
          setClusterId(saved);
        }
      } catch {
        // ignore
      }
    }
    if (junctionParam) {
      setSelectedZoneId(junctionParam);
    }
  }, [searchParams]);

  useEffect(() => {
    try {
      localStorage.setItem('sp_cluster', clusterId);
    } catch {
      // ignore
    }
  }, [clusterId]);

  // Filter strictly to APPROVED geographic lanes in selected cluster & matching vehicle capacity,
  // sorted so open available lanes with shortest walk appear first.
  const recommendedZones = useMemo(() => {
    const stateRank = (s: string) => {
      if (s === 'AVAILABLE') return 0;
      if (s === 'LIMITED') return 1;
      if (s === 'UNKNOWN') return 2;
      return 3;
    };
    return effectiveZones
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
  }, [effectiveZones, clusterId, vehicleFilter]);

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

  const clusterTotals = useMemo(() => {
    return recommendedZones.reduce(
      (acc, z) => {
        if (z.snapshot.availability_state !== 'UNKNOWN') {
          acc.open2w += z.snapshot.claimable_2w;
          acc.open4w += z.snapshot.claimable_4w;
        }
        if (z.snapshot.availability_state === 'AVAILABLE' || z.snapshot.availability_state === 'LIMITED') {
          acc.openLanes += 1;
        }
        return acc;
      },
      { open2w: 0, open4w: 0, openLanes: 0 }
    );
  }, [recommendedZones]);

  useEffect(() => {
    if (!feedbackZone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFeedbackZone(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feedbackZone]);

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
        {/* Top bar: Animated headline reveal + Language switcher */}
        <div className="flex flex-col gap-3 border-b border-[var(--sp-border)] pb-4 md:flex-row md:items-end md:justify-between">
          <div className="overflow-hidden">
            <motion.h1
              initial={reducedMotion ? false : { y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-xl font-semibold tracking-[-0.02em] sm:text-3xl"
            >
              {t.pageTitle}
            </motion.h1>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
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
                    className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${lang === item.code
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
                className={`rounded-md px-3 py-1.5 font-medium ${mobileView === 'LIST'
                  ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                  : 'text-[var(--sp-text-secondary)]'
                  }`}
              >
                {t.listLabel} ({recommendedZones.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileView('MAP')}
                className={`rounded-md px-3 py-1.5 font-medium ${mobileView === 'MAP'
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
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              {(['sitabuldi', 'dharampeth', 'sadar', 'itwari'] as ClusterSlug[]).map((slug) => {
                const c = NAGPUR_CLUSTERS[slug];
                const active = clusterId === slug;
                const openCount = effectiveZones
                  .filter(
                    (z) =>
                      z.cluster_id === slug &&
                      z.zone_kind === 'GEOGRAPHIC_LANE' &&
                      z.authorization_status === 'APPROVED' &&
                      z.snapshot.availability_state !== 'UNKNOWN'
                  )
                  .reduce((sum, z) => sum + z.snapshot.claimable_2w + z.snapshot.claimable_4w, 0);
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => {
                      setClusterId(slug);
                      setSelectedZoneId(null);
                    }}
                    className={`inline-flex h-11 items-center justify-between gap-2 rounded-lg border px-3 text-sm font-medium transition-colors sm:h-10 sm:px-3.5 ${active
                      ? 'border-[var(--sp-primary)] bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                      : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]'
                      }`}
                  >
                    <span>{c.name}</span>
                    {!loading && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--sp-elevated)] text-[var(--sp-text-secondary)]'
                          }`}
                      >
                        {openCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {!loading && recommendedZones.length > 0 && (
              <div className="hidden items-center gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-3 py-2 text-xs text-[var(--sp-text-secondary)] tabular-nums xl:inline-flex">
                <span className="h-2 w-2 rounded-full bg-[var(--sp-success)]" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-[var(--sp-text)]">{clusterTotals.open2w}</strong> 2W ·{' '}
                  <strong className="font-semibold text-[var(--sp-text)]">{clusterTotals.open4w}</strong> 4W open
                </span>
                <span className="text-[var(--sp-text-muted)]">
                  ({clusterTotals.openLanes}/{recommendedZones.length} lanes)
                </span>
              </div>
            )}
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
                className={`h-10 rounded-md px-3 font-medium transition-colors sm:h-8 ${vehicleFilter === opt.id
                  ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                  : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-Tap Best Slot & Exact Directions Banner (All Screen Sizes) */}
        {bestOpenZone && !loading && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sp-primary)]/40 bg-[var(--sp-surface)] px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--sp-secondary)] text-[var(--sp-primary)]">
                <Navigation className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--sp-primary)]">
                  <span>{t.bestOpenLabel}</span>
                  <span className="text-[var(--sp-text-muted)]">·</span>
                  <span className="tabular-nums">{bestOpenZone.walking_distance_m} m walk</span>
                </div>
                <div className="truncate font-display text-base font-semibold text-[var(--sp-text)]">
                  {bestOpenZone.name}
                </div>
              </div>
            </div>

            <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
              <div className="flex items-center gap-3 text-xs font-medium tabular-nums text-[var(--sp-text)]">
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sp-bg)] px-2.5 py-1.5 border border-[var(--sp-border)]">
                  <Bike className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
                  <strong>{bestOpenZone.snapshot.claimable_2w}</strong> 2W
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sp-bg)] px-2.5 py-1.5 border border-[var(--sp-border)]">
                  <Car className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
                  <strong>{bestOpenZone.snapshot.claimable_4w}</strong> 4W
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNavZone(bestOpenZone)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-semibold text-[var(--sp-primary-fg)] transition-opacity hover:opacity-90 sm:h-10"
              >
                <Navigation className="h-4 w-4" />
                {t.getDirections}
              </button>
            </div>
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
          <div
            className={`${mobileView === 'MAP' ? 'block' : 'hidden'} lg:sticky lg:top-[76px] lg:col-span-6 lg:block lg:self-start`}
          >
            <NagpurParkingMap
              clusterId={clusterId}
              zones={effectiveZones}
              selectedZoneId={selectedZoneId}
              onSelectZone={(id) => setSelectedZoneId(id)}
              onNavigate={(z) => setNavZone(z)}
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
          </div>

          <div className={`${mobileView === 'LIST' ? 'block' : 'hidden'} space-y-4 lg:col-span-6 lg:block`}>
            {loading ? (
              <div className="space-y-4" aria-busy="true" aria-label="Loading Nagpur side-lane availability">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-2">
                        <div className="h-5 w-48 animate-pulse rounded bg-[var(--sp-elevated)]" />
                        <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--sp-elevated)]" />
                      </div>
                      <div className="h-6 w-20 animate-pulse rounded-md bg-[var(--sp-elevated)]" />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-4">
                      <div className="h-14 animate-pulse rounded-lg bg-[var(--sp-elevated)]" />
                      <div className="h-14 animate-pulse rounded-lg bg-[var(--sp-elevated)]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sp-danger)]/40 bg-[var(--sp-surface)] p-5 text-sm text-[var(--sp-danger)]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    loadZones();
                  }}
                  className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]"
                >
                  Retry
                </button>
              </div>
            ) : recommendedZones.length === 0 ? (
              <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-secondary)]">
                {t.noApprovedLanes}
              </div>
            ) : (
              recommendedZones.map((zone) => {
                const snap = zone.snapshot;
                const isSelected = zone.id === selectedZoneId;
                const isBestMatch = bestOpenZone?.id === zone.id;
                const ratio2w =
                  zone.capacity_2w > 0 && snap.availability_state !== 'UNKNOWN'
                    ? Math.min(100, Math.round((snap.claimable_2w / zone.capacity_2w) * 100))
                    : 0;
                const ratio4w =
                  zone.capacity_4w > 0 && snap.availability_state !== 'UNKNOWN'
                    ? Math.min(100, Math.round((snap.claimable_4w / zone.capacity_4w) * 100))
                    : 0;

                return (
                  <article
                    key={zone.id}
                    tabIndex={0}
                    onClick={() => setSelectedZoneId(zone.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedZoneId(zone.id);
                      }
                    }}
                    className={`cursor-pointer rounded-xl border bg-[var(--sp-surface)] p-4 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sp-primary)] sm:p-5 ${isSelected
                      ? 'border-[var(--sp-accent)] ring-1 ring-[var(--sp-accent)]'
                      : isBestMatch
                        ? 'border-[var(--sp-primary)]/45 hover:border-[var(--sp-primary)]'
                        : 'border-[var(--sp-border)] hover:border-[var(--sp-primary)]/35'
                      }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-semibold text-[var(--sp-text)]">
                            {zone.name}
                          </h2>
                          {isBestMatch && (
                            <span className="rounded-md bg-[var(--sp-secondary)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sp-primary)]">
                              {t.bestOpenLabel}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--sp-text-secondary)] tabular-nums">
                          {zone.locality} · {t.walkMetres(zone.walking_distance_m)}
                        </p>
                      </div>

                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${getBadgeStyle(snap.availability_state)}`}
                      >
                        {t.statusLabels[snap.availability_state]}
                      </span>
                    </div>

                    {/* Separate 2W & 4W Counts (never collapsed when filtered) */}
                    <div className="mt-4 grid grid-cols-2 gap-4 border-y border-[var(--sp-border)] py-3">
                      {vehicleFilter !== '4W' && (
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-[var(--sp-text-muted)]">
                            <Bike className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.75} />
                            <span>{t.twoWheelerOpen}</span>
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[var(--sp-text)]">
                              {snap.availability_state === 'UNKNOWN' ? '?' : snap.claimable_2w}
                            </span>
                            <span className="text-xs text-[var(--sp-text-muted)]">
                              / {zone.capacity_2w}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sp-elevated)]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${ratio2w}%`,
                                backgroundColor:
                                  snap.availability_state === 'AVAILABLE'
                                    ? 'var(--sp-emerald)'
                                    : snap.availability_state === 'LIMITED'
                                      ? 'var(--sp-amber)'
                                      : 'var(--sp-primary)',
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {vehicleFilter !== '2W' && (
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-[var(--sp-text-muted)]">
                            <Car className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.75} />
                            <span>{t.fourWheelerOpen}</span>
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                            <span className="font-display text-2xl font-semibold text-[var(--sp-text)]">
                              {snap.availability_state === 'UNKNOWN' ? '?' : snap.claimable_4w}
                            </span>
                            <span className="text-xs text-[var(--sp-text-muted)]">
                              / {zone.capacity_4w}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sp-elevated)]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${ratio4w}%`,
                                backgroundColor:
                                  snap.availability_state === 'AVAILABLE'
                                    ? 'var(--sp-emerald)'
                                    : snap.availability_state === 'LIMITED'
                                      ? 'var(--sp-amber)'
                                      : 'var(--sp-primary)',
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Visual Trust & Freshness Chips */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--sp-text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[var(--sp-text-muted)]" strokeWidth={1.5} />
                        {formatAge(snap.last_verified_at)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ShieldCheck className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.5} />
                        {snap.confidence_score}% {snap.confidence_label}
                      </span>
                      <span className="text-[var(--sp-text-muted)]">{zone.operating_hours}</span>
                    </div>

                    {snap.conflict_flag && (
                      <div className="mt-2.5 flex items-start gap-1.5 rounded-md border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 px-2.5 py-1.5 text-xs text-[var(--sp-text)]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sp-warning)]" strokeWidth={1.5} />
                        <span>Needs verification</span>
                      </div>
                    )}

                    {(zone.restrictions.length > 0 ||
                      zone.delivery_drop_bays > 0 ||
                      snap.policy_status.p1_p2_active_rule !== 'NONE') && (
                        <details
                          className="mt-2.5 text-xs text-[var(--sp-text-secondary)]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-[var(--sp-text-muted)] hover:text-[var(--sp-text)]">
                            <span>Rules &amp; bays</span>
                            <ChevronDown className="h-3.5 w-3.5" />
                          </summary>
                          <div className="mt-1.5 space-y-1 border-l-2 border-[var(--sp-border)] pl-2.5">
                            {zone.delivery_drop_bays > 0 && (
                              <div>
                                Delivery drop ({zone.delivery_window_minutes}m):{' '}
                                <span className="tabular-nums font-medium text-[var(--sp-text)]">
                                  {zone.delivery_drop_available}/{zone.delivery_drop_bays} open
                                </span>
                              </div>
                            )}
                            {zone.restrictions.length > 0 && (
                              <div>{zone.restrictions.join(' · ')}</div>
                            )}
                            {snap.policy_status.p1_p2_active_rule !== 'NONE' && (
                              <div className="text-[var(--sp-primary)]">
                                {snap.policy_status.message}
                              </div>
                            )}
                          </div>
                        </details>
                      )}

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

      {isHome && (
        <>
          <HomeTwinShowcase
            availableSpaces={clusterTotals.open2w + clusterTotals.open4w}
            laneLabel={`${NAGPUR_CLUSTERS[clusterId].name} · ${bestOpenZone?.name ?? 'Side Lanes'}`}
          />
          <ParallaxStoryDeck liveOpenTotal={clusterTotals.open2w + clusterTotals.open4w} />
        </>
      )}

      <div id="area-visuals" className="mx-auto max-w-[1440px] px-3 sm:px-6">
        <AreaTrafficVisuals
          clusterId={clusterId}
          onSelectCluster={(cid) => {
            setClusterId(cid);
            setSelectedZoneId(null);
          }}
          scenario={scenario}
          onChangeScenario={setScenario}
          zones={effectiveZones}
        />
      </div>

      {/* In-App Turn-by-Turn Navigation System */}
      {navZone && <InAppNavigator zone={navZone} onClose={() => setNavZone(null)} />}

      <footer className="mt-8 border-t border-[var(--sp-border)] px-4 py-4 text-center text-[11px] text-[var(--sp-text-muted)]">
        SidePark Nagpur · {t.simAuthNotice} ·{' '}
        <Link href="/ops" className="underline hover:text-[var(--sp-text)]">
          Authorized Staff &amp; NMC Portal
        </Link>
      </footer>

      {/* Public Feedback Modal */}
      {feedbackZone && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${t.feedbackModalTitle} — ${feedbackZone.name}`}
          onClick={() => setFeedbackZone(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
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
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${feedbackType === ft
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
                  maxLength={500}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-2.5 text-base text-[var(--sp-text)] focus-visible:border-[var(--sp-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sp-primary)] sm:text-xs"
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

