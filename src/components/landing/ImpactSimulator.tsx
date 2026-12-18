'use client';

import React, { useState } from 'react';
import { Sliders } from 'lucide-react';

export function ImpactSimulator() {
  const [mappedLanes, setMappedLanes] = useState(8);
  const [diversionPct, setDiversionPct] = useState(35);

  // Explicit, transparent illustrative assumptions (average 26 bays/lane, 2.4m kerb footprint/vehicle)
  const avgCapacityPerLane = 26;
  const totalMappedCapacity = mappedLanes * avgCapacityPerLane;
  const estimatedDiversions = Math.round((totalMappedCapacity * diversionPct) / 100);
  const carriagewayFreedM = Math.round(estimatedDiversions * 2.4);
  const sideLaneUtilizationPct = Math.min(92, Math.round(28 + diversionPct * 0.85));
  const searchTimeSavedMin = Number((1.2 + diversionPct * 0.09).toFixed(1));

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
      <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sp-border)] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--sp-primary)]">
              <Sliders className="h-4 w-4" strokeWidth={1.5} />
              Interactive Corridor Simulator
            </div>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em]">
              Model side-lane diversion impact
            </h2>
          </div>
          <span className="rounded-md border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 px-2.5 py-1 text-xs font-medium text-[var(--sp-text)]">
            SIMULATED / ILLUSTRATIVE MODEL
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div>
              <div className="flex justify-between text-sm">
                <label htmlFor="lanes-slider" className="font-medium">
                  Mapped side lanes
                </label>
                <span className="font-semibold tabular-nums">{mappedLanes} lanes</span>
              </div>
              <input
                id="lanes-slider"
                type="range"
                min={4}
                max={30}
                value={mappedLanes}
                onChange={(e) => setMappedLanes(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--sp-primary)]"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[var(--sp-text-muted)]">
                <span>4 (Sitabuldi pilot)</span>
                <span>30 (Citywide corridors)</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <label htmlFor="diversion-slider" className="font-medium">
                  Peak-hour driver diversion
                </label>
                <span className="font-semibold tabular-nums">{diversionPct}%</span>
              </div>
              <input
                id="diversion-slider"
                type="range"
                min={10}
                max={65}
                value={diversionPct}
                onChange={(e) => setDiversionPct(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--sp-primary)]"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[var(--sp-text-muted)]">
                <span>10% conservative</span>
                <span>65% high QR adoption</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-7">
            <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
              <div className="text-xs text-[var(--sp-text-muted)]">
                Carriageway potentially freed
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-[var(--sp-primary)]">
                {carriagewayFreedM} m
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
              <div className="text-xs text-[var(--sp-text-muted)]">
                Projected side-lane utilization
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {sideLaneUtilizationPct}%
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
              <div className="text-xs text-[var(--sp-text-muted)]">
                Est. search time reduction
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {searchTimeSavedMin} min
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
              <div className="text-xs text-[var(--sp-text-muted)]">
                Est. vehicle diversions / peak wave
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {estimatedDiversions}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-5 border-t border-[var(--sp-border)] pt-4 text-xs text-[var(--sp-text-muted)]">
          Transparent model assumptions: assumes 26 mixed 2W/4W spaces per mapped lane (matching the
          Nagpur seed average) and 2.4 metres of main-road kerb length cleared per diverted vehicle.
          No fuel or emissions savings are claimed without empirical corridor speed surveys.
        </p>
      </div>
    </section>
  );
}

