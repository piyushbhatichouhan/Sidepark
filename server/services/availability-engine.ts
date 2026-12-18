import type {
  AvailabilityReport,
  AvailabilitySnapshot,
  AvailabilityState,
  FreshnessCategory,
  ParkingPass,
  ParkingZone,
  PolicyRuleConfig,
  ReportSourceType,
  SourceContribution,
  UserFeedback,
} from '@/types/sidepark';
import { evaluateZonePolicy } from './policy-engine';

/**
 * Prototype source reliability assumptions (Section 5).
 * Not scientifically validated weights.
 */
export const SOURCE_RELIABILITY_WEIGHTS: Record<ReportSourceType, number> = {
  VOLUNTEER: 1.0,
  SHOPKEEPER: 0.8,
  PUBLIC: 0.5,
};

export function classifyFreshness(
  timestampIso: string | null,
  now: Date = new Date()
): { category: FreshnessCategory; factor: number; ageMinutes: number } {
  if (!timestampIso) {
    return { category: 'STALE', factor: 0.1, ageMinutes: 999 };
  }
  const ageMs = Math.max(0, now.getTime() - new Date(timestampIso).getTime());
  const ageMinutes = ageMs / 60000;

  if (ageMinutes <= 5) {
    return { category: 'VERY_FRESH', factor: 1.0, ageMinutes };
  }
  if (ageMinutes <= 15) {
    return { category: 'FRESH', factor: 0.75, ageMinutes };
  }
  if (ageMinutes <= 30) {
    return { category: 'AGING', factor: 0.45, ageMinutes };
  }
  return { category: 'STALE', factor: 0.15, ageMinutes };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeZoneSnapshot(
  zone: ParkingZone,
  reports: AvailabilityReport[],
  feedbacks: UserFeedback[],
  activePasses: ParkingPass[],
  policy: PolicyRuleConfig,
  now: Date = new Date()
): AvailabilitySnapshot {
  const policyStatus = evaluateZonePolicy(zone, policy, now);
  const zoneReports = reports
    .filter((r) => r.zone_id === zone.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Latest report per distinct reporter (deduplicating rapid repeat submissions)
  const latestByReporter = new Map<string, AvailabilityReport>();
  for (const rep of zoneReports) {
    const key = `${rep.source_type}:${rep.reporter_id || rep.reporter_name}`;
    if (!latestByReporter.has(key)) {
      latestByReporter.set(key, rep);
    }
  }

  // Incorporate recent public feedback (<= 20 min) as bounded directional signals
  const recentFeedback = feedbacks
    .filter((f) => f.zone_id === zone.id)
    .filter((f) => now.getTime() - new Date(f.created_at).getTime() <= 20 * 60000);

  const contributions: SourceContribution[] = [];
  for (const rep of latestByReporter.values()) {
    const freshness = classifyFreshness(rep.created_at, now);
    const sourceWeight = SOURCE_RELIABILITY_WEIGHTS[rep.source_type];
    const effectiveWeight = Number((sourceWeight * freshness.factor).toFixed(4));
    contributions.push({
      report_id: rep.id,
      source_type: rep.source_type,
      reporter_name: rep.reporter_name,
      reported_available_2w: clamp(rep.reported_available_2w, 0, zone.capacity_2w),
      reported_available_4w: clamp(rep.reported_available_4w, 0, zone.capacity_4w),
      source_weight: sourceWeight,
      freshness_factor: freshness.factor,
      effective_weight: effectiveWeight,
      freshness_category: freshness.category,
      created_at: rep.created_at,
      note: rep.note,
    });
  }

  const active2w = activePasses.filter(
    (p) => p.zone_id === zone.id && p.status === 'ACTIVE' && p.vehicle_type === '2W'
  ).length;
  const active4w = activePasses.filter(
    (p) => p.zone_id === zone.id && p.status === 'ACTIVE' && p.vehicle_type === '4W'
  ).length;

  const latestReport = zoneReports[0] ?? null;
  const latestFreshness = classifyFreshness(latestReport?.created_at ?? null, now);

  // Determine weighted vacancy separately for 2W and 4W
  let est2w = 0;
  let est4w = 0;

  if (contributions.length > 0) {
    let sumW2 = 0;
    let sumV2 = 0;
    let sumW4 = 0;
    let sumV4 = 0;

    for (const c of contributions) {
      sumW2 += c.effective_weight;
      sumV2 += c.reported_available_2w * c.effective_weight;
      sumW4 += c.effective_weight;
      sumV4 += c.reported_available_4w * c.effective_weight;
    }

    // Public feedback adjustments (weight 0.5 * freshness)
    for (const fb of recentFeedback) {
      const fbFresh = classifyFreshness(fb.created_at, now);
      const fbWeight = SOURCE_RELIABILITY_WEIGHTS.PUBLIC * fbFresh.factor;
      const base2w = latestReport ? latestReport.reported_available_2w : Math.floor(zone.capacity_2w / 2);
      const base4w = latestReport ? latestReport.reported_available_4w : Math.floor(zone.capacity_4w / 2);

      let adj2w = base2w;
      let adj4w = base4w;
      if (fb.feedback_type === 'FULL' || fb.feedback_type === 'BLOCKED') {
        adj2w = 0;
        adj4w = 0;
      } else if (fb.feedback_type === 'FEWER_SPACES') {
        adj2w = Math.max(0, base2w - 3);
        adj4w = Math.max(0, base4w - 1);
      } else if (fb.feedback_type === 'MORE_SPACES') {
        adj2w = Math.min(zone.capacity_2w, base2w + 2);
        adj4w = Math.min(zone.capacity_4w, base4w + 1);
      }

      if (fb.vehicle_type !== '4W') {
        sumW2 += fbWeight;
        sumV2 += adj2w * fbWeight;
      }
      if (fb.vehicle_type !== '2W') {
        sumW4 += fbWeight;
        sumV4 += adj4w * fbWeight;
      }
    }

    est2w = sumW2 > 0 ? clamp(Math.round(sumV2 / sumW2), 0, zone.capacity_2w) : 0;
    est4w = sumW4 > 0 ? clamp(Math.round(sumV4 / sumW4), 0, zone.capacity_4w) : 0;
  }

  // Confidence & conflict detection across recent (non-stale) contributor reports
  const activeContribs = contributions.filter((c) => c.freshness_category !== 'STALE');
  const resolvedCutoffMs = zone.conflict_resolved_at
    ? new Date(zone.conflict_resolved_at).getTime()
    : 0;
  const postResolutionContribs = activeContribs.filter(
    (c) => new Date(c.created_at).getTime() >= resolvedCutoffMs
  );
  let conflictFlag = false;
  let conflictSummary: string | null = null;

  if (postResolutionContribs.length >= 2) {
    const vals2w = postResolutionContribs.map((c) => c.reported_available_2w);
    const vals4w = postResolutionContribs.map((c) => c.reported_available_4w);
    const spread2w = Math.max(...vals2w) - Math.min(...vals2w);
    const spread4w = Math.max(...vals4w) - Math.min(...vals4w);
    const threshold2w = Math.max(4, Math.ceil(zone.capacity_2w * 0.25));
    const threshold4w = Math.max(2, Math.ceil(zone.capacity_4w * 0.3));

    if (spread2w >= threshold2w || spread4w >= threshold4w) {
      conflictFlag = true;
      conflictSummary = `Contributors disagree: 2W range ${Math.min(...vals2w)}–${Math.max(...vals2w)}, 4W range ${Math.min(...vals4w)}–${Math.max(...vals4w)}.`;
    }
  }

  // Also flag conflict if recent public feedback reports BLOCKED/FULL when contributors report > 3 spaces
  const blockedOrFullFeedback = recentFeedback.filter(
    (f) => f.feedback_type === 'BLOCKED' || f.feedback_type === 'FULL'
  );
  if (!conflictFlag && blockedOrFullFeedback.length > 0 && est2w + est4w > 3) {
    conflictFlag = true;
    conflictSummary = `Recent driver feedback flagged lane as ${blockedOrFullFeedback[0].feedback_type.toLowerCase()} while stewards report ${est2w} 2W / ${est4w} 4W open.`;
  }

  // Obstruction is active if a report within 45 min flagged obstruction and no newer clearing report superseded it
  const latestNonPublic = zoneReports[0];
  const recentObstruction =
    latestNonPublic &&
    latestNonPublic.is_obstruction &&
    now.getTime() - new Date(latestNonPublic.created_at).getTime() <= 45 * 60000
      ? latestNonPublic
      : undefined;

  // Claimable spaces = estimated spaces minus active demonstration passes (never negative)
  const claimable2w = clamp(est2w - active2w, 0, zone.capacity_2w);
  const claimable4w = clamp(est4w - active4w, 0, zone.capacity_4w);

  // Confidence score calculation (0-100)
  let confidenceScore = 20;
  if (activeContribs.length > 0) {
    const avgFresh =
      activeContribs.reduce((acc, c) => acc + c.freshness_factor, 0) / activeContribs.length;
    const maxReliability = Math.max(...activeContribs.map((c) => c.source_weight));
    const diversityBonus = Math.min(20, (activeContribs.length - 1) * 12);
    confidenceScore = Math.round(maxReliability * 45 + avgFresh * 35 + diversityBonus);
    if (conflictFlag) confidenceScore = Math.max(25, confidenceScore - 32);
    if (recentFeedback.some((f) => f.feedback_type === 'ACCURATE')) {
      confidenceScore = Math.min(98, confidenceScore + 6);
    }
  } else if (latestReport) {
    confidenceScore = 18;
  }
  confidenceScore = clamp(confidenceScore, 0, 100);
  const confidenceLabel =
    confidenceScore >= 72 ? 'HIGH' : confidenceScore >= 45 ? 'MEDIUM' : 'LOW';

  // Final Availability State precedence
  let availabilityState: AvailabilityState = 'UNKNOWN';
  if (zone.authorization_status === 'TEMPORARILY_CLOSED') {
    availabilityState = 'TEMPORARILY_CLOSED';
  } else if (policyStatus.effective_status === 'RESIDENTS_ONLY') {
    availabilityState = 'RESIDENTS_ONLY';
  } else if (!latestReport || latestFreshness.category === 'STALE') {
    availabilityState = 'UNKNOWN';
  } else if (claimable2w === 0 && claimable4w === 0) {
    availabilityState = 'FULL';
  } else {
    const totalClaimable = claimable2w + claimable4w;
    const ratio = zone.total_capacity > 0 ? totalClaimable / zone.total_capacity : 0;
    availabilityState = ratio <= 0.22 || totalClaimable <= 4 ? 'LIMITED' : 'AVAILABLE';
  }

  return {
    zone_id: zone.id,
    estimated_available_2w: est2w,
    estimated_available_4w: est4w,
    claimable_2w: claimable2w,
    claimable_4w: claimable4w,
    active_passes_2w: active2w,
    active_passes_4w: active4w,
    availability_state: availabilityState,
    freshness_category: latestFreshness.category,
    confidence_score: confidenceScore,
    confidence_label: confidenceLabel,
    conflict_flag: conflictFlag,
    conflict_summary: conflictSummary,
    obstruction_reported: Boolean(recentObstruction),
    obstruction_note: recentObstruction?.note ?? null,
    last_verified_at: latestReport?.created_at ?? null,
    source_breakdown: contributions,
    policy_status: policyStatus,
    updated_at: now.toISOString(),
  };
}
