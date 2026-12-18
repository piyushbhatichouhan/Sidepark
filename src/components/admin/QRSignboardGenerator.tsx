'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, QrCode } from 'lucide-react';
import { NAGPUR_CLUSTERS } from '@/lib/nagpur-geo';
import type { ClusterSlug, JunctionQRCode, ZoneWithAvailability } from '@/types/sidepark';

interface QRSignboardGeneratorProps {
  zones: ZoneWithAvailability[];
  qrCodes: JunctionQRCode[];
  onCreateQR: (payload: {
    cluster_id: ClusterSlug;
    zone_id: string | null;
    junction_label: string;
  }) => Promise<void>;
}

export function QRSignboardGenerator({
  zones,
  qrCodes,
  onCreateQR,
}: QRSignboardGeneratorProps) {
  const geoZones = zones.filter((z) => z.zone_kind === 'GEOGRAPHIC_LANE');
  const [clusterId, setClusterId] = useState<ClusterSlug>('sitabuldi');
  const [zoneId, setZoneId] = useState<string>(geoZones[0]?.id || '');
  const [junctionLabel, setJunctionLabel] = useState('Variety Square Main Turn');
  const [busy, setBusy] = useState(false);

  const selectedZone = geoZones.find((z) => z.id === zoneId) || geoZones[0];
  const clusterMeta = NAGPUR_CLUSTERS[clusterId];
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const deepLinkPath = selectedZone
    ? `/find?junction=${selectedZone.id}&zone=${clusterMeta.name}`
    : `/find?zone=${clusterMeta.name}`;
  const fullUrl = `${origin}${deepLinkPath}`;

  const handleSaveQR = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreateQR({
        cluster_id: clusterId,
        zone_id: selectedZone?.id || null,
        junction_label: junctionLabel,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="no-print space-y-4 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 lg:col-span-5">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[var(--sp-primary)]" strokeWidth={1.5} />
          <h3 className="font-display text-base font-semibold">
            Junction QR Signboard Builder
          </h3>
        </div>
        <form onSubmit={handleSaveQR} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--sp-text-muted)]">Nagpur cluster</label>
            <select
              value={clusterId}
              onChange={(e) => {
                const next = e.target.value as ClusterSlug;
                setClusterId(next);
                const firstInCluster = geoZones.find((z) => z.cluster_id === next);
                if (firstInCluster) setZoneId(firstInCluster.id);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
            >
              <option value="sitabuldi">Sitabuldi</option>
              <option value="dharampeth">Dharampeth</option>
              <option value="sadar">Sadar</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--sp-text-muted)]">Target lane</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
            >
              {geoZones
                .filter((z) => z.cluster_id === clusterId)
                .map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.walking_distance_m}m)
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--sp-text-muted)]">
              Junction signboard location
            </label>
            <input
              type="text"
              required
              value={junctionLabel}
              onChange={(e) => setJunctionLabel(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-lg bg-[var(--sp-primary)] px-3.5 text-xs font-medium text-[var(--sp-primary-fg)]"
            >
              Save QR record
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3.5 text-xs font-medium"
            >
              <Printer className="h-3.5 w-3.5" />
              Print signboard
            </button>
          </div>
        </form>

        <div className="border-t border-[var(--sp-border)] pt-3">
          <div className="text-xs font-medium text-[var(--sp-text-secondary)]">
            Saved junction signboards ({qrCodes.length})
          </div>
          <ul className="mt-2 space-y-1.5 text-xs">
            {qrCodes.slice(0, 5).map((q) => (
              <li key={q.id} className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 py-1.5">
                <div className="font-medium">{q.junction_label}</div>
                <div className="truncate text-[11px] text-[var(--sp-text-muted)]">
                  {q.deep_link_path}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Printable Signboard Preview */}
      <div className="lg:col-span-7">
        <div className="print-only-board rounded-xl border-2 border-[#26352C] bg-[#FFFFFF] p-6 text-[#26352C] shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E8E0] pb-4">
            <div>
              <div className="font-display text-2xl font-semibold tracking-[-0.02em]">
                SidePark · GalliPark Nagpur
              </div>
              <div className="text-xs text-[#58645C]">Find the space. Free the streets.</div>
            </div>
            <span className="rounded-md bg-[#456B55] px-3 py-1 text-xs font-semibold text-white">
              {clusterMeta.name} · {junctionLabel}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E4E8E0] bg-[#F6F7F2] p-4 sm:col-span-5">
              <QRCodeSVG value={fullUrl} size={172} bgColor="#F6F7F2" fgColor="#26352C" />
              <div className="mt-2 text-center text-[11px] font-medium text-[#58645C]">
                Scan — No app download needed
              </div>
            </div>

            <div className="space-y-3 sm:col-span-7">
              <div>
                <div className="text-xs font-medium text-[#788279]">Featured nearby lane</div>
                <div className="font-display text-xl font-semibold">
                  {selectedZone?.name || clusterMeta.name}
                </div>
                {selectedZone && (
                  <div className="mt-1 text-xs text-[#58645C] tabular-nums">
                    {selectedZone.walking_distance_m}m walk · Open now:{' '}
                    <strong>{selectedZone.snapshot.claimable_2w} 2W</strong> /{' '}
                    <strong>{selectedZone.snapshot.claimable_4w} 4W</strong>
                  </div>
                )}
              </div>

              <div className="space-y-1 rounded-lg border border-[#E4E8E0] bg-[#F6F7F2] p-3 text-xs">
                <div>1. Scan QR to see live steward-checked side-lane bays</div>
                <div>2. Tap Get Directions for exact lane entry</div>
                <div className="text-[#58645C]">
                  हिन्दी / मराठी: स्कैन करें और मुख्य सड़क के बजाय पास की गली में पार्क करें।
                </div>
              </div>

              <div className="text-[11px] text-[#788279]">
                Deep link: <span className="font-mono">{deepLinkPath}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-[#E4E8E0] pt-3 text-[11px] text-[#788279]">
            DEMONSTRATION SIGNBOARD NOTICE: Availability and authorization records displayed are
            prototype demonstration data. Verify on-street NMC signage before parking.
          </div>
        </div>
      </div>
    </div>
  );
}

