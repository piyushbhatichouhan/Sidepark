'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import type { ZoneWithAvailability } from '@/types/sidepark';
import { ParallaxStoryDeck } from '@/components/landing/ParallaxStoryDeck';
import { ImpactSimulator } from '@/components/landing/ImpactSimulator';

const Junction3DScene = dynamic(
  () => import('@/components/landing/Junction3DScene').then((m) => m.Junction3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center rounded-xl border border-[#2B352D] bg-[#0B0F17] text-sm text-[#A2AEA3] sm:h-[440px]">
        Initializing 3D Nagpur junction scene...
      </div>
    ),
  }
);

export default function TwinPage() {
  const { subscribe } = useRealtime();
  const [twinMode, setTwinMode] = useState<'BEFORE' | 'AFTER'>('AFTER');
  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );

  const loadZones = useCallback(async () => {
    try {
      const res = await api.getZones({ includeBaseline: false });
      setZones(res.zones);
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

  const approvedOpenSpaces = useMemo(() => {
    const approved = zones.filter((z) => z.authorization_status === 'APPROVED');
    if (approved.length === 0) return 0;
    return approved.reduce(
      (sum, z) => sum + z.snapshot.claimable_2w + z.snapshot.claimable_4w,
      0
    );
  }, [zones]);

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] text-[var(--sp-text)]">
      <Navbar storageMode={storageMode} />

      <section className="bg-[#0B0F17] py-10 text-[#E8EDE6]">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-semibold sm:text-3xl">
                Nagpur Junction 3D Digital Twin
              </h1>
              <p className="mt-1 text-xs text-[#A2AEA3]">
                Signboard counter is connected live to approved side-lane availability ({approvedOpenSpaces} open bays).
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-lg border border-[#2B352D] bg-[#141A23] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setTwinMode('BEFORE')}
                  className={`rounded-md px-3 py-1.5 font-medium ${
                    twinMode === 'BEFORE' ? 'bg-[#EF4444] text-white' : 'text-[#A2AEA3]'
                  }`}
                >
                  Before SidePark
                </button>
                <button
                  type="button"
                  onClick={() => setTwinMode('AFTER')}
                  className={`rounded-md px-3 py-1.5 font-medium ${
                    twinMode === 'AFTER' ? 'bg-[#10B981] text-[#0B0F17]' : 'text-[#A2AEA3]'
                  }`}
                >
                  After SidePark
                </button>
              </div>
              <Link
                href="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#456B55] px-3.5 text-xs font-medium text-white"
              >
                Open Finder
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <Junction3DScene
            mode={twinMode}
            availableSpaces={approvedOpenSpaces}
            laneLabel="Sitabuldi · Modi Lanes"
          />
        </div>
      </section>

      <ParallaxStoryDeck liveOpenTotal={approvedOpenSpaces} />
      <ImpactSimulator />
    </div>
  );
}

