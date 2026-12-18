'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import { NAGPUR_CLUSTERS } from '@/lib/nagpur-geo';
import {
  TRAFFIC_SCENARIOS,
  applyTrafficScenarioToZones,
  buildItwariFallbackZones,
  type TrafficScenario,
} from '@/lib/nagpur-simulation';
import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';
import { ParallaxStoryDeck } from '@/components/landing/ParallaxStoryDeck';
import { ImpactSimulator } from '@/components/landing/ImpactSimulator';

const Junction3DScene = dynamic(
  () => import('@/components/landing/Junction3DScene').then((m) => m.Junction3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center rounded-xl border border-[var(--sp-border)] bg-[var(--sp-asphalt)] text-sm text-[#A2AEA3] sm:h-[440px]">
        Initializing 3D Nagpur junction scene...
      </div>
    ),
  }
);

export default function TwinPage() {
  const { subscribe } = useRealtime();
  const [twinMode, setTwinMode] = useState<'BEFORE' | 'AFTER'>('AFTER');
  const [clusterId, setClusterId] = useState<ClusterSlug>('sitabuldi');
  const [scenario, setScenario] = useState<TrafficScenario>('EVENING_PEAK');
  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sp_cluster');
      if (saved === 'sitabuldi' || saved === 'dharampeth' || saved === 'sadar' || saved === 'itwari') {
        setClusterId(saved);
      }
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

  const handleSelectScenario = (sc: TrafficScenario) => {
    setScenario(sc);
    try {
      localStorage.setItem('sp_scenario', sc);
    } catch {
      // ignore
    }
  };

  const handleSelectCluster = (slug: ClusterSlug) => {
    setClusterId(slug);
    try {
      localStorage.setItem('sp_cluster', slug);
    } catch {
      // ignore
    }
  };

  const loadZones = useCallback(async () => {
    try {
      const res = await api.getZones({ includeBaseline: false });
      const hasItwari = res.zones.some((z) => z.cluster_id === 'itwari');
      setZones(hasItwari ? res.zones : [...res.zones, ...buildItwariFallbackZones()]);
      setStorageMode(res.storage_mode);
    } catch {
      // keep default fallback until API responds
    }
  }, []);

  useEffect(() => {
    loadZones();
    return subscribe(() => {
      loadZones();
    });
  }, [loadZones, subscribe]);

  const effectiveZones = useMemo(
    () => applyTrafficScenarioToZones(zones, scenario),
    [zones, scenario]
  );

  const clusterZones = useMemo(
    () =>
      effectiveZones.filter(
        (z) =>
          z.cluster_id === clusterId &&
          z.zone_kind === 'GEOGRAPHIC_LANE' &&
          z.authorization_status === 'APPROVED' &&
          z.snapshot.availability_state !== 'UNKNOWN'
      ),
    [effectiveZones, clusterId]
  );

  const clusterOpenSpaces = useMemo(
    () =>
      clusterZones.reduce(
        (sum, z) => sum + z.snapshot.claimable_2w + z.snapshot.claimable_4w,
        0
      ),
    [clusterZones]
  );

  const approvedOpenSpaces = useMemo(() => {
    const approved = effectiveZones.filter(
      (z) => z.authorization_status === 'APPROVED' && z.snapshot.availability_state !== 'UNKNOWN'
    );
    if (approved.length === 0) return 0;
    return approved.reduce(
      (sum, z) => sum + z.snapshot.claimable_2w + z.snapshot.claimable_4w,
      0
    );
  }, [effectiveZones]);

  const activeCluster = NAGPUR_CLUSTERS[clusterId];

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] text-[var(--sp-text)]">
      <Navbar storageMode={storageMode} />

      <section className="bg-[var(--sp-asphalt)] py-10 text-[#E8EDE6]">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-semibold sm:text-3xl">
                Nagpur Junction 3D Digital Twin
              </h1>
              <p className="mt-1 text-xs text-[#A2AEA3] tabular-nums">
                {activeCluster.name} ({activeCluster.landmark}) ·{' '}
                <strong className="text-[#10B981]">{clusterOpenSpaces}</strong> open bays in area ({approvedOpenSpaces} citywide)
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
              <div className="inline-flex flex-1 rounded-lg border border-[#2B352D] bg-[#141A23] p-1 text-xs sm:flex-none">
                <button
                  type="button"
                  onClick={() => setTwinMode('BEFORE')}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 font-medium sm:flex-none sm:py-1.5 ${
                    twinMode === 'BEFORE' ? 'bg-[var(--sp-congestion)] text-white' : 'text-[#A2AEA3]'
                  }`}
                >
                  Before SidePark
                </button>
                <button
                  type="button"
                  onClick={() => setTwinMode('AFTER')}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 font-medium sm:flex-none sm:py-1.5 ${
                    twinMode === 'AFTER' ? 'bg-[var(--sp-emerald)] text-[var(--sp-asphalt)]' : 'text-[#A2AEA3]'
                  }`}
                >
                  After SidePark
                </button>
              </div>
              <Link
                href={`/?zone=${clusterId}`}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--sp-primary)] px-3.5 text-xs font-medium text-[var(--sp-primary-fg)] sm:h-9"
              >
                Open Finder
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* 4 Nagpur Location Switcher + Scenario Sync */}
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center" role="group" aria-label="Nagpur cluster selector">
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
                    onClick={() => handleSelectCluster(slug)}
                    className={`inline-flex h-10 items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium transition-colors sm:h-9 sm:justify-start ${
                      active
                        ? 'border-[#9ABCA0] bg-[#456B55] text-white'
                        : 'border-[#2B352D] bg-[#141A23] text-[#BAC4BB] hover:border-[#456B55] hover:text-white'
                    }`}
                  >
                    <span>{c.name}</span>
                    <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] tabular-nums">
                      {openCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex max-w-full flex-nowrap overflow-x-auto rounded-lg border border-[#2B352D] bg-[#141A23] p-0.5 text-[11px] [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden" role="group" aria-label="Scenario selector">
              {TRAFFIC_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium transition-colors sm:py-1 ${
                    scenario === sc.id
                      ? 'bg-[#456B55] text-white'
                      : 'text-[#A2AEA3] hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <Junction3DScene
            mode={twinMode}
            availableSpaces={clusterOpenSpaces}
            laneLabel={`${activeCluster.name} · ${activeCluster.landmark}`}
          />
        </div>
      </section>

      <ParallaxStoryDeck liveOpenTotal={approvedOpenSpaces} />
      <ImpactSimulator />
    </div>
  );
}

