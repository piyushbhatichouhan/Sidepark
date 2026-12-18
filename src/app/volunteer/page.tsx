'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Users,
  RefreshCw,
  MapPin,
} from 'lucide-react';
import { OpsNavbar } from '@/components/OpsNavbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import type {
  AvailabilityReport,
  DemoUserProfile,
  ParkingIncident,
  ZoneWithAvailability,
} from '@/types/sidepark';

function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const INCIDENT_CATEGORIES = [
  'Illegal Kerb / Gate Parking',
  'Construction / Utility Trenching',
  'Delivery Vehicle Blockage',
  'Waterlogging / Event Closure',
];

export default function VolunteerPage() {
  const { subscribe, notifyLocalChange } = useRealtime();
  const [user, setUser] = useState<DemoUserProfile | null>(null);
  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [incidents, setIncidents] = useState<ParkingIncident[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [reports, setReports] = useState<AvailabilityReport[]>([]);

  const [avail2w, setAvail2w] = useState(0);
  const [avail4w, setAvail4w] = useState(0);
  const [note, setNote] = useState('');
  const [flagIncident, setFlagIncident] = useState(false);
  const [incidentCategory, setIncidentCategory] = useState(INCIDENT_CATEGORIES[0]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  const loadAll = useCallback(async () => {
    const [meRes, zoneRes, incRes] = await Promise.all([
      api.getMe(),
      api.getZones({ includeBaseline: false }),
      api.getIncidents('OPEN'),
    ]);
    setUser(meRes.user);
    setZones(zoneRes.zones);
    setIncidents(incRes.incidents);
    setStorageMode(zoneRes.storage_mode);
  }, []);

  useEffect(() => {
    loadAll();
    return subscribe(() => {
      loadAll();
    });
  }, [loadAll, subscribe]);

  // Optional non-blocking GPS check for field verification awareness
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { timeout: 5000 }
    );
  }, []);

  // Sort assigned lanes by urgency: Conflict -> Stale -> Aging -> Fresh
  const assignedZones = useMemo(() => {
    if (!user) return [];
    const list =
      user.role === 'ADMIN'
        ? zones
        : zones.filter((z) => user.assigned_zone_ids.includes(z.id));

    const urgencyScore = (z: ZoneWithAvailability) => {
      if (z.snapshot.conflict_flag) return 0;
      if (z.snapshot.freshness_category === 'STALE') return 1;
      if (z.snapshot.freshness_category === 'AGING') return 2;
      return 3;
    };
    return [...list].sort((a, b) => urgencyScore(a) - urgencyScore(b));
  }, [user, zones]);

  useEffect(() => {
    if (assignedZones.length > 0 && !assignedZones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(assignedZones[0].id);
    }
  }, [assignedZones, selectedZoneId]);

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? null,
    [zones, selectedZoneId]
  );

  const zoneIncidents = useMemo(
    () =>
      selectedZone
        ? incidents.filter((i) => i.zone_id === selectedZone.id && i.status === 'OPEN')
        : [],
    [incidents, selectedZone]
  );

  const distanceFromLaneM = useMemo(() => {
    if (!userCoords || !selectedZone) return null;
    return distanceMetres(
      userCoords.lat,
      userCoords.lng,
      selectedZone.latitude,
      selectedZone.longitude
    );
  }, [userCoords, selectedZone]);

  useEffect(() => {
    if (selectedZone) {
      setAvail2w(selectedZone.snapshot.estimated_available_2w);
      setAvail4w(selectedZone.snapshot.estimated_available_4w);
      api.getReports(selectedZone.id).then((r) => setReports(r.reports)).catch(() => {});
    }
  }, [selectedZone]);

  const submitVerification = async (
    v2w: number,
    v4w: number,
    isObs: boolean,
    customNote?: string
  ) => {
    if (!selectedZone) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.submitReport({
        zone_id: selectedZone.id,
        reported_available_2w: v2w,
        reported_available_4w: v4w,
        is_obstruction: isObs,
        is_unauthorized_parking: isObs && incidentCategory.includes('Illegal'),
        note:
          customNote ||
          (isObs ? `${incidentCategory}${note.trim() ? `: ${note.trim()}` : ''}` : note.trim() || 'Field verification completed'),
        channel: 'WEB',
      });
      setMessage({ type: 'ok', text: `Verification recorded for ${selectedZone.name}.` });
      setNote('');
      setFlagIncident(false);
      notifyLocalChange('AVAILABILITY_UPDATED', selectedZone.id);
      await loadAll();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to record verification',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResolveIncident = async (incidentId: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await api.resolveIncident(incidentId, {
        status: 'RESOLVED',
        note: 'Verified resolved in field inspection by Volunteer',
      });
      setMessage({ type: 'ok', text: 'Incident marked resolved.' });
      notifyLocalChange('INCIDENT_UPDATED', selectedZone?.id);
      await loadAll();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] pb-10 text-[var(--sp-text)]">
      <OpsNavbar storageMode={storageMode} />

      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
        <div className="border-b border-[var(--sp-border)] pb-4">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Volunteer Field Verification Queue
          </h1>
          <p className="mt-1 text-sm text-[var(--sp-text-secondary)]">
            Lanes are ordered by urgency: conflicting reports and stale counts appear first.
          </p>
        </div>

        {user && assignedZones.length === 0 && (
          <div className="mt-5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6">
            <h2 className="font-display text-base font-semibold">Pending Lane Assignment</h2>
            <p className="mt-1 text-sm text-[var(--sp-text-secondary)]">
              Your account (<strong>{user.email}</strong>, role: <strong>{user.role}</strong>) is
              active, but no monitoring lanes are assigned yet. Ask an NMC Administrator to assign
              lanes in NMC Command → Users &amp; Assignments.
            </p>
          </div>
        )}

        {message && (
          <div
            className={`mt-4 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
              message.type === 'ok'
                ? 'border-[var(--sp-success)]/40 bg-[var(--sp-surface)] text-[var(--sp-text)]'
                : 'border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 text-[var(--sp-danger)]'
            }`}
          >
            <span>{message.text}</span>
            <button
              type="button"
              onClick={() => setMessage(null)}
              className="text-xs text-[var(--sp-text-muted)]"
            >
              Dismiss
            </button>
          </div>
        )}

        {user && assignedZones.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Prioritized Triage List */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--sp-text-secondary)]">
                  Assigned Lanes ({assignedZones.length})
                </h2>
                <span className="text-[11px] text-[var(--sp-text-muted)]">Sorted by urgency</span>
              </div>

              {assignedZones.map((z) => {
                const isConflict = z.snapshot.conflict_flag;
                const isStale = z.snapshot.freshness_category === 'STALE';
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZoneId(z.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      z.id === selectedZoneId
                        ? 'border-[var(--sp-primary)] bg-[var(--sp-surface)] ring-1 ring-[var(--sp-primary)]'
                        : 'border-[var(--sp-border)] bg-[var(--sp-surface)] hover:bg-[var(--sp-elevated)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-[var(--sp-text)]">{z.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--sp-text-muted)]">
                          {z.locality} · {z.authorization_status}
                        </div>
                      </div>
                      {isConflict ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--sp-warning)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--sp-warning)]">
                          <AlertTriangle className="h-3 w-3" />
                          Conflict
                        </span>
                      ) : isStale ? (
                        <span className="rounded bg-[var(--sp-danger)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--sp-danger)]">
                          Stale &gt; 30m
                        </span>
                      ) : (
                        <span className="rounded bg-[var(--sp-success)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--sp-success)]">
                          {z.snapshot.freshness_category.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center gap-4 text-xs tabular-nums">
                      <span>
                        2W: <strong>{z.snapshot.estimated_available_2w}</strong> / {z.capacity_2w}
                      </span>
                      <span>
                        4W: <strong>{z.snapshot.estimated_available_4w}</strong> / {z.capacity_4w}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedZone && (
              <div className="space-y-5 lg:col-span-7">
                <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sp-border)] pb-4">
                    <div>
                      <h2 className="font-display text-lg font-semibold">{selectedZone.name}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--sp-text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
                          Confidence {selectedZone.snapshot.confidence_score}%
                        </span>
                        {distanceFromLaneM !== null && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <MapPin className="h-3.5 w-3.5 text-[var(--sp-text-muted)]" />
                            {distanceFromLaneM > 500
                              ? `${(distanceFromLaneM / 1000).toFixed(1)} km from lane pin`
                              : `${distanceFromLaneM} m from lane pin`}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        submitVerification(
                          selectedZone.snapshot.estimated_available_2w,
                          selectedZone.snapshot.estimated_available_4w,
                          false,
                          'Heartbeat check: existing count verified accurate'
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium hover:bg-[var(--sp-elevated)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
                      Verify same count
                    </button>
                  </div>

                  {selectedZone.snapshot.conflict_flag && (
                    <div className="mt-3 rounded-lg border border-[var(--sp-warning)]/40 bg-[var(--sp-warning)]/10 p-3 text-xs">
                      <strong>Source disagreement:</strong> {selectedZone.snapshot.conflict_summary}
                    </div>
                  )}

                  {zoneIncidents.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {zoneIncidents.map((inc) => (
                        <div
                          key={inc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs"
                        >
                          <div>
                            <span className="font-semibold">{inc.incident_type}:</span>{' '}
                            {inc.description}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveIncident(inc.id)}
                            className="rounded-md bg-[var(--sp-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--sp-primary-fg)]"
                          >
                            Mark resolved
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitVerification(avail2w, avail4w, flagIncident);
                    }}
                    className="mt-4 space-y-4"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                          Verified 2W open (max {selectedZone.capacity_2w})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={selectedZone.capacity_2w}
                          value={avail2w}
                          onChange={(e) => setAvail2w(Number(e.target.value))}
                          className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                          Verified 4W open (max {selectedZone.capacity_4w})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={selectedZone.capacity_4w}
                          value={avail4w}
                          onChange={(e) => setAvail4w(Number(e.target.value))}
                          className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[var(--sp-text)]">
                        <input
                          type="checkbox"
                          checked={flagIncident}
                          onChange={(e) => setFlagIncident(e.target.checked)}
                        />
                        Report field incident or temporary obstruction
                      </label>
                      {flagIncident && (
                        <select
                          value={incidentCategory}
                          onChange={(e) => setIncidentCategory(e.target.value)}
                          className="h-9 w-full rounded-md border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 text-xs"
                        >
                          {INCIDENT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                        Field note
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Observation details..."
                        className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)] hover:opacity-90"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Submit verification
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
                  <div className="flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
                    <Users className="h-4 w-4 text-[var(--sp-text-muted)]" />
                    <h3 className="font-display text-sm font-semibold">
                      Recent reports from all contributors
                    </h3>
                  </div>

                  <div className="mt-3 divide-y divide-[var(--sp-border)] text-xs">
                    {reports.slice(0, 8).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div>
                          <div className="font-medium text-[var(--sp-text)]">
                            {r.reporter_name}{' '}
                            <span className="ml-1 rounded bg-[var(--sp-bg)] px-1.5 py-0.5 text-[10px] text-[var(--sp-text-muted)]">
                              {r.source_type}
                            </span>
                          </div>
                          {r.note && (
                            <div className="mt-0.5 text-[var(--sp-text-secondary)]">{r.note}</div>
                          )}
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-medium">
                            {r.reported_available_2w} 2W · {r.reported_available_4w} 4W
                          </div>
                          <div className="flex items-center justify-end gap-1 text-[11px] text-[var(--sp-text-muted)]">
                            <Clock className="h-3 w-3" />
                            {new Date(r.created_at).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
