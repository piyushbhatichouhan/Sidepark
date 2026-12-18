'use client';

import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  NAGPUR_CLUSTERS,
  buildIllustrative3DBuildingsGeoJSON,
} from '@/lib/nagpur-geo';
import type { ClusterSlug, ZoneWithAvailability } from '@/types/sidepark';

interface Nagpur3DWebGLMapProps {
  clusterId: ClusterSlug;
  zones: ZoneWithAvailability[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  theme: 'light' | 'dark';
}

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const SCALE = 0.085; // ~11.7m per 3D unit
function projectCoord(lat: number, lng: number, originLat: number, originLng: number): [number, number] {
  const x = (lng - originLng) * 103000 * SCALE;
  const z = -(lat - originLat) * 111000 * SCALE;
  return [x, z];
}

function stateColorHex(state: string): string {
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

// GLSL Shader 1: Nagpur Urban Grid & Concentric Distance Rings
const GROUND_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GROUND_FRAG = `
  uniform float uTime;
  uniform vec3 uBgColor;
  uniform vec3 uGridColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 coord = vWorldPos.xz;
    vec2 grid = abs(fract(coord * 0.5 - 0.5) - 0.5) / fwidth(coord * 0.5);
    float line = min(grid.x, grid.y);
    float gridMask = 1.0 - min(line, 1.0);

    float dist = length(coord);
    float ring1 = smoothstep(0.18, 0.0, abs(dist - 4.25));
    float ring2 = smoothstep(0.18, 0.0, abs(dist - 8.5));
    float pulse = 0.5 + 0.5 * sin(uTime * 1.6 - dist * 0.5);

    vec3 col = mix(uBgColor, uGridColor, gridMask * 0.35);
    col = mix(col, uAccentColor, (ring1 + ring2) * (0.28 + 0.14 * pulse));

    float vignette = smoothstep(26.0, 9.0, dist);
    col = mix(uBgColor * 0.85, col, vignette);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// GLSL Shader 2: Parking Zone Radial Beacon Halo
const BEACON_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEACON_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uSelected;
  uniform float uReduced;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float wave = uReduced > 0.5 ? 0.5 : fract(uTime * 0.55);
    float ring = smoothstep(0.12, 0.0, abs(r - wave)) * (1.0 - wave);
    float core = smoothstep(0.95, 0.25, r) * (0.28 + uSelected * 0.32);
    float alpha = clamp(core + ring * (0.65 + uSelected * 0.35), 0.0, 0.92);

    gl_FragColor = vec4(uColor, alpha);
  }
`;

// GLSL Shader 3: Flowing Walking-Route Ribbon from Junction Hub to Side Lane
const ROUTE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ROUTE_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uSelected;
  uniform float uReduced;
  varying vec2 vUv;

  void main() {
    float flow = uReduced > 0.5 ? 0.0 : uTime * 1.4;
    float dash = smoothstep(0.35, 0.65, sin((vUv.x * 18.0 - flow) * 3.14159));
    float alpha = mix(0.25, 0.95, dash) * (0.55 + uSelected * 0.45);
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function GroundPlane({ theme, reducedMotion }: { theme: 'light' | 'dark'; reducedMotion: boolean }) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBgColor: { value: new THREE.Color(theme === 'dark' ? '#0B0F17' : '#EAEFE7') },
      uGridColor: { value: new THREE.Color(theme === 'dark' ? '#243028' : '#C9D3C5') },
      uAccentColor: { value: new THREE.Color(theme === 'dark' ? '#9ABCA0' : '#456B55') },
    }),
    [theme]
  );

  useFrame((_, delta) => {
    if (matRef.current && !reducedMotion) {
      matRef.current.uniforms.uTime.value += delta;
    }
  });

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
      <planeGeometry args={[56, 56]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={GROUND_VERT}
        fragmentShader={GROUND_FRAG}
        uniforms={uniforms}
      />
    </mesh>
  );
}

