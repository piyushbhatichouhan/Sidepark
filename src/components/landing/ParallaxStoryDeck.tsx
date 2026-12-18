'use client';

import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { AlertTriangle, Compass, ShieldCheck, TrendingUp } from 'lucide-react';

const STORY_SCENES = [
  {
    id: 'problem',
    stage: 'Scene 1 · The Problem',
    title: 'Main roads choke on kerbside spillover',
    body: 'Along Variety Square in Sitabuldi and Shankar Nagar in Dharampeth, vehicles circle and double-park along narrow kerbs because drivers have no trustworthy visibility into nearby connecting lanes.',
    metricLabel: 'Illustrative kerb obstruction',
    metricValue: '1–1.5 lanes lost',
    accent: '#EF4444',
    Icon: AlertTriangle,
  },
  {
    id: 'opportunity',
    stage: 'Scene 2 · The Hidden Opportunity',
    title: 'Usable pockets sit 45 to 110 metres away',
    body: 'Modi Lanes 1–3, Canal Road Connector, and Sadar back-lanes carry distinct 2-wheeler and 4-wheeler capacity just steps from main retail corridors — invisible without structured junction discovery.',
    metricLabel: 'Walking distance across pilot lanes',
    metricValue: '45 m – 110 m',
    accent: '#D9A66F',
    Icon: Compass,
  },
  {
    id: 'trust',
    stage: 'Scene 3 · The Trust Layer',
    title: 'Human stewards, freshness decay, and legal gating',
    body: 'Tea-stall owners and assigned volunteers report counts without IoT hardware. An availability engine weights reliability, decays stale data after 30 minutes, and withholds unapproved lanes.',
    metricLabel: 'Source weights (prototype)',
    metricValue: '1.0 / 0.8 / 0.5',
    accent: '#456B55',
    Icon: ShieldCheck,
  },
  {
    id: 'outcome',
    stage: 'Scene 4 · The Outcome',
    title: 'Freer carriageways and governable curb space',
    body: 'QR junction signboards guide drivers straight into approved bays, atomic demonstration passes prevent last-slot double-claims, and NMC Command tracks compliance and conflicts.',
    metricLabel: 'Driver app required',
    metricValue: 'Zero install',
    accent: '#10B981',
    Icon: TrendingUp,
  },
];

export function ParallaxStoryDeck({
  liveOpenTotal,
}: {
  liveOpenTotal: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.4,
  });

  const shiftLeft = useTransform(smoothProgress, [0, 1], reducedMotion ? [0, 0] : [18, -18]);
  const shiftRight = useTransform(smoothProgress, [0, 1], reducedMotion ? [0, 0] : [-14, 14]);
  const barScale = useTransform(smoothProgress, [0.1, 0.9], [0.15, 1]);

  return (
    <section
      ref={containerRef}
      className="border-y border-[var(--sp-border)] bg-[var(--sp-surface)] py-16"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
              From kerbside gridlock to verified side-lane flow
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--sp-text-secondary)]">
              Four operational stages connecting street-level stewards, drivers, and municipal
              governance without street sensors.
            </p>
          </div>
          <div className="text-xs tabular-nums text-[var(--sp-text-muted)]">
            Live connected total across approved lanes:{' '}
            <strong className="text-[var(--sp-text)]">{liveOpenTotal} spaces</strong>
          </div>
        </div>

        {/* Scroll progress track */}
        <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-[var(--sp-bg)]">
          <motion.div
            style={{ scaleX: reducedMotion ? 1 : barScale, transformOrigin: 'left' }}
            className="h-full bg-[var(--sp-primary)]"
          />
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {STORY_SCENES.map((scene, idx) => {
            const Icon = scene.Icon;
            const yMotion = idx % 2 === 0 ? shiftLeft : shiftRight;
            return (
              <motion.article
                key={scene.id}
                style={{ y: yMotion }}
                className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--sp-text-secondary)]">
                    <Icon
                      className="h-4 w-4"
                      style={{ color: scene.accent }}
                      strokeWidth={1.5}
                    />
                    {scene.stage}
                  </span>
                  <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1 text-xs font-medium tabular-nums">
                    {scene.metricValue}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-xl font-semibold tracking-[-0.01em]">
                  {scene.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--sp-text-secondary)]">
                  {scene.body}
                </p>
                <div className="mt-4 text-[11px] text-[var(--sp-text-muted)]">
                  {scene.metricLabel}
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

