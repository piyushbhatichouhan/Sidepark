'use client';

import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { JunctionSvgFallback } from './JunctionSvgFallback';

interface Junction3DSceneProps {
  mode: 'BEFORE' | 'AFTER';
  availableSpaces: number;
  laneLabel?: string;
}

class SceneErrorBoundary extends Component<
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

function SmartSignboard({
  mode,
  availableSpaces,
  laneLabel,
}: {
  mode: 'BEFORE' | 'AFTER';
  availableSpaces: number;
  laneLabel: string;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = mode === 'AFTER' ? '#10B981' : '#EF4444';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 240);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 22px Inter, sans-serif';
      ctx.fillText('SIDEPARK NAGPUR · LIVE COUNTER', 30, 52);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 26px Inter, sans-serif';
      ctx.fillText(laneLabel.slice(0, 26), 30, 96);

      ctx.fillStyle = mode === 'AFTER' ? '#10B981' : '#F87171';
      ctx.font = '700 54px Manrope, sans-serif';
      ctx.fillText(
        mode === 'AFTER' ? `${availableSpaces} SPACES OPEN` : 'MAIN ROAD FULL',
        30,
        166
      );

      ctx.fillStyle = '#F59E0B';
      ctx.font = '500 22px Inter, sans-serif';
      ctx.fillText(
        mode === 'AFTER'
          ? '← TURN INTO SIDE LANE (45m WALK)'
          : 'KERBSIDE OBSTRUCTION DETECTED',
        30,
        214
      );
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, [mode, availableSpaces, laneLabel]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <group position={[-1.4, 0, -2.5]}>
      {/* Pole */}
      <mesh position={[0, 1.5, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.11, 3.0, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Sign housing */}
      <mesh position={[0, 2.75, 0]} castShadow>
        <boxGeometry args={[3.4, 1.7, 0.18]} />
        <meshStandardMaterial color="#1E293B" roughness={0.5} />
      </mesh>
      {/* Live CanvasTexture Screen */}
      <mesh position={[0, 2.75, 0.1]}>
        <planeGeometry args={[3.2, 1.55]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

function VehicleMesh({
  position,
  rotationY = 0,
  color,
  isTwoWheeler = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  color: string;
  isTwoWheeler?: boolean;
}) {
  if (isTwoWheeler) {
    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.28, 0]} castShadow>
          <boxGeometry args={[0.45, 0.38, 1.1]} />
          <meshStandardMaterial color={color} roughness={0.45} metalness={0.2} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.34, 0]} castShadow>
        <boxGeometry args={[1.15, 0.52, 2.3]} />
        <meshStandardMaterial color={color} roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.72, -0.1]} castShadow>
        <boxGeometry args={[0.96, 0.38, 1.2]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.3} metalness={0.15} />
      </mesh>
    </group>
  );
}

function MovingTraffic({ mode }: { mode: 'BEFORE' | 'AFTER' }) {
  const groupRef = useRef<THREE.Group>(null);
  const speed = mode === 'AFTER' ? 2.6 : 0.7;

  useFrame((_state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, idx) => {
      child.position.x += delta * speed * (idx % 2 === 0 ? 1 : -1);
      if (child.position.x > 9.5) child.position.x = -9.5;
      if (child.position.x < -9.5) child.position.x = 9.5;
    });
  });

  const vehicles =
    mode === 'BEFORE'
      ? [-7, -3.8, -0.6, 2.8, 6.2]
      : [-6.5, 0.5, 6.8];

  return (
    <group ref={groupRef}>
      {vehicles.map((x, idx) => (
        <VehicleMesh
          key={`${mode}-${idx}`}
          position={[x, 0, idx % 2 === 0 ? 1.85 : 0.1]}
          rotationY={Math.PI / 2}
          color={mode === 'AFTER' ? '#10B981' : '#F59E0B'}
        />
      ))}
    </group>
  );
}

