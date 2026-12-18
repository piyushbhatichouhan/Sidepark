'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Box } from 'lucide-react';

const Junction3DScene = dynamic(
  () => import('@/components/landing/Junction3DScene').then((m) => m.Junction3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-xl border border-[#2B352D] bg-[#0B0F17] text-sm text-[#A2AEA3] sm:h-[420px]">
        Initializing 3D Nagpur Junction Twin...
      </div>
    ),
  }
);

const EASE_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HomeTwinShowcase({
  availableSpaces,
  laneLabel,
}: {
  availableSpaces: number;
  laneLabel: string;
}) {
  const [twinMode, setTwinMode] = useState<'BEFORE' | 'AFTER'>('AFTER');
  const reducedMotion = useReducedMotion();

  return (
    <section
      aria-label="Nagpur 3D Digital Twin"
      className="mt-8 bg-[var(--sp-asphalt)] py-12 text-[#E8EDE6] sm:py-16"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="overflow-hidden">
            <motion.div
              initial={reducedMotion ? false : { y: '100%', opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.7, ease: EASE_EXPO }}
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ABCA0]">
                <Box className="h-3.5 w-3.5" />
                <span>Live 3D Junction Twin</span>
              </div>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
                See kerbside gridlock clear in 3D.
              </h2>
            </motion.div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg border border-[#2B352D] bg-[#141A23] p-1 text-xs">
              <button
                type="button"
                onClick={() => setTwinMode('BEFORE')}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  twinMode === 'BEFORE'
                    ? 'bg-[var(--sp-congestion)] text-white'
                    : 'text-[#A2AEA3] hover:text-white'
                }`}
              >
                Before SidePark
              </button>
              <button
                type="button"
                onClick={() => setTwinMode('AFTER')}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  twinMode === 'AFTER'
                    ? 'bg-[var(--sp-emerald)] text-[var(--sp-asphalt)]'
                    : 'text-[#A2AEA3] hover:text-white'
                }`}
              >
                After SidePark
              </button>
            </div>

            <Link
              href="/twin"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2B352D] bg-[#141A23] px-3 text-xs font-medium text-[#E8EDE6] hover:border-[#9ABCA0]"
            >
              <span>Full Twin</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <Junction3DScene
          mode={twinMode}
          availableSpaces={availableSpaces}
          laneLabel={laneLabel}
        />
      </div>
    </section>
  );
}
