'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Download,
  Search,
  CheckCircle2,
  XCircle,
  PauseCircle,
  Plus,
  FileText,
  Users,
  BarChart3,
  Map as MapIcon,
  ShieldAlert,
  Sliders,
  QrCode,
  Radio,
  X,
} from 'lucide-react';
import { OpsNavbar } from '@/components/OpsNavbar';
import { useRealtime } from '@/components/RealtimeProvider';
import { api } from '@/lib/api-client';
import type {
  AnalyticsSummary,
  AuditLog,
  AuthorizationStatus,
  AvailabilityReport,
  ClusterSlug,
  DemoUserProfile,
  JunctionQRCode,
  ParkingIncident,
  PolicyRuleConfig,
  ZoneWithAvailability,
} from '@/types/sidepark';
import { AnalyticsPanel } from '@/components/admin/AnalyticsPanel';
import { QRSignboardGenerator } from '@/components/admin/QRSignboardGenerator';
import { ChannelSimulators } from '@/components/steward/ChannelSimulators';

const NagpurParkingMap = dynamic(
  () => import('@/components/map/NagpurParkingMap').then((m) => m.NagpurParkingMap),
  { ssr: false }
);

type AdminSection =
  | 'overview'
  | 'lanes'
  | 'incidents'
  | 'conflicts'
  | 'users'
  | 'policies'
  | 'qr'
  | 'channels'
  | 'audit';

