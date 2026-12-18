import type { ZoneWithAvailability } from '@/types/sidepark';

export interface ParsedWhatsAppCommand {
  available2w: number;
  available4w: number;
  isObstruction: boolean;
  summary: string;
}

/**
 * Parses WhatsApp simulator commands in English, Hindi, and Marathi into updated lane counts.
 * Examples: "2W +2", "2W -1", "4W +1", "FULL", "OPEN", "रिकामी 6", "फुल", "खाली 4"
 */
export function parseWhatsAppCommand(
  rawCommand: string,
  zone: ZoneWithAvailability
): ParsedWhatsAppCommand | { error: string } {
  const cmd = rawCommand.trim();
  const upper = cmd.toUpperCase();

  const current2w = zone.snapshot.estimated_available_2w;
  const current4w = zone.snapshot.estimated_available_4w;
  const clamp2w = (v: number) => Math.max(0, Math.min(zone.capacity_2w, v));
  const clamp4w = (v: number) => Math.max(0, Math.min(zone.capacity_4w, v));

  if (upper === 'FULL' || cmd.includes('फुल') || cmd.includes('भरले') || cmd.includes('भरा')) {
    return {
      available2w: 0,
      available4w: 0,
      isObstruction: false,
      summary: 'Marked FULL via WhatsApp Simulator',
    };
  }

  if (upper === 'OPEN' || cmd.includes('खुली') || cmd.includes('सुरू')) {
    return {
      available2w: clamp2w(Math.max(4, Math.round(zone.capacity_2w * 0.5))),
      available4w: clamp4w(Math.max(1, Math.round(zone.capacity_4w * 0.5))),
      isObstruction: false,
      summary: 'Reopened lane via WhatsApp Simulator',
    };
  }

  if (upper.includes('BLOCK') || cmd.includes('अडथळा') || cmd.includes('बंद')) {
    return {
      available2w: 0,
      available4w: 0,
      isObstruction: true,
      summary: `Obstruction flagged via WhatsApp: "${cmd}"`,
    };
  }

  const match2w = upper.match(/2W\s*([+-]?\d+)/);
  if (match2w) {
    const rawNum = match2w[1];
    const delta = rawNum.startsWith('+') || rawNum.startsWith('-') ? Number(rawNum) : null;
    const next2w =
      delta !== null ? clamp2w(current2w + delta) : clamp2w(Number(rawNum));
    return {
      available2w: next2w,
      available4w: current4w,
      isObstruction: false,
      summary: `WhatsApp command "${cmd}" updated 2W available to ${next2w}/${zone.capacity_2w}`,
    };
  }

  const match4w = upper.match(/4W\s*([+-]?\d+)/);
  if (match4w) {
    const rawNum = match4w[1];
    const delta = rawNum.startsWith('+') || rawNum.startsWith('-') ? Number(rawNum) : null;
    const next4w =
      delta !== null ? clamp4w(current4w + delta) : clamp4w(Number(rawNum));
    return {
      available2w: current2w,
      available4w: next4w,
      isObstruction: false,
      summary: `WhatsApp command "${cmd}" updated 4W available to ${next4w}/${zone.capacity_4w}`,
    };
  }

  // Marathi/Hindi space count like "रिकामी 8" or "खाली 5"
  const marathiHindiMatch = cmd.match(/(?:रिकामी|खाली|जागा)\s*(\d+)/);
  if (marathiHindiMatch) {
    const next2w = clamp2w(Number(marathiHindiMatch[1]));
    return {
      available2w: next2w,
      available4w: current4w,
      isObstruction: false,
      summary: `Marathi/Hindi WhatsApp update "${cmd}" set 2W available to ${next2w}/${zone.capacity_2w}`,
    };
  }

  return {
    error:
      'Unrecognized command. Try "2W +2", "2W -1", "4W +1", "FULL", "OPEN", or "रिकामी 6".',
  };
}

