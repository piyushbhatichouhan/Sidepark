import type { ParkingZone, PolicyEvaluation, PolicyRuleConfig } from '@/types/sidepark';

/**
 * Extracts Nagpur local date/hour in Asia/Kolkata safely regardless of server host TZ.
 */
export function getZonedDateParts(now: Date, timeZone = 'Asia/Kolkata'): {
  dayOfMonth: number;
  hour: number;
  minute: number;
  formattedTime: string;
} {
  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const dayOfMonth = get('day');
  const rawHour = get('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = get('minute');
  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} IST`;
  return { dayOfMonth, hour, minute, formattedTime };
}

export function evaluateZonePolicy(
  zone: ParkingZone,
  policy: PolicyRuleConfig,
  now: Date = new Date()
): PolicyEvaluation {
  if (zone.authorization_status === 'TEMPORARILY_CLOSED') {
    return {
      is_permitted_now: false,
      effective_status: 'CLOSED',
      p1_p2_active_rule: 'NONE',
      message: 'Lane temporarily closed by administration.',
      is_simulated_policy: true,
    };
  }

  const { dayOfMonth, hour, formattedTime } = getZonedDateParts(now, policy.timezone || 'Asia/Kolkata');

  if (zone.is_residential_micro_host) {
    const startH = zone.residential_start_hour ?? policy.residential_start_hour ?? 11;
    const endH = zone.residential_end_hour ?? policy.residential_end_hour ?? 18;
    const inWindow = startH <= endH ? hour >= startH && hour < endH : hour >= startH || hour < endH;
    if (!inWindow) {
      return {
        is_permitted_now: false,
        effective_status: 'RESIDENTS_ONLY',
        p1_p2_active_rule: 'NONE',
        message: `Outside ${String(startH).padStart(2, '0')}:00–${String(endH).padStart(2, '0')}:00 window (${formattedTime}). Switched to RESIDENTS_ONLY (Simulated).`,
        is_simulated_policy: true,
      };
    }
  }

  if (zone.is_p1_p2_aware && policy.p1_p2_enabled && policy.p1_p2_mode !== 'DISABLED') {
    const isOddDate = dayOfMonth % 2 === 1;
    const activeRule =
      policy.p1_p2_mode === 'FORCE_P1_ODD'
        ? 'P1_ODD'
        : policy.p1_p2_mode === 'FORCE_P2_EVEN'
          ? 'P2_EVEN'
          : isOddDate
            ? 'P1_ODD'
            : 'P2_EVEN';

    return {
      is_permitted_now: true,
      effective_status: activeRule === 'P1_ODD' ? 'P1_ODD_DATE' : 'P2_EVEN_DATE',
      p1_p2_active_rule: activeRule,
      message:
        activeRule === 'P1_ODD'
          ? `P1 (Odd date ${dayOfMonth}) side active — simulated parity policy.`
          : `P2 (Even date ${dayOfMonth}) side active — simulated parity policy.`,
      is_simulated_policy: true,
    };
  }

  return {
    is_permitted_now: zone.authorization_status === 'APPROVED',
    effective_status: 'OPEN',
    p1_p2_active_rule: 'NONE',
    message:
      zone.authorization_status === 'APPROVED'
        ? 'Open under simulated demonstration window.'
        : `Authorization status: ${zone.authorization_status}`,
    is_simulated_policy: true,
  };
}