export default function NMCAdminPage() {
  const { subscribe, notifyLocalChange } = useRealtime();
  const [user, setUser] = useState<DemoUserProfile | null>(null);
  const [zones, setZones] = useState<ZoneWithAvailability[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [policy, setPolicy] = useState<PolicyRuleConfig | null>(null);
  const [incidents, setIncidents] = useState<ParkingIncident[]>([]);
  const [qrCodes, setQrCodes] = useState<JunctionQRCode[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [adminUsers, setAdminUsers] = useState<DemoUserProfile[]>([]);
  const [storageMode, setStorageMode] = useState<'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES'>(
    'LOCAL_DEMO_STORE'
  );

  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [mapCluster, setMapCluster] = useState<ClusterSlug>('sitabuldi');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Filters
  const [laneSearch, setLaneSearch] = useState('');
  const [laneClusterFilter, setLaneClusterFilter] = useState<'ALL' | ClusterSlug>('ALL');
  const [laneAuthFilter, setLaneAuthFilter] = useState<'ALL' | AuthorizationStatus>('ALL');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | DemoUserProfile['role']>('ALL');
  const [incidentFilter, setIncidentFilter] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL'>(
    'OPEN'
  );
  const [incidentNotes, setIncidentNotes] = useState<Record<string, string>>({});

  // Lane Inspector Drawer state
  const [inspectedZoneId, setInspectedZoneId] = useState<string | null>(null);
  const [inspectedReports, setInspectedReports] = useState<AvailabilityReport[]>([]);
  const [authStatus, setAuthStatus] = useState<AuthorizationStatus>('APPROVED');
  const [authAuthority, setAuthAuthority] = useState('');
  const [authRef, setAuthRef] = useState('');
  const [authNotes, setAuthNotes] = useState('');
  const [editCap2w, setEditCap2w] = useState(0);
  const [editCap4w, setEditCap4w] = useState(0);
  const [confirmRestrictive, setConfirmRestrictive] = useState(false);

  // Add lane form state
  const [showAddLane, setShowAddLane] = useState(false);
  const [newLane, setNewLane] = useState({
    code: '',
    name: '',
    cluster_id: 'sitabuldi' as ClusterSlug,
    locality: '',
    latitude: 21.1435,
    longitude: 79.084,
    walking_distance_m: 65,
    capacity_2w: 15,
    capacity_4w: 5,
  });

  // User edit modal state
  const [editingUser, setEditingUser] = useState<DemoUserProfile | null>(null);
  const [assignZoneIds, setAssignZoneIds] = useState<string[]>([]);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  const loadAll = useCallback(async () => {
    const [meRes, zoneRes, anaRes, polRes, incRes, qrRes] = await Promise.all([
      api.getMe(),
      api.getZones({ includeBaseline: true }),
      api.getAnalytics(),
      api.getPolicy(),
      api.getIncidents(),
      api.getQRCodes(),
    ]);
    setUser(meRes.user);
    setZones(zoneRes.zones);
    setStorageMode(zoneRes.storage_mode);
    setAnalytics(anaRes);
    setPolicy(polRes.policy);
    setIncidents(incRes.incidents);
    setQrCodes(qrRes.qrCodes);

    if (meRes.user?.role === 'ADMIN') {
      const [auditRes, usersRes] = await Promise.all([
        api.getAuditLogs().catch(() => ({ logs: [] })),
        api.getAdminUsers().catch(() => ({ users: [] })),
      ]);
      setAuditLogs(auditRes.logs);
      setAdminUsers(usersRes.users);
    }
  }, []);

  useEffect(() => {
    loadAll();
    return subscribe(() => {
      loadAll();
    });
  }, [loadAll, subscribe]);

  const geoZones = useMemo(
    () => zones.filter((z) => z.zone_kind === 'GEOGRAPHIC_LANE'),
    [zones]
  );

  const filteredLanes = useMemo(() => {
    const q = laneSearch.trim().toLowerCase();
    return geoZones.filter((z) => {
      if (laneClusterFilter !== 'ALL' && z.cluster_id !== laneClusterFilter) return false;
      if (laneAuthFilter !== 'ALL' && z.authorization_status !== laneAuthFilter) return false;
      if (q && !z.name.toLowerCase().includes(q) && !z.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [geoZones, laneSearch, laneClusterFilter, laneAuthFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return adminUsers.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [adminUsers, userSearch, userRoleFilter]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((i) =>
      incidentFilter === 'ALL' ? true : i.status === incidentFilter
    );
  }, [incidents, incidentFilter]);

  const openIncidentsCount = useMemo(
    () => incidents.filter((i) => i.status === 'OPEN').length,
    [incidents]
  );

  const conflictZones = useMemo(
    () => zones.filter((z) => z.snapshot.conflict_flag || z.snapshot.obstruction_reported),
    [zones]
  );

  const inspectedZone = useMemo(
    () => zones.find((z) => z.id === inspectedZoneId) ?? null,
    [zones, inspectedZoneId]
  );

  const openLaneInspector = (z: ZoneWithAvailability) => {
    setInspectedZoneId(z.id);
    setAuthStatus(z.authorization_status);
    setAuthAuthority(z.authorizing_authority);
    setAuthRef(z.reference_number || 'SIM-NMC-2027-REV');
    setAuthNotes(z.authorization_notes);
    setEditCap2w(z.capacity_2w);
    setEditCap4w(z.capacity_4w);
    setConfirmRestrictive(false);
    setMapCluster(z.cluster_id);
    api.getReports(z.id).then((r) => setInspectedReports(r.reports)).catch(() => {});
  };

  const handleSaveInspector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedZone) return;
    const isRestricting =
      (authStatus === 'REJECTED' || authStatus === 'TEMPORARILY_CLOSED') &&
      inspectedZone.authorization_status !== authStatus;

    if (isRestricting && !confirmRestrictive) {
      setBanner({
        type: 'err',
        text: 'Please confirm hiding this lane from public drivers before saving.',
      });
      return;
    }

    setBusy(true);
    setBanner(null);
    try {
      await api.updateZone(inspectedZone.id, {
        capacity_2w: editCap2w,
        capacity_4w: editCap4w,
      });
      await api.updateAuthorization(inspectedZone.id, {
        authorization_status: authStatus,
        authorizing_authority: authAuthority,
        reference_number: authRef || null,
        authorization_notes: authNotes,
      });
      setBanner({ type: 'ok', text: `Saved updates for ${inspectedZone.name}.` });
      setInspectedZoneId(null);
      notifyLocalChange('AUTHORIZATION_UPDATED', inspectedZone.id);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddLane = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createZone(newLane);
      setShowAddLane(false);
      setBanner({ type: 'ok', text: `Created lane "${newLane.name}" with status PENDING.` });
      notifyLocalChange('ZONE_UPDATED');
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create lane' });
    } finally {
      setBusy(false);
    }
  };

  const handleResolveConflict = async (
    zoneId: string,
    resolution: 'ACCEPT_VOLUNTEER' | 'ACCEPT_SHOPKEEPER' | 'DISMISS'
  ) => {
    setBusy(true);
    try {
      await api.resolveConflict(zoneId, {
        resolution,
        note: `Resolved via NMC Command Center (${resolution})`,
      });
      setBanner({ type: 'ok', text: 'Conflict resolved and logged to audit trail.' });
      notifyLocalChange('CONFLICT_RESOLVED', zoneId);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleResolveIncident = async (
    incidentId: string,
    status: 'RESOLVED' | 'DISMISSED'
  ) => {
    setBusy(true);
    try {
      await api.resolveIncident(incidentId, {
        status,
        note: incidentNotes[incidentId]?.trim() || `Marked ${status.toLowerCase()} by NMC Admin`,
      });
      setBanner({ type: 'ok', text: `Incident marked ${status.toLowerCase()}.` });
      notifyLocalChange('INCIDENT_UPDATED');
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusy(false);
    }
  };

  const handlePolicySave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setBusy(true);
    try {
      await api.updatePolicy({
        p1_p2_enabled: policy.p1_p2_enabled,
        p1_p2_mode: policy.p1_p2_mode,
        residential_start_hour: policy.residential_start_hour,
        residential_end_hour: policy.residential_end_hour,
      });
      setBanner({ type: 'ok', text: 'Policy schedules updated (timezone: Asia/Kolkata).' });
      notifyLocalChange('POLICY_UPDATED');
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const isAdmin = user?.role === 'ADMIN';

  const navGroups: Array<{
    group: string;
    items: Array<{
      id: AdminSection;
      label: string;
      badge?: number;
      Icon: React.ComponentType<{ className?: string }>;
    }>;
  }> = [
    {
      group: 'Monitoring',
      items: [
        { id: 'overview', label: 'Analytics', Icon: BarChart3 },
        { id: 'lanes', label: 'Lanes & Map', Icon: MapIcon },
      ],
    },
    {
      group: 'Field Operations',
      items: [
        { id: 'incidents', label: 'Incidents', badge: openIncidentsCount, Icon: ShieldAlert },
        { id: 'conflicts', label: 'Conflicts', badge: conflictZones.length, Icon: AlertTriangle },
      ],
    },
    {
      group: 'Governance',
      items: [
        { id: 'users', label: 'Users & Roles', Icon: Users },
        { id: 'policies', label: 'P1/P2 & Windows', Icon: Sliders },
        { id: 'audit', label: 'Audit Logs', Icon: FileText },
      ],
    },
    {
      group: 'Outreach Tools',
      items: [
        { id: 'qr', label: 'QR Signboards', Icon: QrCode },
        { id: 'channels', label: 'Channel Preview', Icon: Radio },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] pb-10 text-[var(--sp-text)]">
      <OpsNavbar storageMode={storageMode} />

      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Left Operations Sidebar (Desktop) */}
        <aside className="no-print hidden w-60 shrink-0 border-r border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 lg:block">
          <div className="space-y-6">
            {navGroups.map((grp) => (
              <div key={grp.group}>
                <div className="px-2.5 text-xs font-medium text-[var(--sp-text-muted)]">
                  {grp.group}
                </div>
                <div className="mt-2 space-y-1">
                  {grp.items.map(({ id, label, badge, Icon }) => {
                    const active = activeSection === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveSection(id)}
                        className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                            : 'text-[var(--sp-text-secondary)] hover:bg-[var(--sp-bg)] hover:text-[var(--sp-text)]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-[var(--sp-text-muted)]" />
                          {label}
                        </span>
                        {badge !== undefined && badge > 0 && (
                          <span className="rounded bg-[var(--sp-warning)]/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--sp-text)]">
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="mt-8 border-t border-[var(--sp-border)] pt-4">
              <a
                href="/api/admin/export-csv"
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] text-xs font-medium hover:bg-[var(--sp-elevated)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export Lanes CSV
              </a>
            </div>
          )}
        </aside>

        {/* Mobile Section Switcher */}
        <div className="no-print flex gap-1.5 overflow-x-auto whitespace-nowrap border-b border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2.5 lg:hidden">
          {allNavItems.map(({ id, label, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`h-8 shrink-0 rounded-md px-3 text-xs font-medium ${
                activeSection === id
                  ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                  : 'border border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-secondary)]'
              }`}
            >
              {label}
              {badge ? ` (${badge})` : ''}
            </button>
          ))}
        </div>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6">
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sp-border)] pb-4">
            <div>
              <h1 className="font-display text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
                {allNavItems.find((i) => i.id === activeSection)?.label || 'NMC Command'}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--sp-text-secondary)]">
                Nagpur Municipal Corporation &amp; Traffic Police governance workspace.
              </p>
            </div>
            {isAdmin && (
              <a
                href="/api/admin/export-csv"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-3 text-xs font-medium lg:hidden"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
            )}
          </div>

          {banner && (
            <div
              className={`no-print mb-5 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
                banner.type === 'ok'
                  ? 'border-[var(--sp-success)]/40 bg-[var(--sp-surface)]'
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

          {activeSection === 'overview' && analytics && <AnalyticsPanel analytics={analytics} />}

          {activeSection === 'lanes' && (
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[var(--sp-text-muted)]" />
                    <input
                      type="text"
                      value={laneSearch}
                      onChange={(e) => setLaneSearch(e.target.value)}
                      placeholder="Search lane name or code"
                      className="h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] pl-8 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={laneClusterFilter}
                    onChange={(e) => {
                      const val = e.target.value as 'ALL' | ClusterSlug;
                      setLaneClusterFilter(val);
                      if (val !== 'ALL') setMapCluster(val);
                    }}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
                  >
                    <option value="ALL">All clusters</option>
                    <option value="sitabuldi">Sitabuldi</option>
                    <option value="dharampeth">Dharampeth</option>
                    <option value="sadar">Sadar</option>
                  </select>
                  <select
                    value={laneAuthFilter}
                    onChange={(e) =>
                      setLaneAuthFilter(e.target.value as 'ALL' | AuthorizationStatus)
                    }
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
                  >
                    <option value="ALL">All statuses</option>
                    <option value="APPROVED">Approved</option>
                    <option value="PENDING">Pending</option>
                    <option value="TEMPORARILY_CLOSED">Temporarily closed</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAddLane((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-3 text-xs font-medium text-[var(--sp-primary-fg)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add lane
                  </button>
                )}
              </div>

              {showAddLane && isAdmin && (
                <form
                  onSubmit={handleAddLane}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 sm:grid-cols-3"
                >
                  <input
                    required
                    placeholder="Code (e.g. STB-NEW-1)"
                    value={newLane.code}
                    onChange={(e) => setNewLane({ ...newLane, code: e.target.value })}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                  />
                  <input
                    required
                    placeholder="Lane name"
                    value={newLane.name}
                    onChange={(e) => setNewLane({ ...newLane, name: e.target.value })}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                  />
                  <select
                    value={newLane.cluster_id}
                    onChange={(e) =>
                      setNewLane({ ...newLane, cluster_id: e.target.value as ClusterSlug })
                    }
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                  >
                    <option value="sitabuldi">Sitabuldi</option>
                    <option value="dharampeth">Dharampeth</option>
                    <option value="sadar">Sadar</option>
                  </select>
                  <input
                    required
                    placeholder="Locality"
                    value={newLane.locality}
                    onChange={(e) => setNewLane({ ...newLane, locality: e.target.value })}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    value={newLane.latitude}
                    onChange={(e) => setNewLane({ ...newLane, latitude: Number(e.target.value) })}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    value={newLane.longitude}
                    onChange={(e) => setNewLane({ ...newLane, longitude: Number(e.target.value) })}
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    placeholder="2W cap"
                    value={newLane.capacity_2w}
                    onChange={(e) =>
                      setNewLane({ ...newLane, capacity_2w: Number(e.target.value) })
                    }
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    placeholder="4W cap"
                    value={newLane.capacity_4w}
                    onChange={(e) =>
                      setNewLane({ ...newLane, capacity_4w: Number(e.target.value) })
                    }
                    className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
                  >
                    Save as Pending
                  </button>
                </form>
              )}

              <NagpurParkingMap
                clusterId={mapCluster}
                zones={zones}
                selectedZoneId={inspectedZoneId}
                onSelectZone={(id) => {
                  const found = zones.find((z) => z.id === id);
                  if (found) openLaneInspector(found);
                }}
                showAllAuthorizationStates
              />

              <div className="overflow-x-auto rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-muted)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Lane &amp; Coordinates</th>
                      <th className="px-4 py-3 font-medium">2W / 4W Open</th>
                      <th className="px-4 py-3 font-medium">Freshness</th>
                      <th className="px-4 py-3 font-medium">Authorization</th>
                      <th className="px-4 py-3 font-medium">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sp-border)]">
                    {filteredLanes.map((z) => (
                      <tr key={z.id} className="hover:bg-[var(--sp-bg)]/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--sp-text)]">{z.name}</div>
                          <div className="mt-0.5 tabular-nums text-[11px] text-[var(--sp-text-muted)]">
                            {z.code} · {z.cluster_id} · {z.latitude.toFixed(4)},{' '}
                            {z.longitude.toFixed(4)}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <div>
                            2W: {z.snapshot.claimable_2w}/{z.capacity_2w}
                          </div>
                          <div>
                            4W: {z.snapshot.claimable_4w}/{z.capacity_4w}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{z.snapshot.availability_state}</div>
                          <div className="text-[11px] text-[var(--sp-text-muted)]">
                            {z.snapshot.freshness_category.replace('_', ' ')} ·{' '}
                            {z.snapshot.confidence_score}%
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 font-medium">
                            {z.authorization_status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => openLaneInspector(z)}
                            className="rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-1.5 text-[11px] font-medium hover:bg-[var(--sp-elevated)]"
                          >
                            Manage lane
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'incidents' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3">
                <div className="text-xs text-[var(--sp-text-secondary)]">
                  Obstructions, unauthorized parking, and driver-reported lane blockages.
                </div>
                <div className="flex gap-1.5 text-xs">
                  {(['OPEN', 'RESOLVED', 'DISMISSED', 'ALL'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setIncidentFilter(st)}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        incidentFilter === st
                          ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                          : 'border border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-secondary)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredIncidents.length === 0 ? (
                <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-secondary)]">
                  No incidents matching filter &ldquo;{incidentFilter}&rdquo;.
                </div>
              ) : (
                filteredIncidents.map((inc) => {
                  const zone = zones.find((z) => z.id === inc.zone_id);
                  return (
                    <div
                      key={inc.id}
                      className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[var(--sp-warning)]/15 px-2 py-0.5 text-[11px] font-semibold">
                              {inc.incident_type}
                            </span>
                            <span className="font-display text-sm font-semibold">
                              {zone?.name || inc.zone_id}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-[var(--sp-text)]">{inc.description}</p>
                          <div className="mt-1 text-[11px] text-[var(--sp-text-muted)]">
                            Reported by {inc.reporter_name} ·{' '}
                            {new Date(inc.created_at).toLocaleString('en-IN')}
                          </div>
                        </div>

                        <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 text-[11px] font-medium">
                          {inc.status}
                        </span>
                      </div>

                      {inc.status === 'OPEN' && isAdmin && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--sp-border)] pt-3">
                          <input
                            type="text"
                            value={incidentNotes[inc.id] || ''}
                            onChange={(e) =>
                              setIncidentNotes({ ...incidentNotes, [inc.id]: e.target.value })
                            }
                            placeholder="Enforcement / clearance note..."
                            className="h-8 flex-1 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveIncident(inc.id, 'RESOLVED')}
                            className="h-8 rounded-md bg-[var(--sp-primary)] px-3 text-xs font-medium text-[var(--sp-primary-fg)]"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolveIncident(inc.id, 'DISMISSED')}
                            className="h-8 rounded-md border border-[var(--sp-border)] px-3 text-xs text-[var(--sp-text-secondary)]"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeSection === 'conflicts' && (
            <div className="space-y-4">
              {conflictZones.length === 0 ? (
                <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 text-sm text-[var(--sp-text-secondary)]">
                  No open contributor disagreements or obstruction alerts right now.
                </div>
              ) : (
                conflictZones.map((z) => (
                  <div
                    key={z.id}
                    className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-[var(--sp-warning)]" />
                          <h3 className="font-display text-base font-semibold">{z.name}</h3>
                        </div>
                        <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
                          {z.snapshot.conflict_summary || z.snapshot.obstruction_note}
                        </p>
                      </div>
                      <span className="text-xs tabular-nums text-[var(--sp-text-muted)]">
                        Weighted estimate: {z.snapshot.estimated_available_2w} 2W ·{' '}
                        {z.snapshot.estimated_available_4w} 4W
                      </span>
                    </div>

                    <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--sp-border)]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--sp-bg)] text-[var(--sp-text-muted)]">
                          <tr>
                            <th className="px-3 py-2 font-medium">Contributor</th>
                            <th className="px-3 py-2 font-medium">Source</th>
                            <th className="px-3 py-2 font-medium">Reported 2W / 4W</th>
                            <th className="px-3 py-2 font-medium">Effective Weight</th>
                            <th className="px-3 py-2 font-medium">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--sp-border)]">
                          {z.snapshot.source_breakdown.map((src) => (
                            <tr key={src.report_id}>
                              <td className="px-3 py-2 font-medium">{src.reporter_name}</td>
                              <td className="px-3 py-2">{src.source_type}</td>
                              <td className="px-3 py-2 tabular-nums">
                                {src.reported_available_2w} 2W · {src.reported_available_4w} 4W
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                {src.source_weight} × {src.freshness_factor} = {src.effective_weight}
                              </td>
                              <td className="px-3 py-2 text-[var(--sp-text-secondary)]">
                                {src.note || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => handleResolveConflict(z.id, 'ACCEPT_VOLUNTEER')}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-[var(--sp-primary)] px-3 text-xs font-medium text-[var(--sp-primary-fg)] disabled:opacity-40"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept volunteer count
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => handleResolveConflict(z.id, 'ACCEPT_SHOPKEEPER')}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium disabled:opacity-40"
                      >
                        Accept shopkeeper count
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => handleResolveConflict(z.id, 'DISMISS')}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--sp-border)] px-3 text-xs text-[var(--sp-text-secondary)] disabled:opacity-40"
                      >
                        Dismiss alert
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeSection === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3">
                <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[var(--sp-text-muted)]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user name or email"
                    className="h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) =>
                    setUserRoleFilter(e.target.value as 'ALL' | DemoUserProfile['role'])
                  }
                  className="h-9 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
                >
                  <option value="ALL">All roles</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="VOLUNTEER">VOLUNTEER</option>
                  <option value="SHOPKEEPER">SHOPKEEPER</option>
                  <option value="DRIVER">DRIVER</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-muted)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">User</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Assigned Lanes</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sp-border)]">
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--sp-text)]">{u.name}</div>
                          <div className="text-[11px] text-[var(--sp-text-muted)]">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 font-medium">{u.role}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-2 py-0.5 font-medium ${
                              u.account_status === 'SUSPENDED'
                                ? 'bg-[var(--sp-danger)]/15 text-[var(--sp-danger)]'
                                : 'bg-[var(--sp-success)]/15 text-[var(--sp-success)]'
                            }`}
                          >
                            {u.account_status || 'ACTIVE'}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {u.assigned_zone_ids.length} lane(s)
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => {
                              setEditingUser(u);
                              setAssignZoneIds(u.assigned_zone_ids);
                              setConfirmSuspend(false);
                            }}
                            className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--sp-elevated)]"
                          >
                            Manage role &amp; lanes
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'policies' && policy && (
            <form onSubmit={handlePolicySave} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
                <h3 className="font-display text-base font-semibold">
                  P1 / P2 Odd-Even Policy (Canal Road Connector Lane A)
                </h3>
                <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
                  Configurable parity schedule evaluated in timezone{' '}
                  <span className="font-mono">{policy.timezone}</span>.
                </p>

                <div className="mt-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={policy.p1_p2_enabled}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setPolicy({ ...policy, p1_p2_enabled: e.target.checked })
                      }
                    />
                    Enable P1/P2 rule evaluation
                  </label>

                  <div>
                    <label className="block text-xs text-[var(--sp-text-muted)]">
                      Active schedule mode
                    </label>
                    <select
                      value={policy.p1_p2_mode}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setPolicy({
                          ...policy,
                          p1_p2_mode: e.target.value as PolicyRuleConfig['p1_p2_mode'],
                        })
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                    >
                      <option value="AUTO_ODD_EVEN">Automatic Odd/Even Date (Asia/Kolkata)</option>
                      <option value="FORCE_P1_ODD">Override P1 (Odd Side)</option>
                      <option value="FORCE_P2_EVEN">Override P2 (Even Side)</option>
                      <option value="DISABLED">Disabled</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
                <h3 className="font-display text-base font-semibold">
                  Residential Micro-Host Window (West High Court Cross Lane 2)
                </h3>
                <p className="mt-1 text-xs text-[var(--sp-text-secondary)]">
                  Outside this window, the lane automatically switches to{' '}
                  <span className="font-mono">RESIDENTS_ONLY</span>.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--sp-text-muted)]">
                      Start hour (IST 0–23)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      disabled={!isAdmin}
                      value={policy.residential_start_hour}
                      onChange={(e) =>
                        setPolicy({
                          ...policy,
                          residential_start_hour: Number(e.target.value),
                        })
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sp-text-muted)]">
                      End hour (IST 0–23)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      disabled={!isAdmin}
                      value={policy.residential_end_hour}
                      onChange={(e) =>
                        setPolicy({
                          ...policy,
                          residential_end_hour: Number(e.target.value),
                        })
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                    />
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-4 h-9 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
                  >
                    Save policy schedule
                  </button>
                )}
              </section>
            </form>
          )}

          {activeSection === 'qr' && (
            <QRSignboardGenerator
              zones={zones}
              qrCodes={qrCodes}
              onCreateQR={async (payload) => {
                await api.createQRCode(payload);
                setBanner({ type: 'ok', text: 'Saved new junction QR signboard record.' });
                await loadAll();
              }}
            />
          )}

          {activeSection === 'channels' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 text-xs text-[var(--sp-text-secondary)]">
                Sandbox preview of low-tech outreach channels (WhatsApp Steward shorthand and
                Missed-Call SMS) isolated from the live Steward field screen.
              </div>
              <ChannelSimulators
                selectedZone={geoZones[0] || null}
                allApprovedZones={geoZones}
                canOperateSelected={isAdmin && Boolean(geoZones[0])}
                onSendWhatsApp={async (command) => {
                  const target = geoZones[0];
                  if (!target) return 'No lane';
                  const res = await api.sendWhatsAppSim(target.id, command);
                  notifyLocalChange('AVAILABILITY_UPDATED', target.id);
                  await loadAll();
                  return res.bot_reply;
                }}
              />
            </div>
          )}

          {activeSection === 'audit' && (
            <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5">
              <div className="flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
                <FileText className="h-4 w-4 text-[var(--sp-text-muted)]" />
                <h3 className="font-display text-sm font-semibold">Administrative Audit Trail</h3>
              </div>
              <div className="mt-3 divide-y divide-[var(--sp-border)] text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-semibold">{log.action}</span> ·{' '}
                      <span className="text-[var(--sp-text-secondary)]">
                        {log.actor_name} ({log.actor_role})
                      </span>
                      <div className="mt-0.5 text-[11px] text-[var(--sp-text-muted)]">
                        {log.entity_type}: {log.entity_id}
                      </div>
                    </div>
                    <div className="tabular-nums text-[11px] text-[var(--sp-text-muted)]">
                      {new Date(log.created_at).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Right-Side Lane Inspector Drawer */}
      {inspectedZone && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectedZone.name} inspector`}
          onClick={() => setInspectedZoneId(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--sp-border)] px-5 py-4">
              <div>
                <div className="text-[11px] text-[var(--sp-text-muted)]">{inspectedZone.code}</div>
                <h2 className="font-display text-lg font-semibold">{inspectedZone.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedZoneId(null)}
                aria-label="Close lane inspector"
                className="flex h-11 w-11 items-center justify-center rounded-md border border-[var(--sp-border)] hover:bg-[var(--sp-elevated)] sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInspector} className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Capacities */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">
                    2-Wheeler capacity
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!isAdmin}
                    value={editCap2w}
                    onChange={(e) => setEditCap2w(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--sp-text-muted)]">
                    4-Wheeler capacity
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!isAdmin}
                    value={editCap4w}
                    onChange={(e) => setEditCap4w(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs tabular-nums"
                  />
                </div>
              </div>

              {/* Authorization Status */}
              <div>
                <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                  Legal Authorization Status
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      { id: 'APPROVED', label: 'Approved', Icon: CheckCircle2 },
                      { id: 'PENDING', label: 'Pending', Icon: PauseCircle },
                      { id: 'TEMPORARILY_CLOSED', label: 'Temp Closed', Icon: PauseCircle },
                      { id: 'REJECTED', label: 'Rejected', Icon: XCircle },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => setAuthStatus(id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 font-medium ${
                        authStatus === id
                          ? 'border-[var(--sp-primary)] bg-[var(--sp-secondary)]'
                          : 'border-[var(--sp-border)] bg-[var(--sp-bg)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {(authStatus === 'REJECTED' || authStatus === 'TEMPORARILY_CLOSED') &&
                inspectedZone.authorization_status !== authStatus && (
                  <label className="flex items-start gap-2 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 p-3 text-xs text-[var(--sp-danger)]">
                    <input
                      type="checkbox"
                      checked={confirmRestrictive}
                      onChange={(e) => setConfirmRestrictive(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Confirm hiding {inspectedZone.name} ({inspectedZone.total_capacity} bays) from
                      all drivers on the public map.
                    </span>
                  </label>
                )}

              <div>
                <label className="block text-xs text-[var(--sp-text-muted)]">
                  Authorizing authority
                </label>
                <input
                  required
                  disabled={!isAdmin}
                  value={authAuthority}
                  onChange={(e) => setAuthAuthority(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--sp-text-muted)]">
                  Order / reference number
                </label>
                <input
                  disabled={!isAdmin}
                  value={authRef}
                  onChange={(e) => setAuthRef(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--sp-text-muted)]">Notes</label>
                <textarea
                  rows={2}
                  required
                  disabled={!isAdmin}
                  value={authNotes}
                  onChange={(e) => setAuthNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-2.5 text-xs"
                />
              </div>

              {/* Recent Reports inside Inspector */}
              <div className="border-t border-[var(--sp-border)] pt-4">
                <div className="text-xs font-semibold">Recent Reports ({inspectedReports.length})</div>
                <div className="mt-2 space-y-2 text-xs">
                  {inspectedReports.slice(0, 4).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-2.5"
                    >
                      <div className="flex justify-between font-medium">
                        <span>{r.reporter_name}</span>
                        <span className="tabular-nums">
                          {r.reported_available_2w} 2W · {r.reported_available_4w} 4W
                        </span>
                      </div>
                      {r.note && (
                        <div className="mt-0.5 text-[11px] text-[var(--sp-text-secondary)]">
                          {r.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {isAdmin && (
                <div className="flex justify-end gap-2 border-t border-[var(--sp-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setInspectedZoneId(null)}
                    className="h-9 rounded-lg border border-[var(--sp-border)] px-3 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
                  >
                    Save lane changes
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* User Role & Lane Assignment Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-lg">
            <h2 className="font-display text-lg font-semibold">Manage {editingUser.name}</h2>
            <p className="text-xs text-[var(--sp-text-muted)]">{editingUser.email}</p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--sp-text-muted)]">Role</label>
                <select
                  value={editingUser.role}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      role: e.target.value as DemoUserProfile['role'],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
                >
                  <option value="DRIVER">DRIVER</option>
                  <option value="SHOPKEEPER">SHOPKEEPER</option>
                  <option value="VOLUNTEER">VOLUNTEER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--sp-text-muted)]">Account status</label>
                <select
                  value={editingUser.account_status || 'ACTIVE'}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      account_status: e.target.value as 'ACTIVE' | 'SUSPENDED',
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>
            </div>

            {editingUser.account_status === 'SUSPENDED' && (
              <label className="flex items-start gap-2 rounded-lg border border-[var(--sp-danger)]/40 bg-[var(--sp-danger)]/10 p-3 text-xs text-[var(--sp-danger)]">
                <input
                  type="checkbox"
                  checked={confirmSuspend}
                  onChange={(e) => setConfirmSuspend(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Confirm suspending {editingUser.email} — this immediately blocks API and portal
                  access.
                </span>
              </label>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--sp-text-secondary)]">
                Assigned Nagpur lanes (for Shopkeepers / Volunteers)
              </label>
              <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs">
                {geoZones.map((z) => {
                  const checked = assignZoneIds.includes(z.id);
                  return (
                    <label key={z.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setAssignZoneIds([...assignZoneIds, z.id]);
                          } else {
                            setAssignZoneIds(assignZoneIds.filter((id) => id !== z.id));
                          }
                        }}
                      />
                      <span>
                        {z.name} ({z.cluster_id})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="h-9 rounded-lg border border-[var(--sp-border)] px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy || (editingUser.account_status === 'SUSPENDED' && !confirmSuspend)
                }
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api.updateAdminUserRole(editingUser.id, {
                      role: editingUser.role,
                      account_status: editingUser.account_status || 'ACTIVE',
                    });
                    await api.setAdminUserAssignments(editingUser.id, assignZoneIds);
                    setBanner({
                      type: 'ok',
                      text: `Updated role and lane assignments for ${editingUser.email}.`,
                    });
                    setEditingUser(null);
                    await loadAll();
                  } catch (err) {
                    setBanner({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'Update failed',
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="h-9 rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)] disabled:opacity-45"
              >
                Save user settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
