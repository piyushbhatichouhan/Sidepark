'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Navigation,
  X,
  LocateFixed,
  Volume2,
  VolumeX,
  Car,
  Footprints,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api-client';
import { NAGPUR_CLUSTERS } from '@/lib/nagpur-geo';
import type { ZoneWithAvailability } from '@/types/sidepark';
import { useTheme } from '@/components/ThemeProvider';

interface RouteStep {
  instruction: string;
  maneuver_type: string;
  modifier: string | null;
  street_name: string;
  distance_m: number;
  duration_s: number;
  location: [number, number];
}

interface InAppNavigatorProps {
  zone: ZoneWithAvailability;
  onClose: () => void;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function ManeuverIcon({ type, modifier }: { type: string; modifier: string | null }) {
  if (type === 'arrive') return <Flag className="h-5 w-5" strokeWidth={1.75} />;
  if (modifier?.includes('left')) return <CornerUpLeft className="h-5 w-5" strokeWidth={1.75} />;
  if (modifier?.includes('right')) return <CornerUpRight className="h-5 w-5" strokeWidth={1.75} />;
  return <ArrowUp className="h-5 w-5" strokeWidth={1.75} />;
}

export function InAppNavigator({ zone, onClose }: InAppNavigatorProps) {
  const { theme } = useTheme();
  const cluster = NAGPUR_CLUSTERS[zone.cluster_id];

  const [originMode, setOriginMode] = useState<'HUB' | 'GPS'>('HUB');
  const [profile, setProfile] = useState<'driving' | 'foot'>('driving');
  const [origin, setOrigin] = useState<{ lat: number; lng: number; label: string }>({
    lat: cluster.latitude,
    lng: cluster.longitude,
    label: `${cluster.name} Hub`,
  });
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [routeData, setRouteData] = useState<{
    routing_source: string;
    total_distance_m: number;
    total_duration_s: number;
    geometry: { type: 'LineString'; coordinates: [number, number][] };
    steps: RouteStep[];
  } | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const originMarkerRef = useRef<import('maplibre-gl').Marker | null>(null);
  const destMarkerRef = useRef<import('maplibre-gl').Marker | null>(null);

  // Switch between Junction Hub and Live GPS origin
  const activateGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOriginMode('GPS');
        setOrigin({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your live GPS',
        });
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Routing from cluster hub instead.'
            : 'Unable to acquire GPS fix. Routing from cluster hub.'
        );
        setOriginMode('HUB');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  // Watch GPS continuously when GPS mode is active
  useEffect(() => {
    if (originMode !== 'GPS' || typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setOrigin({ lat, lng, label: 'Your live GPS' });

        // Auto-advance step when driver reaches within 25m of next maneuver
        if (routeData && activeStepIdx < routeData.steps.length - 1) {
          const nextLoc = routeData.steps[activeStepIdx + 1]?.location;
          if (nextLoc && haversineMeters(lat, lng, nextLoc[1], nextLoc[0]) < 25) {
            setActiveStepIdx((i) => Math.min(routeData.steps.length - 1, i + 1));
          }
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [originMode, routeData, activeStepIdx]);

  // Fetch route from Fastify OSRM endpoint
  useEffect(() => {
    let cancelled = false;
    setLoadingRoute(true);
    api
      .getRoute({
        fromLat: origin.lat,
        fromLng: origin.lng,
        toLat: zone.latitude,
        toLng: zone.longitude,
        profile,
      })
      .then((res) => {
        if (cancelled) return;
        setRouteData(res);
        setActiveStepIdx(0);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRoute(false);
      });
    return () => {
      cancelled = true;
    };
  }, [origin.lat, origin.lng, zone.latitude, zone.longitude, profile]);

  // Speak active instruction if voice guidance is enabled
  useEffect(() => {
    if (!voiceEnabled || !routeData?.steps[activeStepIdx]) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const step = routeData.steps[activeStepIdx];
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      step.distance_m > 0
        ? `In ${step.distance_m} metres, ${step.instruction}`
        : step.instruction
    );
    utter.lang = 'en-IN';
    window.speechSynthesis.speak(utter);
  }, [activeStepIdx, voiceEnabled, routeData]);

  // Initialize MapLibre navigation map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    let cancelled = false;

    async function initNavMap() {
      const maplibregl = (await import('maplibre-gl')).default;
      if (cancelled || !mapContainerRef.current) return;

      const mapStyle: string | import('maplibre-gl').StyleSpecification =
        theme === 'light'
          ? 'https://tiles.openfreemap.org/styles/liberty'
          : {
              version: 8,
              sources: {
                basemap: {
                  type: 'raster',
                  tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
                  tileSize: 256,
                  attribution: '© OpenStreetMap contributors',
                },
              },
              layers: [
                {
                  id: 'basemap-layer',
                  type: 'raster',
                  source: 'basemap',
                  paint: {
                    'raster-brightness-max': 0.42,
                    'raster-contrast': 0.25,
                    'raster-saturation': -0.75,
                  },
                },
              ],
            };

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        center: [origin.lng, origin.lat],
        zoom: 17,
        pitch: 56,
        bearing: -15,
        attributionControl: false,
        style: mapStyle,
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

      map.on('load', () => {
        if (cancelled) return;
        map.addSource('nav-route', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [origin.lng, origin.lat],
                [zone.longitude, zone.latitude],
              ],
            },
          },
        });
        map.addLayer({
          id: 'nav-route-casing',
          type: 'line',
          source: 'nav-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#0B0F17', 'line-width': 9, 'line-opacity': 0.45 },
        });
        map.addLayer({
          id: 'nav-route-line',
          type: 'line',
          source: 'nav-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#10B981', 'line-width': 5 },
        });
      });

      const originEl = document.createElement('div');
      originEl.style.cssText =
        'width:14px;height:14px;border-radius:999px;background:#3B82F6;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);';
      originMarkerRef.current = new maplibregl.Marker({ element: originEl })
        .setLngLat([origin.lng, origin.lat])
        .addTo(map);

      const destEl = document.createElement('div');
      destEl.className =
        'rounded-md bg-[#456B55] px-2 py-1 text-[11px] font-semibold text-white shadow';
      destEl.textContent = zone.name;
      destMarkerRef.current = new maplibregl.Marker({ element: destEl })
        .setLngLat([zone.longitude, zone.latitude])
        .addTo(map);

      mapRef.current = map;
    }

    initNavMap();

    return () => {
      cancelled = true;
      originMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [theme, zone.latitude, zone.longitude, zone.name]);

  // Update route line & camera when routeData or activeStepIdx changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !routeData) return;

    originMarkerRef.current?.setLngLat([origin.lng, origin.lat]);

    if (map.isStyleLoaded()) {
      const src = map.getSource('nav-route') as import('maplibre-gl').GeoJSONSource | undefined;
      if (src) {
        src.setData({
          type: 'Feature',
          properties: {},
          geometry: routeData.geometry,
        });
      }
    }

    const focusLoc = routeData.steps[activeStepIdx]?.location || [origin.lng, origin.lat];
    map.easeTo({
      center: focusLoc,
      zoom: 17.2,
      pitch: 56,
      duration: 450,
    });
  }, [routeData, activeStepIdx, origin.lng, origin.lat]);

  const currentStep = routeData?.steps[activeStepIdx];
  const etaMins = routeData ? Math.max(1, Math.ceil(routeData.total_duration_s / 60)) : 1;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--sp-bg)] text-[var(--sp-text)]">
      {/* Top Navigation HUD */}
      <header className="border-b border-[var(--sp-border)] bg-[#0B0F17] px-4 py-3 text-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#10B981] text-[#0B0F17]">
              {currentStep ? (
                <ManeuverIcon
                  type={currentStep.maneuver_type}
                  modifier={currentStep.modifier}
                />
              ) : (
                <Navigation className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="text-xs text-[#9ABCA0]">
                {loadingRoute
                  ? 'Calculating street route...'
                  : currentStep
                    ? `${currentStep.distance_m} m · Step ${activeStepIdx + 1} of ${routeData?.steps.length}`
                    : `Routing to ${zone.name}`}
              </div>
              <div className="font-display text-lg font-semibold leading-tight sm:text-xl">
                {currentStep?.instruction || `Navigate to ${zone.name}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              aria-label={voiceEnabled ? 'Mute voice guidance' : 'Enable voice guidance'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/10"
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
              Exit
            </button>
          </div>
        </div>
      </header>

      {/* Main Map + Turn List Split */}
      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
        <div className="relative min-h-[300px] lg:col-span-8">
          <div ref={mapContainerRef} className="h-full w-full" />

          {/* Floating Controls Bar */}
          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs shadow">
              <button
                type="button"
                onClick={() => setProfile('driving')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  profile === 'driving'
                    ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                <Car className="h-3.5 w-3.5" />
                Drive
              </button>
              <button
                type="button"
                onClick={() => setProfile('foot')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  profile === 'foot'
                    ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" />
                Walk
              </button>
            </div>

            <button
              type="button"
              onClick={activateGps}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium shadow ${
                originMode === 'GPS'
                  ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                  : 'border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text)]'
              }`}
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {originMode === 'GPS' ? 'Live GPS active' : 'Use my GPS'}
            </button>

            {originMode === 'GPS' && (
              <button
                type="button"
                onClick={() => {
                  setOriginMode('HUB');
                  setOrigin({
                    lat: cluster.latitude,
                    lng: cluster.longitude,
                    label: `${cluster.name} Hub`,
                  });
                }}
                className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 text-xs shadow"
              >
                Start from {cluster.name} Hub
              </button>
            )}
          </div>

          {gpsError && (
            <div className="absolute bottom-3 left-3 max-w-sm rounded-lg border border-[var(--sp-warning)]/40 bg-[var(--sp-surface)] px-3 py-2 text-xs shadow">
              {gpsError}
            </div>
          )}
        </div>

        {/* Right Side: Summary + Turn-by-Turn Steps */}
        <aside className="flex flex-col border-t border-[var(--sp-border)] bg-[var(--sp-surface)] lg:col-span-4 lg:border-l lg:border-t-0">
          <div className="border-b border-[var(--sp-border)] p-4">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-xs text-[var(--sp-text-muted)]">
                  From {origin.label} → {zone.name}
                </div>
                <div className="mt-1 flex items-baseline gap-2 font-display text-2xl font-semibold tabular-nums">
                  <span>{etaMins} min</span>
                  <span className="text-sm font-normal text-[var(--sp-text-secondary)]">
                    ({routeData ? `${routeData.total_distance_m} m` : '—'})
                  </span>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="font-medium text-[var(--sp-success)]">
                  {zone.snapshot.claimable_2w} 2W · {zone.snapshot.claimable_4w} 4W open
                </div>
                <div className="text-[11px] text-[var(--sp-text-muted)]">
                  {routeData?.routing_source === 'OSRM_STREET_NETWORK'
                    ? 'OSRM street route'
                    : 'Direct corridor fallback'}
                </div>
              </div>
            </div>

            {routeData && routeData.steps.length > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={activeStepIdx <= 0}
                  onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-[var(--sp-border)] text-xs font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev step
                </button>
                <button
                  type="button"
                  disabled={activeStepIdx >= routeData.steps.length - 1}
                  onClick={() =>
                    setActiveStepIdx((i) => Math.min(routeData.steps.length - 1, i + 1))
                  }
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md bg-[var(--sp-primary)] text-xs font-medium text-[var(--sp-primary-fg)] disabled:opacity-40"
                >
                  Next step
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--sp-border)] p-2">
            {routeData?.steps.map((step, idx) => {
              const active = idx === activeStepIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`flex w-full items-start gap-3 rounded-lg p-3 text-left text-xs transition-colors ${
                    active ? 'bg-[var(--sp-secondary)]' : 'hover:bg-[var(--sp-bg)]'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                      active
                        ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                        : 'bg-[var(--sp-bg)] text-[var(--sp-text-secondary)]'
                    }`}
                  >
                    <ManeuverIcon type={step.maneuver_type} modifier={step.modifier} />
                  </span>
                  <div className="flex-1">
                    <div className="font-medium text-[var(--sp-text)]">{step.instruction}</div>
                    <div className="mt-0.5 tabular-nums text-[11px] text-[var(--sp-text-muted)]">
                      {step.distance_m > 0 ? `${step.distance_m} m · ${step.duration_s}s` : 'Destination'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[var(--sp-border)] px-4 py-2.5 text-[11px] text-[var(--sp-text-muted)]">
            <span className="tabular-nums">
              Pin: {zone.latitude.toFixed(4)}, {zone.longitude.toFixed(4)}
            </span>
            <a
              href={zone.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--sp-text)] hover:underline"
            >
              External Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

