'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Layers, Compass, AlertTriangle, Navigation } from 'lucide-react';
import {
  NAGPUR_CLUSTERS,
  NAGPUR_EXCLUSION_ZONES,
  buildIllustrative3DBuildingsGeoJSON,
  buildIllustrativeLaneCorridor,
  buildIllustrativeWalkingGeoJSON,
} from '@/lib/nagpur-geo';
import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';
import { useTheme } from '@/components/ThemeProvider';

const Nagpur3DWebGLMap = dynamic(
  () => import('@/components/map/Nagpur3DWebGLMap').then((m) => m.Nagpur3DWebGLMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center bg-[var(--sp-bg)] text-xs text-[var(--sp-text-muted)] sm:h-[460px]">
        Initializing Three.js GLSL 3D Nagpur map...
      </div>
    ),
  }
);

interface NagpurParkingMapProps {
  clusterId: ClusterSlug;
  zones: ZoneWithAvailability[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  onNavigate?: (zone: ZoneWithAvailability) => void;
  showAllAuthorizationStates?: boolean;
}

function getStateHex(state: string): string {
  switch (state) {
    case 'AVAILABLE':
      return '#10B981';
    case 'LIMITED':
      return '#F59E0B';
    case 'FULL':
    case 'TEMPORARILY_CLOSED':
      return '#EF4444';
    default:
      return '#788279';
  }
}

function checkWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function NagpurParkingMap({
  clusterId,
  zones,
  selectedZoneId,
  onSelectZone,
  onNavigate,
  showAllAuthorizationStates = false,
}: NagpurParkingMapProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const markersRef = useRef<import('maplibre-gl').Marker[]>([]);

  const [viewMode, setViewMode] = useState<'WEBGL_3D' | '3D' | '2D' | 'SCHEMATIC'>('WEBGL_3D');
  const [webglReady, setWebglReady] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  const cluster = NAGPUR_CLUSTERS[clusterId];

  const visibleZones = useMemo(() => {
    return zones.filter(
      (z) =>
        z.zone_kind === 'GEOGRAPHIC_LANE' &&
        (showAllAuthorizationStates ? true : z.authorization_status === 'APPROVED')
    );
  }, [zones, showAllAuthorizationStates]);

  useEffect(() => {
    const supported = checkWebGL();
    setWebglReady(supported);
    if (!supported) {
      setViewMode('SCHEMATIC');
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'SCHEMATIC' || viewMode === 'WEBGL_3D' || !webglReady || !containerRef.current) return;

    let cancelled = false;
    let loadTimeoutId: number | undefined;

    async function initMap() {
      try {
        const maplibregl = (await import('maplibre-gl')).default;
        if (cancelled || !containerRef.current) return;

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
                      'raster-brightness-max': 0.55,
                      'raster-contrast': 0.22,
                      'raster-saturation': -0.4,
                    },
                  },
                ],
              };

        const map = new maplibregl.Map({
          container: containerRef.current,
          center: [cluster.longitude, cluster.latitude],
          zoom: 16.8,
          pitch: viewMode === '3D' ? 56 : 0,
          bearing: viewMode === '3D' ? -20 : 0,
          attributionControl: false,
          style: mapStyle,
        });

        map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
        map.addControl(
          new maplibregl.GeolocateControl({
            positionOptions: { enableHighAccuracy: true },
            trackUserLocation: true,
          }),
          'top-right'
        );
        map.addControl(new maplibregl.FullscreenControl(), 'top-right');
        map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

        loadTimeoutId = window.setTimeout(() => {
          if (cancelled) return;
          setMapError('Map tiles timed out — switched to fast schematic view');
          setViewMode('SCHEMATIC');
        }, 5000);

        map.on('load', () => {
          if (loadTimeoutId !== undefined) {
            window.clearTimeout(loadTimeoutId);
            loadTimeoutId = undefined;
          }
          if (cancelled) return;

          // 1. Illustrative 3D urban blocks
          map.addSource('ctx-buildings', {
            type: 'geojson',
            data: buildIllustrative3DBuildingsGeoJSON(),
          });
          map.addLayer({
            id: 'ctx-buildings-3d',
            type: 'fill-extrusion',
            source: 'ctx-buildings',
            paint: {
              'fill-extrusion-color': theme === 'dark' ? '#2B352D' : '#D5DDD3',
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.55,
            },
          });

          // 2. Exclusion / Delivery / Metro buffer GeoJSON overlays
          map.addSource('exclusions', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: NAGPUR_EXCLUSION_ZONES.map((ez) => ({
                type: 'Feature',
                properties: { id: ez.id, label: ez.label, type: ez.type },
                geometry: { type: 'Polygon', coordinates: [ez.coordinates] },
              })),
            },
          });
          map.addLayer({
            id: 'exclusions-fill',
            type: 'fill',
            source: 'exclusions',
            paint: {
              'fill-color': [
                'match',
                ['get', 'type'],
                'DELIVERY_DROP',
                '#D9A66F',
                'METRO_JUNCTION_BUFFER',
                '#58645C',
                '#EF4444',
              ],
              'fill-opacity': 0.24,
            },
          });
          map.addLayer({
            id: 'exclusions-outline',
            type: 'line',
            source: 'exclusions',
            paint: {
              'line-color': [
                'match',
                ['get', 'type'],
                'DELIVERY_DROP',
                '#D9A66F',
                '#EF4444',
              ],
              'line-width': 1.5,
              'line-dasharray': [2, 2],
            },
          });

          // 3. Illustrative walking paths from cluster center to lane coordinates
          map.addSource('walking-routes', {
            type: 'geojson',
            data: buildIllustrativeWalkingGeoJSON(visibleZones),
          });
          map.addLayer({
            id: 'walking-routes-line',
            type: 'line',
            source: 'walking-routes',
            paint: {
              'line-color': theme === 'dark' ? '#9ABCA0' : '#456B55',
              'line-width': 2,
              'line-dasharray': [3, 2],
              'line-opacity': 0.8,
            },
          });

          // 4. Color-coded illustrative side-lane corridors centered on exact coordinates
          map.addSource('lane-corridors', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: visibleZones.map((z) => ({
                type: 'Feature',
                properties: {
                  id: z.id,
                  name: z.name,
                  color: getStateHex(z.snapshot.availability_state),
                  openHeight: Math.max(
                    3,
                    Math.min(18, 3 + Math.round((z.snapshot.claimable_2w + z.snapshot.claimable_4w) * 0.45))
                  ),
                },
                geometry: {
                  type: 'Polygon',
                  coordinates: [buildIllustrativeLaneCorridor(z.latitude, z.longitude)],
                },
              })),
            },
          });
          map.addLayer({
            id: 'lane-corridors-fill',
            type: 'fill',
            source: 'lane-corridors',
            paint: {
              'fill-color': ['get', 'color'],
              'fill-opacity': 0.25,
            },
          });
          map.addLayer({
            id: 'lane-corridors-3d',
            type: 'fill-extrusion',
            source: 'lane-corridors',
            paint: {
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-height': viewMode === '3D' ? ['get', 'openHeight'] : 0,
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.72,
            },
          });
          map.addLayer({
            id: 'lane-corridors-line',
            type: 'line',
            source: 'lane-corridors',
            paint: {
              'line-color': ['get', 'color'],
              'line-width': 2.5,
            },
          });

          // Interactive click popup on exclusion / buffer zones
          map.on('click', 'exclusions-fill', (e) => {
            const feat = e.features?.[0];
            if (!feat) return;
            const label = feat.properties?.label || 'Restriction Zone';
            new maplibregl.Popup({ closeButton: true, maxWidth: '240px' })
              .setLngLat(e.lngLat)
              .setHTML(
                `<div style="font-size:12px;color:#26352C;"><strong>${label}</strong><div style="margin-top:2px;font-size:11px;opacity:0.8;">Illustrative buffer overlay</div></div>`
              )
              .addTo(map);
          });
          map.on('mouseenter', 'exclusions-fill', () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', 'exclusions-fill', () => {
            map.getCanvas().style.cursor = '';
          });
        });

        map.on('error', () => {
          // Raster tiles might be blocked offline; vector GeoJSON layers still render
        });

        // Add all 4 Nagpur Cluster Hub markers once
        (['sitabuldi', 'dharampeth', 'sadar', 'itwari'] as ClusterSlug[]).forEach((slug) => {
          const c = NAGPUR_CLUSTERS[slug];
          const clusterEl = document.createElement('div');
          clusterEl.className =
            'rounded-md border border-[#26352C] bg-[#26352C] px-2 py-1 text-[11px] font-medium text-[#F6F7F2] shadow-sm';
          clusterEl.textContent = `${c.name} Hub`;
          new maplibregl.Marker({ element: clusterEl })
            .setLngLat([c.longitude, c.latitude])
            .addTo(map);
        });

        mapRef.current = map;
      } catch (err) {
        setMapError(err instanceof Error ? err.message : 'Map renderer unavailable');
        setViewMode('SCHEMATIC');
      }
    }

    initMap();

    return () => {
      cancelled = true;
      if (loadTimeoutId !== undefined) {
        window.clearTimeout(loadTimeoutId);
      }
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [theme, viewMode, webglReady]);

  // Sync lane markers & flyTo on cluster / data changes without tearing down MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode === 'SCHEMATIC' || viewMode === 'WEBGL_3D') return;

    let active = true;
    import('maplibre-gl').then(({ default: maplibregl }) => {
      if (!active || !mapRef.current) return;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      for (const z of visibleZones) {
        const isSelected = z.id === selectedZoneId;
        const color = getStateHex(z.snapshot.availability_state);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', `${z.name}: ${z.snapshot.claimable_2w} 2W, ${z.snapshot.claimable_4w} 4W`);
        btn.style.cssText = `
          display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
          background:${isSelected ? (theme === 'dark' ? '#2B352D' : '#26352C') : theme === 'dark' ? '#222B24' : '#FFFFFF'};
          color:${isSelected ? '#FFFFFF' : theme === 'dark' ? '#E8EDE6' : '#26352C'};
          border:${isSelected ? '2px solid #D9A66F' : '1px solid rgba(38,53,44,0.22)'};
          font-size:11px;font-weight:600;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,0.18);
          font-variant-numeric:tabular-nums;white-space:nowrap;
        `;
        btn.innerHTML = `<span style="width:8px;height:8px;border-radius:999px;background:${color};display:inline-block;flex-shrink:0;"></span><span>${z.name}</span><span style="opacity:0.85;font-weight:500;">${z.snapshot.claimable_2w} 2W · ${z.snapshot.claimable_4w} 4W</span>`;
        btn.onclick = () => onSelectZone(z.id);

        const marker = new maplibregl.Marker({ element: btn })
          .setLngLat([z.longitude, z.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      }

      if (map.isStyleLoaded()) {
        const corridorSrc = map.getSource('lane-corridors') as import('maplibre-gl').GeoJSONSource | undefined;
        if (corridorSrc) {
          corridorSrc.setData({
            type: 'FeatureCollection',
            features: visibleZones.map((z) => ({
              type: 'Feature',
              properties: {
                id: z.id,
                name: z.name,
                color: getStateHex(z.snapshot.availability_state),
                openHeight: Math.max(
                  3,
                  Math.min(18, 3 + Math.round((z.snapshot.claimable_2w + z.snapshot.claimable_4w) * 0.45))
                ),
              },
              geometry: {
                type: 'Polygon',
                coordinates: [buildIllustrativeLaneCorridor(z.latitude, z.longitude)],
              },
            })),
          });
        }
        const walkSrc = map.getSource('walking-routes') as import('maplibre-gl').GeoJSONSource | undefined;
        if (walkSrc) {
          walkSrc.setData(buildIllustrativeWalkingGeoJSON(visibleZones));
        }
      }
    });

    return () => {
      active = false;
    };
  }, [visibleZones, selectedZoneId, theme, viewMode, onSelectZone]);

  // Fly to selected zone or cluster when changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode === 'SCHEMATIC' || viewMode === 'WEBGL_3D') return;
    const selected = visibleZones.find((z) => z.id === selectedZoneId);
    const targetLng = selected ? selected.longitude : cluster.longitude;
    const targetLat = selected ? selected.latitude : cluster.latitude;
    map.easeTo({
      center: [targetLng, targetLat],
      zoom: selected ? 17.1 : 16.3,
      pitch: viewMode === '3D' ? 52 : 0,
      bearing: viewMode === '3D' ? -18 : 0,
      duration: 500,
    });
  }, [clusterId, selectedZoneId, viewMode, cluster.latitude, cluster.longitude, visibleZones]);

  const clusterZones = visibleZones.filter((z) => z.cluster_id === clusterId);
  const focusedZone =
    clusterZones.find((z) => z.id === selectedZoneId) ?? clusterZones[0] ?? null;

  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-[var(--sp-text-secondary)]">
          <Compass className="h-4 w-4 text-[var(--sp-primary)]" strokeWidth={1.5} />
          <span className="font-semibold text-[var(--sp-text)]">{cluster.name}</span>
          <span className="hidden text-[var(--sp-text-muted)] sm:inline">· {cluster.landmark}</span>
        </div>

        <div className="flex w-full min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-md border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs [scrollbar-width:none] sm:w-auto [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            disabled={!webglReady}
            onClick={() => setViewMode('WEBGL_3D')}
            className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 font-medium transition-colors sm:px-2 sm:py-1 ${
              viewMode === 'WEBGL_3D'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] disabled:opacity-40'
            }`}
          >
            3D GLSL
          </button>
          <button
            type="button"
            disabled={!webglReady}
            onClick={() => setViewMode('3D')}
            className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 font-medium transition-colors sm:px-2 sm:py-1 ${
              viewMode === '3D'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] disabled:opacity-40'
            }`}
          >
            Street 3D
          </button>
          <button
            type="button"
            disabled={!webglReady}
            onClick={() => setViewMode('2D')}
            className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 font-medium transition-colors sm:px-2 sm:py-1 ${
              viewMode === '2D'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] disabled:opacity-40'
            }`}
          >
            2D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('SCHEMATIC')}
            className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 font-medium transition-colors sm:px-2 sm:py-1 ${
              viewMode === 'SCHEMATIC'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]'
            }`}
          >
            Schematic
          </button>
        </div>
      </div>

      {viewMode === 'SCHEMATIC' ? (
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--sp-text-muted)]">
            <span className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" strokeWidth={1.5} />
              Coordinate-projected 2D schematic ({cluster.name})
            </span>
            {mapError && (
              <span className="flex items-center gap-1 text-[var(--sp-warning)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                WebGL fallback active
              </span>
            )}
          </div>
          <svg
            viewBox="0 0 600 280"
            className="h-64 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)]"
            role="img"
            aria-label={`Schematic parking map for ${cluster.name}`}
          >
            <line
              x1="40"
              y1="140"
              x2="560"
              y2="140"
              stroke="var(--sp-border)"
              strokeWidth="16"
              strokeLinecap="round"
            />
            <text x="50" y="144" fill="var(--sp-text-muted)" fontSize="11" fontWeight="500">
              {cluster.landmark} (Main Road)
            </text>
            <circle cx="95" cy="140" r="8" fill="var(--sp-primary)" />
            <text x="76" y="168" fill="var(--sp-text-secondary)" fontSize="10.5" fontWeight="600">
              {cluster.name} Hub
            </text>
            {clusterZones.map((z, idx) => {
              const cx = 190 + idx * 105;
              const cy = idx % 2 === 0 ? 68 : 212;
              const midY = idx % 2 === 0 ? 104 : 176;
              const hex = getStateHex(z.snapshot.availability_state);
              const selected = z.id === selectedZoneId;
              return (
                <g
                  key={z.id}
                  onClick={() => onSelectZone(z.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <line
                    x1={cx}
                    y1={140}
                    x2={cx}
                    y2={cy}
                    stroke="var(--sp-primary)"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                  <rect
                    x={cx - 18}
                    y={midY - 8}
                    width="36"
                    height="16"
                    rx="4"
                    fill="var(--sp-bg)"
                    stroke="var(--sp-border)"
                    strokeWidth="1"
                  />
                  <text
                    x={cx}
                    y={midY + 3}
                    textAnchor="middle"
                    fill="var(--sp-text-secondary)"
                    fontSize="9"
                    fontWeight="600"
                  >
                    {z.walking_distance_m}m
                  </text>
                  <rect
                    x={cx - 48}
                    y={cy - 24}
                    width="96"
                    height="48"
                    rx="8"
                    fill="var(--sp-surface)"
                    stroke={selected ? 'var(--sp-accent)' : hex}
                    strokeWidth={selected ? 2.5 : 1.5}
                  />
                  <circle cx={cx - 34} cy={cy - 6} r="4.5" fill={hex} />
                  <text
                    x={cx - 24}
                    y={cy - 2}
                    fill="var(--sp-text)"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {z.name.slice(0, 12)}
                  </text>
                  <text
                    x={cx - 34}
                    y={cy + 14}
                    fill="var(--sp-text-secondary)"
                    fontSize="10"
                  >
                    {z.snapshot.claimable_2w} 2W · {z.snapshot.claimable_4w} 4W
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : viewMode === 'WEBGL_3D' ? (
        <div className="relative">
          <Nagpur3DWebGLMap
            clusterId={clusterId}
            zones={visibleZones}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
            theme={theme === 'dark' ? 'dark' : 'light'}
          />
          {focusedZone && onNavigate && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden items-center justify-between gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]/95 px-3.5 py-2.5 shadow-lg backdrop-blur-sm lg:flex">
              <div className="pointer-events-auto min-w-0">
                <div className="truncate font-display text-sm font-semibold text-[var(--sp-text)]">
                  {focusedZone.name}
                </div>
                <div className="mt-0.5 text-xs tabular-nums text-[var(--sp-text-secondary)]">
                  {focusedZone.walking_distance_m} m walk ·{' '}
                  <strong className="text-[var(--sp-text)]">{focusedZone.snapshot.claimable_2w}</strong> 2W ·{' '}
                  <strong className="text-[var(--sp-text)]">{focusedZone.snapshot.claimable_4w}</strong> 4W
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(focusedZone)}
                className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-3.5 text-xs font-semibold text-[var(--sp-primary-fg)] hover:opacity-90"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="relative">
          <div ref={containerRef} className="h-[340px] w-full sm:h-[460px]" />
          {focusedZone && onNavigate && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 hidden items-center justify-between gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]/95 px-3.5 py-2.5 shadow-lg backdrop-blur-sm lg:flex">
              <div className="pointer-events-auto min-w-0">
                <div className="truncate font-display text-sm font-semibold text-[var(--sp-text)]">
                  {focusedZone.name}
                </div>
                <div className="mt-0.5 text-xs tabular-nums text-[var(--sp-text-secondary)]">
                  {focusedZone.walking_distance_m} m walk ·{' '}
                  <strong className="text-[var(--sp-text)]">{focusedZone.snapshot.claimable_2w}</strong> 2W ·{' '}
                  <strong className="text-[var(--sp-text)]">{focusedZone.snapshot.claimable_4w}</strong> 4W
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(focusedZone)}
                className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-3.5 text-xs font-semibold text-[var(--sp-primary-fg)] hover:opacity-90"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-2 text-[11px] text-[var(--sp-text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sp-emerald)]" /> Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sp-amber)]" /> Limited
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sp-congestion)]" /> Full / No-Park
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sp-text-muted)]" /> Unverified
          </span>
        </div>
        <span>Tap any pin for exact directions</span>
      </div>
    </div>
  );
}