function WalkingRouteRibbon({
  endPos,
  color,
  selected,
  reducedMotion,
}: {
  endPos: [number, number];
  color: string;
  selected: boolean;
  reducedMotion: boolean;
}) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const geometry = useMemo(() => {
    const curve = new THREE.LineCurve3(
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(endPos[0], 0.08, endPos[1])
    );
    return new THREE.TubeGeometry(curve, 16, selected ? 0.09 : 0.055, 6, false);
  }, [endPos, selected]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uSelected: { value: selected ? 1 : 0 },
      uReduced: { value: reducedMotion ? 1 : 0 },
    }),
    [color, selected, reducedMotion]
  );

  useFrame((_, delta) => {
    if (matRef.current && !reducedMotion) {
      matRef.current.uniforms.uTime.value += delta;
    }
  });

  return (
    <mesh geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        vertexShader={ROUTE_VERT}
        fragmentShader={ROUTE_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function LaneBeaconNode({
  zone,
  position,
  selected,
  onSelect,
  reducedMotion,
  theme,
}: {
  zone: ZoneWithAvailability;
  position: [number, number];
  selected: boolean;
  onSelect: () => void;
  reducedMotion: boolean;
  theme: 'light' | 'dark';
}) {
  const beaconRef = useRef<THREE.ShaderMaterial | null>(null);
  const padRef = useRef<THREE.Mesh | null>(null);

  const color = stateColorHex(zone.snapshot.availability_state);
  const openTotal = zone.snapshot.claimable_2w + zone.snapshot.claimable_4w;
  const padHeight = Math.max(0.35, Math.min(2.2, 0.35 + openTotal * 0.065));

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(selected ? '#D9A66F' : color) },
      uSelected: { value: selected ? 1 : 0 },
      uReduced: { value: reducedMotion ? 1 : 0 },
    }),
    [color, selected, reducedMotion]
  );

  useFrame((state, delta) => {
    if (beaconRef.current && !reducedMotion) {
      beaconRef.current.uniforms.uTime.value += delta;
    }
    if (padRef.current && !reducedMotion && selected) {
      padRef.current.position.y = padHeight / 2 + Math.sin(state.clock.elapsedTime * 2.5) * 0.06;
    } else if (padRef.current) {
      padRef.current.position.y = padHeight / 2;
    }
  });

  return (
    <group position={[position[0], 0, position[1]]}>
      <WalkingRouteRibbon
        endPos={[-position[0], -position[1]]}
        color={selected ? '#D9A66F' : color}
        selected={selected}
        reducedMotion={reducedMotion}
      />

      {/* GLSL Pulsing Halo Disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[selected ? 3.2 : 2.3, selected ? 3.2 : 2.3]} />
        <shaderMaterial
          ref={beaconRef}
          vertexShader={BEACON_VERT}
          fragmentShader={BEACON_FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* 3D Extruded Parking Pad */}
      <mesh
        ref={padRef}
        position={[0, padHeight / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        castShadow
      >
        <boxGeometry args={[1.35, padHeight, 0.95]} />
        <meshStandardMaterial
          color={color}
          emissive={selected ? '#D9A66F' : color}
          emissiveIntensity={selected ? 0.45 : 0.18}
          roughness={0.35}
          metalness={0.15}
        />
      </mesh>

      {/* Floating 3D Label */}
      <Html position={[0, padHeight + 0.55, 0]} center distanceFactor={14}>
        <button
          type="button"
          onClick={onSelect}
          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-md transition-transform hover:scale-105 ${
            selected
              ? 'border-2 border-[#D9A66F] bg-[#26352C] text-white'
              : theme === 'dark'
                ? 'border border-[#39443B] bg-[#222B24]/95 text-[#E8EDE6]'
                : 'border border-[#E4E8E0] bg-white/95 text-[#26352C]'
          }`}
        >
          <span
            className="mr-1.5 inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          {zone.name} · <span className="tabular-nums">{zone.snapshot.claimable_2w} 2W · {zone.snapshot.claimable_4w} 4W</span>
        </button>
      </Html>
    </group>
  );
}

function Nagpur3DSceneContent({
  clusterId,
  zones,
  selectedZoneId,
  onSelectZone,
  theme,
  reducedMotion,
}: Nagpur3DWebGLMapProps & { reducedMotion: boolean }) {
  const cluster = NAGPUR_CLUSTERS[clusterId];
  const clusterZones = useMemo(
    () =>
      zones.filter(
        (z) =>
          z.zone_kind === 'GEOGRAPHIC_LANE' &&
          z.cluster_id === clusterId &&
          z.authorization_status === 'APPROVED'
      ),
    [zones, clusterId]
  );

  const contextBuildings = useMemo(() => {
    const geo = buildIllustrative3DBuildingsGeoJSON();
    return geo.features
      .map((f) => {
        const ring = f.geometry.coordinates[0];
        const avgLng = (ring[0][0] + ring[2][0]) / 2;
        const avgLat = (ring[0][1] + ring[2][1]) / 2;
        const [x, z] = projectCoord(avgLat, avgLng, cluster.latitude, cluster.longitude);
        const w = Math.abs(ring[1][0] - ring[0][0]) * 103000 * SCALE;
        const d = Math.abs(ring[2][1] - ring[1][1]) * 111000 * SCALE;
        const h = Math.max(0.6, (f.properties.height || 14) * 0.1);
        return { id: f.properties.id, x, z, w, d, h };
      })
      .filter((b) => Math.hypot(b.x, b.z) < 24);
  }, [cluster.latitude, cluster.longitude]);

  return (
    <>
      <ambientLight intensity={theme === 'dark' ? 0.55 : 0.78} />
      <directionalLight position={[12, 18, 10]} intensity={theme === 'dark' ? 0.85 : 1.1} castShadow />

      <GroundPlane theme={theme} reducedMotion={reducedMotion} />

      {/* Main Road Axis */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 1.3]} />
        <meshStandardMaterial color={theme === 'dark' ? '#1E2633' : '#CBD3C8'} roughness={0.9} />
      </mesh>

      {/* Cluster Junction Hub Pillar */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.25, 0.35, 1.2, 16]} />
          <meshStandardMaterial color="#456B55" emissive="#456B55" emissiveIntensity={0.3} />
        </mesh>
        <Html position={[0, 1.55, 0]} center distanceFactor={14}>
          <div className="whitespace-nowrap rounded-md border border-[#456B55] bg-[#26352C] px-2 py-0.5 text-[10px] font-semibold text-white shadow">
            {cluster.name} Hub
          </div>
        </Html>
      </group>

      {/* 3D Context Urban Blocks */}
      {contextBuildings.map((b) => (
        <mesh key={b.id} position={[b.x, b.h / 2, b.z]}>
          <boxGeometry args={[Math.max(0.8, b.w), b.h, Math.max(0.8, b.d)]} />
          <meshStandardMaterial
            color={theme === 'dark' ? '#232D27' : '#D5DDD3'}
            transparent
            opacity={0.72}
            roughness={0.85}
          />
        </mesh>
      ))}

      {/* Interactive Side-Lane Parking Beacons */}
      {clusterZones.map((zone) => {
        const pos = projectCoord(zone.latitude, zone.longitude, cluster.latitude, cluster.longitude);
        return (
          <LaneBeaconNode
            key={zone.id}
            zone={zone}
            position={pos}
            selected={zone.id === selectedZoneId}
            onSelect={() => onSelectZone(zone.id)}
            reducedMotion={reducedMotion}
            theme={theme}
          />
        );
      })}

      <OrbitControls
        enableDamping
        dampingFactor={0.07}
        minDistance={6}
        maxDistance={26}
        maxPolarAngle={Math.PI * 0.44}
      />
    </>
  );
}

export function Nagpur3DWebGLMap(props: Nagpur3DWebGLMapProps) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  const fallback = (
    <div className="flex h-[340px] items-center justify-center bg-[var(--sp-bg)] p-6 text-center text-xs text-[var(--sp-text-muted)] sm:h-[460px]">
      3D WebGL view unavailable on this device — switch to Schematic or 2D Map above.
    </div>
  );

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <div className="relative h-[320px] w-full overflow-hidden sm:h-[460px]">
        <Canvas
          shadows
          camera={{ position: [9, 10.5, 11.5], fov: 42 }}
          dpr={[1, 2]}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Nagpur3DSceneContent {...props} reducedMotion={reducedMotion} />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
