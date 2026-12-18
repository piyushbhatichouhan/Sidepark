'use client';

import React from 'react';

interface JunctionSvgFallbackProps {
  mode: 'BEFORE' | 'AFTER';
  availableSpaces: number;
  reason?: string;
}

export function JunctionSvgFallback({
  mode,
  availableSpaces,
  reason,
}: JunctionSvgFallbackProps) {
  const isAfter = mode === 'AFTER';

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#2B352D] bg-[#0B0F17] p-4 text-[#E8EDE6]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A2AEA3]">
        <span>
          Illustrative Nagpur Junction Isometric View ({isAfter ? 'After SidePark' : 'Before SidePark'})
        </span>
        {reason && <span>{reason}</span>}
      </div>

      <svg
        viewBox="0 0 720 360"
        className="h-auto w-full rounded-lg bg-[#0B0F17]"
        role="img"
        aria-label={`Nagpur junction ${isAfter ? 'after' : 'before'} SidePark`}
      >
        {/* Urban building blocks */}
        <rect x="24" y="24" width="170" height="120" rx="6" fill="#1B2230" stroke="#2D3748" />
        <rect x="244" y="24" width="180" height="120" rx="6" fill="#1E2636" stroke="#2D3748" />
        <rect x="520" y="24" width="176" height="120" rx="6" fill="#1B2230" stroke="#2D3748" />

        {/* Pedestrian path */}
        <rect x="20" y="164" width="680" height="14" fill="#2A3241" />

        {/* Main road */}
        <rect x="20" y="178" width="680" height="126" fill="#161C26" />
        <line
          x1="28"
          y1="241"
          x2="692"
          y2="241"
          stroke="#4A5568"
          strokeWidth="2"
          strokeDasharray="14 12"
        />

        {/* Connecting side lane */}
        <rect x="435" y="24" width="76" height="154" fill="#1B2230" />
        <text x="444" y="42" fill="#9ABCA0" fontSize="10" fontWeight="600">
          SIDE LANE
        </text>

        {/* Exclusion gate zone */}
        <rect
          x="442"
          y="138"
          width="62"
          height="24"
          fill="rgba(239,68,68,0.22)"
          stroke="#EF4444"
          strokeDasharray="4 2"
        />
        <text x="446" y="153" fill="#FCA5A5" fontSize="8">
          GATE CLEAR
        </text>

        {/* Individual side-lane parking bays */}
        {[52, 76, 100].map((y, idx) => (
          <g key={y}>
            <rect
              x="445"
              y={y}
              width="24"
              height="18"
              rx="2"
              fill={isAfter ? 'rgba(16,185,129,0.28)' : 'rgba(148,163,184,0.12)'}
              stroke={isAfter ? '#10B981' : '#475569'}
            />
            <rect
              x="477"
              y={y}
              width="24"
              height="18"
              rx="2"
              fill={
                isAfter && idx < 2
                  ? 'rgba(16,185,129,0.28)'
                  : 'rgba(148,163,184,0.12)'
              }
              stroke={isAfter ? '#10B981' : '#475569'}
            />
          </g>
        ))}

        {/* Kerbside parked vehicles (heavy in BEFORE, cleared in AFTER) */}
        {(isAfter ? [120] : [70, 145, 220, 295, 370, 540, 615]).map((x) => (
          <rect
            key={x}
            x={x}
            y="186"
            width="48"
            height="22"
            rx="4"
            fill={isAfter ? '#456B55' : '#EF4444'}
            opacity={isAfter ? 0.5 : 0.85}
          />
        ))}

        {/* Moving main-road cars */}
        {(isAfter ? [90, 280, 510] : [80, 160, 240, 320, 520, 600]).map((x) => (
          <rect
            key={`m-${x}`}
            x={x}
            y="256"
            width="50"
            height="24"
            rx="4"
            fill={isAfter ? '#10B981' : '#F59E0B'}
          />
        ))}

        {/* Smart junction signboard */}
        <rect
          x="298"
          y="112"
          width="126"
          height="52"
          rx="6"
          fill="#111827"
          stroke={isAfter ? '#10B981' : '#EF4444'}
          strokeWidth="2"
        />
        <text x="310" y="131" fill="#A2AEA3" fontSize="9">
          SIDEPARK SIGNBOARD
        </text>
        <text
          x="310"
          y="151"
          fill={isAfter ? '#10B981' : '#FCA5A5'}
          fontSize="14"
          fontWeight="700"
        >
          {isAfter ? `${availableSpaces} OPEN` : 'KERB CONGESTED'}
        </text>
      </svg>
    </div>
  );
}