function PersonMesh({
  position,
  rotationY = 0,
  shirtColor = '#456B55',
  pantsColor = '#1E293B',
  vestColor,
  isWalking = false,
  isGuiding = false,
  walkRange = [-5, 5],
  walkSpeed = 1.2,
}: {
  position: [number, number, number];
  rotationY?: number;
  shirtColor?: string;
  pantsColor?: string;
  vestColor?: string;
  isWalking?: boolean;
  isGuiding?: boolean;
  walkRange?: [number, number];
  walkSpeed?: number;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Group | null>(null);
  const rightLegRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (isWalking && groupRef.current) {
      const span = walkRange[1] - walkRange[0];
      const pingPong = ((t * walkSpeed) % (span * 2));
      const xPos =
        pingPong <= span
          ? walkRange[0] + pingPong
          : walkRange[1] - (pingPong - span);
      const dir = pingPong <= span ? 1 : -1;
      groupRef.current.position.x = xPos;
      groupRef.current.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      const swing = Math.sin(t * 5.2) * 0.45;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;
    } else if (isGuiding && rightArmRef.current) {
      rightArmRef.current.rotation.z = -0.75 + Math.sin(t * 3.0) * 0.25;
      rightArmRef.current.rotation.x = -0.35;
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      {/* Left Leg + Shoe */}
      <group ref={leftLegRef} position={[-0.085, 0.44, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.055, 0.28, 4, 8]} />
          <meshStandardMaterial color={pantsColor} roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.4, 0.03]} castShadow>
          <boxGeometry args={[0.1, 0.07, 0.17]} />
          <meshStandardMaterial color="#0F172A" roughness={0.7} />
        </mesh>
      </group>

      {/* Right Leg + Shoe */}
      <group ref={rightLegRef} position={[0.085, 0.44, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.055, 0.28, 4, 8]} />
          <meshStandardMaterial color={pantsColor} roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.4, 0.03]} castShadow>
          <boxGeometry args={[0.1, 0.07, 0.17]} />
          <meshStandardMaterial color="#0F172A" roughness={0.7} />
        </mesh>
      </group>

      {/* Pelvis / Hip */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <boxGeometry args={[0.26, 0.12, 0.16]} />
        <meshStandardMaterial color={pantsColor} roughness={0.8} />
      </mesh>

      {/* Torso */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[0.3, 0.38, 0.18]} />
        <meshStandardMaterial color={shirtColor} roughness={0.7} />
      </mesh>

      {/* Optional High-Vis Steward Vest */}
      {vestColor && (
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.315, 0.34, 0.195]} />
          <meshStandardMaterial
            color={vestColor}
            emissive={vestColor}
            emissiveIntensity={0.18}
            roughness={0.55}
          />
        </mesh>
      )}

      {/* Neck & Head */}
      <mesh position={[0, 0.94, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.05, 0.08, 8]} />
        <meshStandardMaterial color="#C68B59" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.07, 0]} castShadow>
        <sphereGeometry args={[0.115, 14, 14]} />
        <meshStandardMaterial color="#C68B59" roughness={0.65} />
      </mesh>
      {/* Hair */}
      <mesh position={[0, 1.12, -0.015]} castShadow>
        <sphereGeometry args={[0.118, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
        <meshStandardMaterial color="#1E1B18" roughness={0.85} />
      </mesh>

      {/* Left Arm */}
      <group ref={leftArmRef} position={[-0.2, 0.86, 0]}>
        <mesh position={[0, -0.17, 0]} castShadow>
          <capsuleGeometry args={[0.042, 0.24, 4, 8]} />
          <meshStandardMaterial color={shirtColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.34, 0]} castShadow>
          <sphereGeometry args={[0.042, 8, 8]} />
          <meshStandardMaterial color="#C68B59" roughness={0.65} />
        </mesh>
      </group>

      {/* Right Arm (with optional tablet for Steward) */}
      <group ref={rightArmRef} position={[0.2, 0.86, 0]}>
        <mesh position={[0, -0.17, 0]} castShadow>
          <capsuleGeometry args={[0.042, 0.24, 4, 8]} />
          <meshStandardMaterial color={shirtColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.34, 0]} castShadow>
          <sphereGeometry args={[0.042, 8, 8]} />
          <meshStandardMaterial color="#C68B59" roughness={0.65} />
        </mesh>
        {isGuiding && (
          <mesh position={[0.02, -0.36, 0.06]} rotation={[0.3, 0, 0]} castShadow>
            <boxGeometry args={[0.14, 0.02, 0.2]} />
            <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={0.35} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function NagpurJunctionWorld({
  mode,
  availableSpaces,
  laneLabel,
}: {
  mode: 'BEFORE' | 'AFTER';
  availableSpaces: number;
  laneLabel: string;
}) {
  const isAfter = mode === 'AFTER';

  const kerbCars = isAfter ? [] : [-6.8, -4.1, -1.2, 4.4, 7.1];
  const sideLaneBays: Array<[number, number]> = [
    [1.1, -4.6],
    [1.1, -6.4],
    [1.1, -8.2],
    [3.5, -4.6],
    [3.5, -6.4],
    [3.5, -8.2],
  ];

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[10, 16, 10]}
        intensity={1.3}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Base Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[28, 24]} />
        <meshStandardMaterial color="#182026" roughness={0.95} />
      </mesh>

      {/* Main Asphalt Road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.8]} receiveShadow>
        <planeGeometry args={[24, 5.6]} />
        <meshStandardMaterial color="#0B0F17" roughness={0.85} />
      </mesh>

      {/* Center Lane Dashed Markings */}
      {[-8, -5, -2, 1, 4, 7].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.01, 0.8]}>
          <planeGeometry args={[1.6, 0.12]} />
          <meshBasicMaterial color="#64748B" />
        </mesh>
      ))}

      {/* Pedestrian Sidewalk Strip */}
      <mesh position={[0, 0.06, -2.3]} receiveShadow>
        <boxGeometry args={[24, 0.12, 0.9]} />
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </mesh>

      {/* Connecting Side Lane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.3, 0.005, -6.2]} receiveShadow>
        <planeGeometry args={[4.4, 8.2]} />
        <meshStandardMaterial color="#111827" roughness={0.88} />
      </mesh>

      {/* Rajaram Library Gate Exclusion Zone (Red bordered pad at side lane entrance) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.9, 0.012, -3.1]}>
        <planeGeometry args={[1.5, 1.1]} />
        <meshBasicMaterial color="#EF4444" transparent opacity={0.38} />
      </mesh>

      {/* Individual Side-Lane Parking Bays */}
      {sideLaneBays.map(([x, z], idx) => (
        <group key={idx} position={[x, 0.015, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.4, 1.3]} />
            <meshBasicMaterial
              color={isAfter ? '#10B981' : '#475569'}
              transparent
              opacity={isAfter ? 0.35 : 0.2}
            />
          </mesh>
          {/* Parked vehicles in side lane once SidePark redirects drivers */}
          {isAfter && idx < 4 && (
            <VehicleMesh
              position={[0, 0, 0]}
              rotationY={Math.PI / 2}
              color={idx % 2 === 0 ? '#456B55' : '#D9A66F'}
              isTwoWheeler={idx >= 2}
            />
          )}
        </group>
      ))}

      {/* Kerbside Congested Vehicles (BEFORE SidePark) */}
      {kerbCars.map((x, idx) => (
        <VehicleMesh
          key={`kerb-${idx}`}
          position={[x, 0, -1.45]}
          rotationY={Math.PI / 2}
          color="#EF4444"
        />
      ))}

      {/* Moving Main-Road Traffic */}
      <MovingTraffic mode={mode} />

      {/* Smart Junction Signboard connected to Live App State */}
      <SmartSignboard
        mode={mode}
        availableSpaces={availableSpaces}
        laneLabel={laneLabel}
      />

      {/* Articulated Lane Steward guiding drivers into the side lane */}
      <PersonMesh
        position={[-0.3, 0.12, -2.3]}
        rotationY={0.35}
        shirtColor="#FFFFFF"
        pantsColor="#1E293B"
        vestColor="#10B981"
        isGuiding={isAfter}
      />

      {/* Articulated Pedestrians / Drivers walking along the Nagpur sidewalk */}
      <PersonMesh
        position={[-4.5, 0.12, -2.35]}
        shirtColor="#D9A66F"
        pantsColor="#334155"
        isWalking
        walkRange={[-8.2, -1.6]}
        walkSpeed={1.05}
      />
      <PersonMesh
        position={[5.2, 0.12, -2.25]}
        shirtColor="#60A5FA"
        pantsColor="#1E293B"
        isWalking
        walkRange={[3.8, 8.8]}
        walkSpeed={0.9}
      />

      {/* Contextual Nagpur Urban Commercial Buildings */}
      <mesh position={[-6.2, 2.0, -5.8]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 4.0, 5.2]} />
        <meshStandardMaterial color="#3B3A36" roughness={0.85} />
      </mesh>
      <mesh position={[-6.2, 4.15, -5.8]} castShadow>
        <boxGeometry args={[7.0, 0.3, 5.4]} />
        <meshStandardMaterial color="#D9A66F" roughness={0.75} />
      </mesh>
      <mesh position={[7.4, 1.8, -5.8]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 3.6, 5.2]} />
        <meshStandardMaterial color="#2D3748" roughness={0.85} />
      </mesh>
      <mesh position={[7.4, 3.75, -5.8]} castShadow>
        <boxGeometry args={[5.6, 0.3, 5.4]} />
        <meshStandardMaterial color="#456B55" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.4, 5.4]} castShadow receiveShadow>
        <boxGeometry args={[18, 2.8, 2.4]} />
        <meshStandardMaterial color="#252E38" roughness={0.9} />
      </mesh>

      <OrbitControls
        enablePan={false}
        minDistance={11}
        maxDistance={22}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 2.4}
        minAzimuthAngle={-Math.PI / 3}
        maxAzimuthAngle={Math.PI / 3}
      />
    </>
  );
}

