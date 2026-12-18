'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  AlertOctagon,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  RefreshCw,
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

function formatFreshness(iso: string | null): string {
  if (!iso) return 'Not verified yet';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just now';
  return `${mins} min ago`;
}

export default function StewardPage() {
  const { subscribe, notifyLocalChange } = useRealtime();
  const [user, setUser] = useState<DemoUserProfile | null>(null);
  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [incidents, setIncidents] = useState<ParkingIncident[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [reports, setReports] = useState<AvailabilityReport[]>([]);

  const [direct2w, setDirect2w] = useState<number>(0);
  const [direct4w, setDirect4w] = useState<number>(0);
  const [deliveryDrop, setDeliveryDrop] = useState<number>(0);
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lang, setLang] = useState<'en' | 'hi' | 'mr'>('en');

  const copy = {
    en: {
      title: 'Lane Steward Console',
      sub: 'Keep availability accurate for your assigned side lanes.',
      confirmStillAccurate: 'Confirm count still accurate',
      express: 'Quick lane status',
      openBtn: 'Plenty Open',
      limBtn: 'Few Left',
      fullBtn: 'Full Now',
      takenBtn: 'Space Taken (-1 free)',
      freedBtn: 'Space Freed (+1 free)',
      clearObstruction: 'Mark obstruction cleared',
    },
    hi: {
      title: 'लेन स्टीवर्ड कंसोल',
      sub: 'अपनी आवंटित गली की पार्किंग उपलब्धता अपडेट रखें।',
      confirmStillAccurate: 'वर्तमान संख्या की पुष्टि करें',
      express: 'त्वरित गली स्थिति',
      openBtn: 'जगह खाली है',
      limBtn: 'कम जगह बची',
      fullBtn: 'पूरी भरी है',
      takenBtn: 'जगह भरी (-1 खाली)',
      freedBtn: 'जगह खाली (+1 खाली)',
      clearObstruction: 'रास्ता साफ हुआ (अवरोध हटाएं)',
    },
    mr: {
      title: 'लेन स्टीवर्ड कंसोल',
      sub: 'नेमलेल्या गल्लीतील पार्किंग उपलब्धता अद्ययावत ठेवा.',
      confirmStillAccurate: 'सध्याची संख्या कायम असल्याची पुष्टी करा',
      express: 'जलद गल्ली स्थिती',
      openBtn: 'जागा रिकामी आहे',
      limBtn: 'थोडी जागा शिल्लक',
      fullBtn: 'पूर्ण भरली आहे',
      takenBtn: 'वाहन आले (-1 मोकळी)',
      freedBtn: 'वाहन गेले (+1 मोकळी)',
      clearObstruction: 'अडथळा दूर झाला',
    },
  }[lang];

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

  const assignedZones = useMemo(() => {
    if (!user) return [];
    if (user.role === 'ADMIN') return zones;
    return zones.filter((z) => user.assigned_zone_ids.includes(z.id));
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

  const openZoneIncidents = useMemo(
    () =>
      selectedZone
        ? incidents.filter((i) => i.zone_id === selectedZone.id && i.status === 'OPEN')
        : [],
    [incidents, selectedZone]
  );

  useEffect(() => {
    if (selectedZone) {
      setDirect2w(selectedZone.snapshot.estimated_available_2w);
      setDirect4w(selectedZone.snapshot.estimated_available_4w);
      setDeliveryDrop(selectedZone.delivery_drop_available);
      api.getReports(selectedZone.id).then((r) => setReports(r.reports)).catch(() => {});
    }
  }, [selectedZone]);

  const submitUpdate = async (
    next2w: number,
    next4w: number,
    opts?: {
      is_obstruction?: boolean;
      is_unauthorized_parking?: boolean;
      note?: string;
      delivery_drop_available?: number;
    }
  ) => {
    if (!selectedZone) return;
    setBusy(true);
    setBanner(null);
    try {
      const clamped2w = Math.max(0, Math.min(selectedZone.capacity_2w, next2w));
      const clamped4w = Math.max(0, Math.min(selectedZone.capacity_4w, next4w));
      await api.submitReport({
        zone_id: selectedZone.id,
        reported_available_2w: clamped2w,
        reported_available_4w: clamped4w,
        delivery_drop_available:
          selectedZone.delivery_drop_bays > 0
            ? (opts?.delivery_drop_available ?? deliveryDrop)
            : null,
        is_obstruction: opts?.is_obstruction ?? false,
        is_unauthorized_parking: opts?.is_unauthorized_parking ?? false,
        note: opts?.note ?? (note.trim() || null),
        channel: 'WEB',
      });
      setNote('');
      setBanner({
        type: 'ok',
        text: `Saved ${selectedZone.name}: ${clamped2w} 2W open, ${clamped4w} 4W open.`,
      });
      notifyLocalChange('AVAILABILITY_UPDATED', selectedZone.id);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleClearObstruction = async (incidentId: string) => {
    setBusy(true);
    setBanner(null);
    try {
      await api.resolveIncident(incidentId, {
        status: 'RESOLVED',
        note: 'Cleared on site by Lane Steward',
      });
      setBanner({ type: 'ok', text: 'Obstruction marked cleared.' });
      notifyLocalChange('INCIDENT_UPDATED', selectedZone?.id);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] pb-10 text-[var(--sp-text)]">
      <OpsNavbar storageMode={storageMode} />

      <main className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-3 border-b border-[var(--sp-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {copy.title}
            </h1>
            <p className="mt-1 text-sm text-[var(--sp-text-secondary)]">{copy.sub}</p>
          </div>

          <div className="inline-flex self-start rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs">
            {(
              [
                { id: 'en', label: 'EN' },
                { id: 'hi', label: 'हिन्दी' },
                { id: 'mr', label: 'मराठी' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={`rounded-md px-2.5 py-1.5 font-medium ${
                  lang === opt.id
                    ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {user && assignedZones.length === 0 && (
          <div className="mt-5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6">
            <h2 className="font-display text-base font-semibold">Pending Lane Assignment</h2>
            <p className="mt-1 text-sm text-[var(--sp-text-secondary)]">
              Your account (<strong>{user.email}</strong>, role: <strong>{user.role}</strong>) is
              active, but no side lanes have been assigned yet. Contact an NMC Administrator to
              assign lanes in NMC Command → Users &amp; Assignments.
            </p>
          </div>
        )}

        {banner && (
          <div
            className={`mt-4 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
              banner.type === 'ok'
                ? 'border-[var(--sp-success)]/40 bg-[var(--sp-surface)] text-[var(--sp-text)]'
                : 'border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 text-[var(--sp-danger)]'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs text-[var(--sp-text-muted)]"
            >
              Dismiss
            </button>
          </div>
        )}

        {user && assignedZones.length > 0 && (
          <div className="mt-5 space-y-5">
            {/* Assigned Lane Tabs */}
            <div className="flex flex-wrap gap-2">
              {assignedZones.map((z) => {
                const isStale = z.snapshot.freshness_category === 'STALE';
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZoneId(z.id)}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors ${
                      z.id === selectedZoneId
                        ? 'border-[var(--sp-primary)] bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                        : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]'
                    }`}
                  >
                    <span>{z.name}</span>
                    {isStale && (
                      <span className="h-2 w-2 rounded-full bg-[var(--sp-warning)]" title="Needs verification" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedZone && (
              <>
                {/* Active Obstruction Banner with Clear Action */}
                {(selectedZone.snapshot.obstruction_reported || openZoneIncidents.length > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sp-warning)]/50 bg-[var(--sp-warning)]/10 p-4 text-xs">
                    <div>
                      <div className="font-semibold text-[var(--sp-text)]">
                        Active lane alert ({openZoneIncidents[0]?.incident_type || 'OBSTRUCTION'})
                      </div>
                      <div className="mt-0.5 text-[var(--sp-text-secondary)]">
                        {openZoneIncidents[0]?.description || selectedZone.snapshot.obstruction_note}
                      </div>
                    </div>
                    {openZoneIncidents[0] && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleClearObstruction(openZoneIncidents[0].id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-3.5 text-xs font-medium text-[var(--sp-primary-fg)]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {copy.clearObstruction}
                      </button>
                    )}
                  </div>
                )}

                <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sp-border)] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-semibold">{selectedZone.name}</h2>
                        <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 text-xs text-[var(--sp-text-secondary)]">
                          {selectedZone.snapshot.freshness_category.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
                        {selectedZone.locality} · Verified {formatFreshness(selectedZone.snapshot.last_verified_at)} ·
                        Confidence {selectedZone.snapshot.confidence_score}%
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(
                            selectedZone.snapshot.estimated_available_2w,
                            selectedZone.snapshot.estimated_available_4w,
                            { note: 'Heartbeat check: count confirmed still accurate' }
                          )
                        }
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-semibold text-[var(--sp-primary-fg)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {copy.confirmStillAccurate}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => submitUpdate(0, 0, { note: 'Steward marked lane FULL' })}
                        className="h-10 rounded-lg border border-[var(--sp-danger)]/50 bg-[var(--sp-danger)]/10 px-3.5 text-xs font-semibold text-[var(--sp-danger)]"
                      >
                        Mark FULL
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(
                            Math.max(1, Math.round(selectedZone.capacity_2w * 0.5)),
                            Math.max(1, Math.round(selectedZone.capacity_4w * 0.5)),
                            { note: 'Steward reopened lane' }
                          )
                        }
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3.5 text-xs font-semibold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    </div>
                  </div>

                  {/* 1-Tap Express Booth Bar */}
                  <div className="mt-4 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3.5">
                    <div className="text-xs font-medium text-[var(--sp-text-muted)]">{copy.express}</div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(
                            Math.max(1, Math.round(selectedZone.capacity_2w * 0.7)),
                            Math.max(1, Math.round(selectedZone.capacity_4w * 0.6)),
                            { note: 'Express update: Plenty open' }
                          )
                        }
                        className="h-12 rounded-lg border border-[var(--sp-status-ok-border)] bg-[var(--sp-status-ok-bg)] text-xs font-semibold text-[var(--sp-status-ok-fg)]"
                      >
                        {copy.openBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(
                            Math.min(3, selectedZone.capacity_2w),
                            Math.min(1, selectedZone.capacity_4w),
                            { note: 'Express update: Limited spaces left' }
                          )
                        }
                        className="h-12 rounded-lg border border-[var(--sp-status-warn-border)] bg-[var(--sp-status-warn-bg)] text-xs font-semibold text-[var(--sp-status-warn-fg)]"
                      >
                        {copy.limBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => submitUpdate(0, 0, { note: 'Express update: Marked FULL' })}
                        className="h-12 rounded-lg border border-[var(--sp-status-bad-border)] bg-[var(--sp-status-bad-bg)] text-xs font-semibold text-[var(--sp-status-bad-fg)]"
                      >
                        {copy.fullBtn}
                      </button>
                    </div>
                  </div>

                  {/* Unambiguous 2W & 4W Space Controls */}
                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--sp-text)]">2-Wheeler open spaces</span>
                        <span className="tabular-nums text-[var(--sp-text-muted)]">
                          Occupied: {selectedZone.capacity_2w - selectedZone.snapshot.estimated_available_2w} / {selectedZone.capacity_2w}
                        </span>
                      </div>
                      <div className="mt-2 font-display text-4xl font-semibold tabular-nums">
                        {selectedZone.snapshot.estimated_available_2w}
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={busy || selectedZone.snapshot.estimated_available_2w <= 0}
                          onClick={() =>
                            submitUpdate(
                              selectedZone.snapshot.estimated_available_2w - 1,
                              selectedZone.snapshot.estimated_available_4w,
                              { note: '2W space taken' }
                            )
                          }
                          className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] text-xs font-semibold text-[var(--sp-text)] hover:bg-[var(--sp-elevated)] disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4 text-[var(--sp-warning)]" />
                          {copy.takenBtn}
                        </button>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            selectedZone.snapshot.estimated_available_2w >= selectedZone.capacity_2w
                          }
                          onClick={() =>
                            submitUpdate(
                              selectedZone.snapshot.estimated_available_2w + 1,
                              selectedZone.snapshot.estimated_available_4w,
                              { note: '2W space freed' }
                            )
                          }
                          className="flex h-12 items-center justify-center gap-1.5 rounded-lg bg-[var(--sp-primary)] text-xs font-semibold text-[var(--sp-primary-fg)] hover:opacity-90 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                          {copy.freedBtn}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--sp-text)]">4-Wheeler open spaces</span>
                        <span className="tabular-nums text-[var(--sp-text-muted)]">
                          Occupied: {selectedZone.capacity_4w - selectedZone.snapshot.estimated_available_4w} / {selectedZone.capacity_4w}
                        </span>
                      </div>
                      <div className="mt-2 font-display text-4xl font-semibold tabular-nums">
                        {selectedZone.snapshot.estimated_available_4w}
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={busy || selectedZone.snapshot.estimated_available_4w <= 0}
                          onClick={() =>
                            submitUpdate(
                              selectedZone.snapshot.estimated_available_2w,
                              selectedZone.snapshot.estimated_available_4w - 1,
                              { note: '4W space taken' }
                            )
                          }
                          className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] text-xs font-semibold text-[var(--sp-text)] hover:bg-[var(--sp-elevated)] disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4 text-[var(--sp-warning)]" />
                          {copy.takenBtn}
                        </button>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            selectedZone.snapshot.estimated_available_4w >= selectedZone.capacity_4w
                          }
                          onClick={() =>
                            submitUpdate(
                              selectedZone.snapshot.estimated_available_2w,
                              selectedZone.snapshot.estimated_available_4w + 1,
                              { note: '4W space freed' }
                            )
                          }
                          className="flex h-12 items-center justify-center gap-1.5 rounded-lg bg-[var(--sp-primary)] text-xs font-semibold text-[var(--sp-primary-fg)] hover:opacity-90 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                          {copy.freedBtn}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Direct Entry + Delivery Drop + Incidents */}
                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--sp-border)] pt-5 md:grid-cols-12">
                    <div className="space-y-3 md:col-span-7">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs text-[var(--sp-text-muted)]">
                            Exact 2W open
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={selectedZone.capacity_2w}
                            value={direct2w}
                            onChange={(e) => setDirect2w(Number(e.target.value))}
                            className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--sp-text-muted)]">
                            Exact 4W open
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={selectedZone.capacity_4w}
                            value={direct4w}
                            onChange={(e) => setDirect4w(Number(e.target.value))}
                            className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm tabular-nums"
                          />
                        </div>
                        {selectedZone.delivery_drop_bays > 0 && (
                          <div>
                            <label className="block text-xs text-[var(--sp-text-muted)]">
                              Delivery bays (max {selectedZone.delivery_drop_bays})
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={selectedZone.delivery_drop_bays}
                              value={deliveryDrop}
                              onChange={(e) => setDeliveryDrop(Number(e.target.value))}
                              className="mt-1 h-10 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-sm tabular-nums"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Optional note (e.g., delivery tempo clearing)"
                          className="h-10 flex-1 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitUpdate(direct2w, direct4w)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Save count
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col justify-end gap-2 md:col-span-5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(0, 0, {
                            is_obstruction: true,
                            note: note || 'Temporary obstruction blocking lane access',
                          })
                        }
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--sp-warning)]/50 bg-[var(--sp-warning)]/10 px-4 text-xs font-medium text-[var(--sp-text)]"
                      >
                        <AlertOctagon className="h-4 w-4 text-[var(--sp-warning)]" />
                        Report obstruction
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitUpdate(direct2w, direct4w, {
                            is_unauthorized_parking: true,
                            note: note || 'Unauthorized kerb/gate parking reported',
                          })
                        }
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 px-4 text-xs font-medium text-[var(--sp-danger)]"
                      >
                        <ShieldAlert className="h-4 w-4" />
                        Report unauthorized parking
                      </button>
                    </div>
                  </div>
                </section>

                {/* Report History */}
                <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
                  <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
                    <h3 className="font-display text-sm font-semibold">
                      Recent reports for {selectedZone.name}
                    </h3>
                    <span className="flex items-center gap-1 text-xs text-[var(--sp-text-muted)]">
                      <Lock className="h-3.5 w-3.5" />
                      Immutable log
                    </span>
                  </div>
                  <div className="mt-3 divide-y divide-[var(--sp-border)] text-xs">
                    {reports.slice(0, 6).map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div>
                          <span className="font-medium text-[var(--sp-text)]">{r.reporter_name}</span>{' '}
                          <span className="rounded bg-[var(--sp-bg)] px-1.5 py-0.5 text-[10px] text-[var(--sp-text-muted)]">
                            {r.source_type}
                          </span>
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
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
