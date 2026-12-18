'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Layers, Compass, AlertTriangle } from 'lucide-react';
import {
  NAGPUR_CLUSTERS,
  NAGPUR_EXCLUSION_ZONES,
  buildIllustrative3DBuildingsGeoJSON,
  buildIllustrativeLaneCorridor,
  buildIllustrativeWalkingGeoJSON,
} from '@/lib/nagpur-geo';
import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';
import { useTheme } from '@/components/ThemeProvider';

interface NagpurParkingMapProps {
  clusterId: ClusterSlug;
  zones: ZoneWithAvailability[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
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
  showAllAuthorizationStates = false,
}: NagpurParkingMapProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const markersRef = useRef<import('maplibre-gl').Marker[]>([]);

  const [viewMode, setViewMode] = useState<'3D' | '2D' | 'SCHEMATIC'>('3D');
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
    if (viewMode === 'SCHEMATIC' || !webglReady || !containerRef.current) return;

    let cancelled = false;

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
          zoom: 16.7,
          pitch: viewMode === '3D' ? 52 : 0,
          bearing: viewMode === '3D' ? -18 : 0,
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

        map.on('load', () => {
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
              'fill-opacity': 0.35,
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

        // Add all 3 Nagpur Cluster Hub markers once
        (['sitabuldi', 'dharampeth', 'sadar'] as ClusterSlug[]).forEach((slug) => {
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
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [theme, viewMode, webglReady]);

  // Sync lane markers & flyTo on cluster / data changes without tearing down MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode === 'SCHEMATIC') return;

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
          display:flex;align-items:center;gap:6px;padding:4px 8px;border-radius:6px;
          background:${theme === 'dark' ? '#222B24' : '#FFFFFF'};
          color:${theme === 'dark' ? '#E8EDE6' : '#26352C'};
          border:${isSelected ? '2px solid #D9A66F' : '1px solid rgba(38,53,44,0.22)'};
          font-size:11px;font-weight:600;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.14);
          font-variant-numeric:tabular-nums;white-space:nowrap;
        `;
        btn.innerHTML = `<span style="width:8px;height:8px;border-radius:999px;background:${color};display:inline-block;"></span><span>${z.name}</span><span style="opacity:0.75">${z.snapshot.claimable_2w}·${z.snapshot.claimable_4w}</span>`;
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
    if (!map || viewMode === 'SCHEMATIC') return;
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

  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-[var(--sp-text-secondary)]">
          <Compass className="h-4 w-4 text-[var(--sp-primary)]" strokeWidth={1.5} />
          <span className="font-medium text-[var(--sp-text)]">{cluster.name}</span>
          <span className="hidden sm:inline">· {cluster.landmark}</span>
          <span className="tabular-nums text-[var(--sp-text-muted)]">
            ({cluster.latitude.toFixed(4)}, {cluster.longitude.toFixed(4)})
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5 text-xs">
          <button
            type="button"
            disabled={!webglReady}
            onClick={() => setViewMode('3D')}
            className={`rounded px-2 py-1 font-medium transition-colors ${
              viewMode === '3D'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] disabled:opacity-40'
            }`}
          >
            3D Map
          </button>
          <button
            type="button"
            disabled={!webglReady}
            onClick={() => setViewMode('2D')}
            className={`rounded px-2 py-1 font-medium transition-colors ${
              viewMode === '2D'
                ? 'bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                : 'text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] disabled:opacity-40'
            }`}
          >
            2D Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('SCHEMATIC')}
            className={`rounded px-2 py-1 font-medium transition-colors ${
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
            <text x="50" y="144" fill="var(--sp-text-muted)" fontSize="11">
              {cluster.landmark} (Main Road)
            </text>
            <circle cx="95" cy="140" r="8" fill="var(--sp-text)" />
            <text x="72" y="170" fill="var(--sp-text-secondary)" fontSize="11">
              Hub {cluster.latitude.toFixed(4)}, {cluster.longitude.toFixed(4)}
            </text>
            {clusterZones.map((z, idx) => {
              const cx = 190 + idx * 105;
              const cy = idx % 2 === 0 ? 68 : 212;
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
                    x={cx - 46}
                    y={cy - 24}
                    width="92"
                    height="48"
                    rx="8"
                    fill="var(--sp-surface)"
                    stroke={selected ? 'var(--sp-accent)' : hex}
                    strokeWidth={selected ? 2.5 : 1.5}
                  />
                  <circle cx={cx - 32} cy={cy - 6} r="4.5" fill={hex} />
                  <text
                    x={cx - 22}
                    y={cy - 2}
                    fill="var(--sp-text)"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {z.name.slice(0, 13)}
                  </text>
                  <text
                    x={cx - 32}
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
      ) : (
        <div ref={containerRef} className="h-[340px] w-full sm:h-[460px]" />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 py-2 text-[11px] text-[var(--sp-text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Limited
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Full / Exclusion
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#788279]" /> Stale / Unknown
          </span>
        </div>
        <span>
          Corridors, 3D blocks, exclusion buffers, and walking lines are illustrative; pins use exact seed coordinates.
        </span>
      </div>
    </div>
  );
}

