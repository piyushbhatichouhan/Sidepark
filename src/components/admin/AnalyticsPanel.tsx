'use client';

import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import { Info } from 'lucide-react';
import type { AnalyticsSummary } from '@/types/sidepark';
import { useTheme } from '@/components/ThemeProvider';

export function AnalyticsPanel({ analytics }: { analytics: AnalyticsSummary }) {
  const { theme } = useTheme();
  const ex = analytics.executive;
  const sim = analytics.simulated_impact;

  const axisColor = theme === 'dark' ? '#A2AEA3' : '#788279';
  const gridColor = theme === 'dark' ? '#39443B' : '#E4E8E0';
  const tooltipBg = theme === 'dark' ? '#222B24' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#39443B' : '#E4E8E0';

  return (
    <div className="space-y-6">
      {/* Executive Operational Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Mapped lanes</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {ex.total_mapped_lanes}
          </div>
          <div className="mt-1 text-[11px] text-[var(--sp-text-secondary)]">
            {ex.approved_lanes} approved · {ex.pending_lanes} pending
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Total capacity</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {ex.total_capacity}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-[var(--sp-text-secondary)]">
            {ex.total_2w_capacity} 2W · {ex.total_4w_capacity} 4W
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Estimated open</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-[var(--sp-success)]">
            {ex.estimated_available_total}
          </div>
          <div className="mt-1 text-[11px] tabular-nums text-[var(--sp-text-secondary)]">
            {ex.estimated_available_2w} 2W · {ex.estimated_available_4w} 4W
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Driver accuracy</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {ex.driver_accuracy_pct !== null && ex.driver_accuracy_pct !== undefined
              ? `${ex.driver_accuracy_pct}%`
              : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[var(--sp-text-secondary)]">
            Confirmed by public feedback
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Reports today</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {ex.reports_today}
          </div>
          <div className="mt-1 text-[11px] text-[var(--sp-text-secondary)]">
            {ex.active_contributors} active contributors
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
          <div className="text-xs text-[var(--sp-text-muted)]">Open alerts</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-[var(--sp-warning)]">
            {(ex.open_incidents_count ?? 0) + ex.conflict_count + ex.stale_reports_count}
          </div>
          <div className="mt-1 text-[11px] text-[var(--sp-text-secondary)]">
            {ex.open_incidents_count ?? 0} incidents · {ex.conflict_count} conflicts ·{' '}
            {ex.stale_reports_count} stale
          </div>
        </div>
      </div>

      {/* Simulated Traffic Impact Indicators */}
      <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sp-border)] pb-3">
          <h2 className="font-display text-base font-semibold">
            Corridor Relief Estimates
          </h2>
          <span className="rounded border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 px-2.5 py-0.5 text-[11px] font-medium text-[var(--sp-text)]">
            {sim.label}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <div className="text-xs text-[var(--sp-text-muted)]">Kerbside vehicles cleared</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">
              {sim.kerbside_vehicles_cleared}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--sp-text-muted)]">Carriageway freed</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">
              {sim.carriageway_metres_freed} m
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--sp-text-muted)]">Est. search time saved</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">
              {sim.search_time_reduction_min} min
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--sp-text-muted)]">Side-lane utilization</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">
              {sim.side_lane_utilization_pct}%
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--sp-text-muted)]">Driver diversions</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">
              {sim.driver_diversion_count}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs text-[var(--sp-text-secondary)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sp-primary)]" strokeWidth={1.5} />
          <div>
            <strong className="font-medium text-[var(--sp-text)]">Verification basis:</strong>{' '}
            {sim.methodology_note} Field validation requires before-and-after manual kerbside
            counts at Variety Square, driver accuracy feedback sampling, and junction travel-time
            audits.
          </div>
        </div>
      </section>

      {/* Varied-width Recharts: Cluster Capacity vs Open + Activity Trend */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 lg:col-span-7">
          <h3 className="font-display text-sm font-semibold">
            Cluster Capacity vs Open Bays (Stored Records)
          </h3>
          <p className="mt-0.5 text-xs text-[var(--sp-text-muted)]">
            Separate 2W and 4W open bays across Sitabuldi, Dharampeth, and Sadar
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.cluster_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="cluster_name" stroke={axisColor} fontSize={12} />
                <YAxis stroke={axisColor} fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="capacity_2w" name="2W Capacity" fill="#9ABCA0" radius={[4, 4, 0, 0]} />
                <Bar dataKey="available_2w" name="2W Open" fill="#456B55" radius={[4, 4, 0, 0]} />
                <Bar dataKey="available_4w" name="4W Open" fill="#D9A66F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 lg:col-span-5">
          <h3 className="font-display text-sm font-semibold">
            Stored Steward &amp; Volunteer Reports (Last 6 Hours)
          </h3>
          <p className="mt-0.5 text-xs text-[var(--sp-text-muted)]">
            Aggregated directly from persisted availability report timestamps
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.hourly_activity}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="hour" stroke={axisColor} fontSize={12} />
                <YAxis stroke={axisColor} fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="reports"
                  name="Reports"
                  stroke="#456B55"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
