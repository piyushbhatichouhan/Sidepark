'use client';

import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bike, Car, Clock3, FileText, Gauge } from 'lucide-react';
import {
  TRAFFIC_SCENARIOS,
  getAllAreasComparison,
  getAreaSimulation,
  type TrafficScenario,
} from '@/lib/nagpur-simulation';
import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';

interface AreaTrafficVisualsProps {
  clusterId: ClusterSlug;
  onSelectCluster: (clusterId: ClusterSlug) => void;
  scenario: TrafficScenario;
  onChangeScenario: (scenario: TrafficScenario) => void;
  zones: ZoneWithAvailability[];
}

export function AreaTrafficVisuals({
  clusterId,
  onSelectCluster,
  scenario,
  onChangeScenario,
  zones,
}: AreaTrafficVisualsProps) {
  const areaCap = useMemo(() => {
    const matching = zones.filter(
      (z) =>
        z.cluster_id === clusterId &&
        z.zone_kind === 'GEOGRAPHIC_LANE' &&
        z.authorization_status === 'APPROVED'
    );
    return matching.reduce((sum, z) => sum + z.total_capacity, 0) || 40;
  }, [zones, clusterId]);

  const sim = useMemo(
    () => getAreaSimulation(clusterId, scenario, areaCap),
    [clusterId, scenario, areaCap]
  );

  const areaComparison = useMemo(
    () => getAllAreasComparison(scenario, zones),
    [scenario, zones]
  );

  return (
    <section
      aria-label="Simulated Nagpur area vehicle load and NIT DCR Table-7 parking norms"
      className="mt-6 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 sm:p-5"
    >
      {/* Header + Time-of-Day Scenario Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sp-border)] pb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--sp-secondary)] text-[var(--sp-primary)]">
            <Gauge className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--sp-text)]">
              {sim.name} Vehicle Load &amp; NIT DCR 2015 Norms
            </h2>
            <p className="text-[11px] text-[var(--sp-text-muted)]">
              Simulated demand · {sim.zoneType} ({sim.dominantNormSr})
            </p>
          </div>
        </div>

        <div
          className="inline-flex w-full min-w-0 max-w-full flex-nowrap overflow-x-auto rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-0.5 text-xs [scrollbar-width:none] sm:w-auto sm:flex-wrap [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Time of day simulation"
        >
          {TRAFFIC_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => onChangeScenario(sc.id)}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                scenario === sc.id
                  ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                  : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]'
              }`}
            >
              <Clock3 className="h-3 w-3 opacity-80" />
              <span>{sc.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Compact Visual Metrics Row */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--sp-text-muted)]">
            <Bike className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
            <span>2-Wheelers</span>
          </div>
          <div className="mt-1 font-display text-xl font-semibold tabular-nums text-[var(--sp-text)]">
            {sim.twoWheelers}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--sp-text-muted)]">
            <Car className="h-3.5 w-3.5 text-[var(--sp-accent)]" />
            <span>4-Wheelers</span>
          </div>
          <div className="mt-1 font-display text-xl font-semibold tabular-nums text-[var(--sp-text)]">
            {sim.fourWheelers}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--sp-text-muted)]">
            <FileText className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
            <span>NIT Table-7 Req.</span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="font-display text-xl font-semibold text-[var(--sp-text)]">
              {sim.dcrRequiredTotal}
            </span>
            <span className="text-[11px] text-[var(--sp-text-muted)]">
              ({sim.dcrRequired2w} 2W · {sim.dcrRequired4w} 4W)
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
          <div className="flex items-center justify-between text-[11px] text-[var(--sp-text-muted)]">
            <span>Kerb Pressure</span>
            <span className="font-semibold tabular-nums text-[var(--sp-text)]">
              {sim.congestionIndex}%
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--sp-elevated)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${sim.congestionIndex}%`,
                backgroundColor:
                  sim.congestionIndex > 70
                    ? 'var(--sp-congestion)'
                    : sim.congestionIndex > 50
                      ? 'var(--sp-amber)'
                      : 'var(--sp-emerald)',
              }}
            />
          </div>
          <div className="mt-1 text-[10px] text-[var(--sp-text-muted)] tabular-nums">
            +{sim.cycles} cycles / e-rickshaws
          </div>
        </div>
      </div>

      {/* Side-by-Side Visual Charts */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: 4 Nagpur Areas Vehicle Comparison */}
        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--sp-text)]">
              Vehicles by Area (2W vs 4W)
            </span>
            <span className="text-[11px] text-[var(--sp-text-muted)]">Tap bar to switch area</span>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={areaComparison}
                onClick={(state) => {
                  const clicked = state?.activePayload?.[0]?.payload as
                    | { clusterId?: ClusterSlug }
                    | undefined;
                  if (clicked?.clusterId) {
                    onSelectCluster(clicked.clusterId);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
                <XAxis
                  dataKey="area"
                  tick={{ fontSize: 11, fill: 'var(--sp-text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'var(--sp-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--sp-surface)',
                    borderColor: 'var(--sp-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--sp-text)',
                  }}
                />
                <Bar
                  dataKey="twoWheelers"
                  name="2-Wheelers"
                  fill="var(--sp-primary)"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                />
                <Bar
                  dataKey="fourWheelers"
                  name="4-Wheelers"
                  fill="var(--sp-accent)"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Hourly Demand vs Side-Lane Capacity */}
        <div className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--sp-text)]">
              {sim.name} Hourly Flow vs Side-Lane Bays
            </span>
            <span className="text-[11px] tabular-nums text-[var(--sp-text-muted)]">
              Cap: {areaCap} bays
            </span>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sim.hourlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: 'var(--sp-text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'var(--sp-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--sp-surface)',
                    borderColor: 'var(--sp-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--sp-text)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="twoWheelers"
                  name="2W Vehicles"
                  stroke="var(--sp-primary)"
                  fill="var(--sp-primary)"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="fourWheelers"
                  name="4W Vehicles"
                  stroke="var(--sp-accent)"
                  fill="var(--sp-accent)"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="sideLaneCap"
                  name="SidePark Bays"
                  stroke="var(--sp-emerald)"
                  fill="none"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
