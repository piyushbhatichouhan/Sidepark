'use client';

import React, { useState } from 'react';
import { MessageCircle, PhoneCall, Send, ArrowUpRight } from 'lucide-react';
import type { ZoneWithAvailability } from '@/types/sidepark';

interface ChannelSimulatorsProps {
  selectedZone: ZoneWithAvailability | null;
  allApprovedZones: ZoneWithAvailability[];
  canOperateSelected: boolean;
  onSendWhatsApp: (command: string) => Promise<string>;
}

const WHATSAPP_PRESETS = [
  { label: '2W +2', desc: '+2 open 2W' },
  { label: '2W -1', desc: '-1 open 2W' },
  { label: '4W +1', desc: '+1 open 4W' },
  { label: 'FULL', desc: 'Mark full' },
  { label: 'OPEN', desc: 'Reopen' },
  { label: 'रिकामी 6', desc: 'Marathi: 6 open' },
  { label: 'फुल', desc: 'Hindi/Marathi: full' },
];

export function ChannelSimulators({
  selectedZone,
  allApprovedZones,
  canOperateSelected,
  onSendWhatsApp,
}: ChannelSimulatorsProps) {
  const [waInput, setWaInput] = useState('2W +2');
  const [waSending, setWaSending] = useState(false);
  const [waThread, setWaThread] = useState<Array<{ from: 'STEWARD' | 'BOT'; text: string; time: string }>>([
    {
      from: 'BOT',
      text: 'SidePark Steward Bot (Simulator): Send "2W +2", "2W -1", "4W +1", "FULL", "OPEN", or "रिकामी 6".',
      time: 'Now',
    },
  ]);

  const [callerNumber, setCallerNumber] = useState('+91-98230-XXXXX');
  const [missedCallCluster, setMissedCallCluster] = useState<'sitabuldi' | 'dharampeth' | 'sadar'>(
    'sitabuldi'
  );
  const [smsReply, setSmsReply] = useState<{
    caller: string;
    laneName: string;
    availableText: string;
    directionsUrl: string;
    time: string;
  } | null>(null);

  const handleWaSend = async (cmdText: string) => {
    if (!selectedZone || !canOperateSelected || !cmdText.trim()) return;
    setWaSending(true);
    const nowLabel = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setWaThread((prev) => [...prev, { from: 'STEWARD', text: cmdText.trim(), time: nowLabel }]);
    try {
      const reply = await onSendWhatsApp(cmdText.trim());
      setWaThread((prev) => [...prev, { from: 'BOT', text: reply, time: nowLabel }]);
    } catch (err) {
      setWaThread((prev) => [
        ...prev,
        {
          from: 'BOT',
          text: err instanceof Error ? err.message : 'Unable to process command.',
          time: nowLabel,
        },
      ]);
    } finally {
      setWaSending(false);
    }
  };

  const triggerMissedCall = () => {
    const candidates = allApprovedZones
      .filter(
        (z) =>
          z.cluster_id === missedCallCluster &&
          z.authorization_status === 'APPROVED' &&
          z.snapshot.policy_status.is_permitted_now &&
          z.snapshot.claimable_2w + z.snapshot.claimable_4w > 0
      )
      .sort((a, b) => a.walking_distance_m - b.walking_distance_m);

    const best = candidates[0];
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    if (!best) {
      setSmsReply({
        caller: callerNumber,
        laneName: 'No open approved lane right now',
        availableText: 'All nearby lanes full or restricted.',
        directionsUrl: '',
        time,
      });
      return;
    }

    setSmsReply({
      caller: callerNumber,
      laneName: `${best.name} (${best.walking_distance_m}m walk)`,
      availableText: `${best.snapshot.claimable_2w} 2W, ${best.snapshot.claimable_4w} 4W open`,
      directionsUrl: best.google_maps_url,
      time,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* WhatsApp Simulator */}
      <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
        <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-[var(--sp-success)]" strokeWidth={1.5} />
            <h3 className="font-display text-sm font-semibold">
              WhatsApp Steward Simulator
            </h3>
          </div>
          <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 text-[11px] text-[var(--sp-text-muted)]">
            Simulated API · Updates live DB
          </span>
        </div>

        <p className="mt-2 text-xs text-[var(--sp-text-secondary)]">
          Demonstrates zero-app steward reporting over WhatsApp shorthand. Updates the shared
          availability state for{' '}
          <span className="font-medium text-[var(--sp-text)]">
            {selectedZone?.name || 'selected lane'}
          </span>
          .
        </p>

        <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs">
          {waThread.map((msg, idx) => (
            <div
              key={idx}
              className={`max-w-[88%] rounded-lg px-3 py-2 ${
                msg.from === 'STEWARD'
                  ? 'ml-auto bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]'
                  : 'border border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--sp-text)]'
              }`}
            >
              <div>{msg.text}</div>
              <div className="mt-1 text-[10px] opacity-70">{msg.time}</div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {WHATSAPP_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={!canOperateSelected || waSending}
              onClick={() => handleWaSend(p.label)}
              title={p.desc}
              className="rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 py-1 text-xs font-medium text-[var(--sp-text)] hover:bg-[var(--sp-elevated)] disabled:opacity-40"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleWaSend(waInput);
          }}
          className="mt-3 flex gap-2"
        >
          <input
            type="text"
            aria-label="WhatsApp command input"
            maxLength={140}
            value={waInput}
            onChange={(e) => setWaInput(e.target.value)}
            disabled={!canOperateSelected}
            placeholder='Command e.g. "2W +2" or "रिकामी 6"'
            className="h-9 flex-1 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-base text-[var(--sp-text)] focus-visible:border-[var(--sp-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sp-primary)] sm:text-xs"
          />
          <button
            type="submit"
            disabled={!canOperateSelected || waSending}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--sp-primary)] px-3 text-xs font-medium text-[var(--sp-primary-fg)] disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
            Send
          </button>
        </form>
      </section>

      {/* Missed-Call SMS Simulator */}
      <section className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4">
        <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-[var(--sp-accent)]" strokeWidth={1.5} />
            <h3 className="font-display text-sm font-semibold">
              Missed-Call SMS Discovery Simulator
            </h3>
          </div>
          <span className="rounded border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2 py-0.5 text-[11px] text-[var(--sp-text-muted)]">
            Simulated Gateway
          </span>
        </div>

        <p className="mt-2 text-xs text-[var(--sp-text-secondary)]">
          Demonstrates how feature-phone drivers could ring a junction number (no real toll-free
          gateway connected) and receive live approved side-lane recommendations via SMS.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-[var(--sp-text-muted)]">
              Simulated caller ID
            </label>
            <input
              type="text"
              value={callerNumber}
              onChange={(e) => setCallerNumber(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs tabular-nums text-[var(--sp-text)]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--sp-text-muted)]">
              Junction dialled
            </label>
            <select
              value={missedCallCluster}
              onChange={(e) =>
                setMissedCallCluster(e.target.value as 'sitabuldi' | 'dharampeth' | 'sadar')
              }
              className="mt-1 h-9 w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 text-xs text-[var(--sp-text)]"
            >
              <option value="sitabuldi">Sitabuldi (1800-XXX-0101 Sim)</option>
              <option value="dharampeth">Dharampeth (1800-XXX-0102 Sim)</option>
              <option value="sadar">Sadar (1800-XXX-0103 Sim)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={triggerMissedCall}
          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3.5 text-xs font-medium text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]"
        >
          <PhoneCall className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.5} />
          Simulate missed call
        </button>

        {smsReply && (
          <div className="mt-3 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs">
            <div className="flex items-center justify-between text-[11px] text-[var(--sp-text-muted)]">
              <span>Simulated SMS to {smsReply.caller}</span>
              <span>{smsReply.time}</span>
            </div>
            <p className="mt-1.5 font-medium text-[var(--sp-text)]">
              SidePark Nagpur: Nearest open lane is {smsReply.laneName}.
            </p>
            <p className="mt-0.5 text-[var(--sp-text-secondary)]">
              Live estimate: {smsReply.availableText}.
            </p>
            {smsReply.directionsUrl && (
              <a
                href={smsReply.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[var(--sp-primary)] underline"
              >
                Open Google Maps pin
                <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