export function Junction3DScene({
  mode,
  availableSpaces,
  laneLabel = 'Modi Lane Cluster',
}: Junction3DSceneProps) {
  const [useFallback, setUseFallback] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSmallMobile = window.innerWidth < 640;
    if (reduced) {
      setUseFallback(true);
      setFallbackReason('Reduced motion active');
      return;
    }
    if (isSmallMobile) {
      setUseFallback(true);
      setFallbackReason('Mobile lightweight mode');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      if (!canvas.getContext('webgl2') && !canvas.getContext('webgl')) {
        setUseFallback(true);
        setFallbackReason('WebGL unavailable');
      }
    } catch {
      setUseFallback(true);
      setFallbackReason('WebGL unavailable');
    }
  }, []);

  if (useFallback) {
    return (
      <JunctionSvgFallback
        mode={mode}
        availableSpaces={availableSpaces}
        reason={fallbackReason}
      />
    );
  }

  return (
    <SceneErrorBoundary
      fallback={
        <JunctionSvgFallback
          mode={mode}
          availableSpaces={availableSpaces}
          reason="3D renderer fallback"
        />
      }
    >
      <div className="relative h-[360px] w-full overflow-hidden rounded-xl border border-[#2B352D] bg-[#0B0F17] sm:h-[440px]">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [0, 9.5, 13.5], fov: 44 }}
        >
          <color attach="background" args={['#0B0F17']} />
          <NagpurJunctionWorld
            mode={mode}
            availableSpaces={availableSpaces}
            laneLabel={laneLabel}
          />
        </Canvas>
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-white/10 bg-[#0B0F17]/85 px-3 py-1.5 text-[11px] text-[#E8EDE6]">
          Illustrative Nagpur junction twin · Drag to orbit · Live signboard counter:{' '}
          <span className="font-semibold tabular-nums text-[#10B981]">
            {availableSpaces} open
          </span>
        </div>
      </div>
    </SceneErrorBoundary>
  );
}

