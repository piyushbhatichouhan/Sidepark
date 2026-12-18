'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowUpRight, Compass, QrCode, ShieldCheck, BarChart3 } from 'lucide-react';

const FEATURES = [
  {
    id: 'discovery',
    num: '01',
    title: '45–110 m Side-Lane Discovery',
    caption: 'Separate 2W & 4W bays with 1-tap turn-by-turn directions.',
    stat: '4 Nagpur Hubs',
    href: '/find',
    accent: 'var(--sp-emerald)',
    Icon: Compass,
  },
  {
    id: 'trust',
    num: '02',
    title: 'Human-Verified Live Counts',
    caption: 'Shopkeepers & volunteers update slots via WhatsApp or 1-tap.',
    stat: '30m Freshness',
    href: '/steward',
    accent: 'var(--sp-primary)',
    Icon: ShieldCheck,
  },
  {
    id: 'norms',
    num: '03',
    title: 'NIT DCR 2015 Table-7 Norms',
    caption: 'Real congested-area demand vs off-street side-lane supply.',
    stat: 'Live Graphs',
    href: '#area-visuals',
    accent: 'var(--sp-accent)',
    Icon: BarChart3,
  },
  {
    id: 'governance',
    num: '04',
    title: 'NMC Command & QR Signboards',
    caption: 'Approve lanes, set P1/P2 rules, and print junction QR boards.',
    stat: 'Zero Driver App',
    href: '/nmc-admin',
    accent: 'var(--sp-primary)',
    Icon: QrCode,
  },
];

const EASE_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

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
    stiffness: 110,
    damping: 26,
    mass: 0.4,
  });

  const shiftLeft = useTransform(smoothProgress, [0, 1], reducedMotion ? [0, 0] : [26, -26]);
  const shiftRight = useTransform(smoothProgress, [0, 1], reducedMotion ? [0, 0] : [-22, 22]);
  const barScale = useTransform(smoothProgress, [0.1, 0.85], [0.1, 1]);

  return (
    <section
      ref={containerRef}
      className="border-y border-[var(--sp-border)] bg-[var(--sp-surface)] py-14 sm:py-20 overflow-hidden"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        {/* Animated Statement Reveal */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="overflow-hidden">
            <motion.h2
              initial={reducedMotion ? false : { y: '100%', opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.75, ease: EASE_EXPO }}
              className="font-display text-2xl font-semibold tracking-[-0.025em] sm:text-4xl"
            >
              45 metres off the main road.{' '}
              <span className="text-[var(--sp-primary)]">Zero sensors.</span>
            </motion.h2>
          </div>
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.6, delay: 0.1, ease: EASE_EXPO }}
            className="text-xs tabular-nums text-[var(--sp-text-muted)]"
          >
            Live open bays across Nagpur:{' '}
            <strong className="text-[var(--sp-text)]">{liveOpenTotal} spaces</strong>
          </motion.div>
        </div>

        {/* Scroll progress track */}
        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-[var(--sp-elevated)]">
          <motion.div
            style={{ scaleX: reducedMotion ? 1 : barScale, transformOrigin: 'left' }}
            className="h-full bg-[var(--sp-primary)]"
          />
        </div>

        {/* Parallax Feature Cards */}
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.Icon;
            const yMotion = idx % 2 === 0 ? shiftLeft : shiftRight;
            return (
              <motion.div
                key={feat.id}
                style={{ y: yMotion }}
                initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.65, delay: idx * 0.08, ease: EASE_EXPO }}
              >
                <Link
                  href={feat.href}
                  className="group flex h-full flex-col justify-between rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-5 transition-colors hover:border-[var(--sp-primary)]/50 sm:p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--sp-text-muted)] tabular-nums">
                        <Icon
                          className="h-4 w-4"
                          style={{ color: feat.accent }}
                          strokeWidth={1.75}
                        />
                        {feat.num}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--sp-text-secondary)]">
                        {feat.stat}
                        <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-lg font-semibold tracking-[-0.015em] text-[var(--sp-text)] sm:text-xl">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[var(--sp-text-secondary)]">
                      {feat.caption}
                    </p>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
