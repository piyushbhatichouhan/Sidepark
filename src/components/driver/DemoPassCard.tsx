'use client';

import React, { useEffect, useState } from 'react';
import { Printer, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';
import type { ParkingPass } from '@/types/sidepark';

interface DemoPassCardProps {
  pass: ParkingPass;
  onClose?: () => void;
}

export function DemoPassCard({ pass, onClose }: DemoPassCardProps) {
  const [remainingText, setRemainingText] = useState('');
  const [isExpiredNow, setIsExpiredNow] = useState(pass.status === 'EXPIRED');

  useEffect(() => {
    const update = () => {
      const diff = new Date(pass.expires_at).getTime() - Date.now();
      if (diff <= 0 || pass.status !== 'ACTIVE') {
        setIsExpiredNow(true);
        setRemainingText('00:00:00');
        return;
      }
      setIsExpiredNow(false);
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemainingText(
        `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [pass.expires_at, pass.status]);

  return (
    <div className="print-only-board rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sp-border)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`h-4 w-4 ${isExpiredNow ? 'text-[var(--sp-danger)]' : 'text-[var(--sp-success)]'}`}
              strokeWidth={1.75}
            />
            <span className="text-xs font-medium text-[var(--sp-text-secondary)]">
              SidePark Demonstration Pass — Availability Claim Recorded
            </span>
          </div>
          <h3 className="mt-1 font-display text-xl font-semibold tabular-nums text-[var(--sp-text)]">
            {pass.pass_code}
          </h3>
        </div>
        <span
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
            isExpiredNow
              ? 'bg-[var(--sp-danger)]/15 text-[var(--sp-danger)]'
              : 'bg-[var(--sp-success)]/15 text-[var(--sp-success)]'
          }`}
        >
          {isExpiredNow ? 'Expired' : 'Active claim'}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Vehicle registration</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-[var(--sp-text)]">
            {pass.vehicle_number}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Vehicle class</dt>
          <dd className="mt-0.5 font-medium text-[var(--sp-text)]">
            {pass.vehicle_type === '2W' ? '2-Wheeler' : '4-Wheeler'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Assigned lane</dt>
          <dd className="mt-0.5 font-medium text-[var(--sp-text)]">{pass.zone_name}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Issued at</dt>
          <dd className="mt-0.5 text-xs tabular-nums text-[var(--sp-text-secondary)]">
            {new Date(pass.issued_at).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Expires at</dt>
          <dd className="mt-0.5 text-xs tabular-nums text-[var(--sp-text-secondary)]">
            {new Date(pass.expires_at).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--sp-text-muted)]">Remaining window</dt>
          <dd className="mt-0.5 flex items-center gap-1 font-medium tabular-nums text-[var(--sp-text)]">
            <Clock className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.5} />
            {remainingText}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-xs text-[var(--sp-text-secondary)]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sp-warning)]" strokeWidth={1.5} />
        <div>
          <strong className="font-medium text-[var(--sp-text)]">Prototype notice:</strong>{' '}
          {pass.legal_notice} Always follow on-street NMC and Nagpur Traffic Police signage.
        </div>
      </div>

      <div className="no-print mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium text-[var(--sp-text)] hover:bg-[var(--sp-elevated)]"
        >
          <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
          Print pass
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg bg-[var(--sp-primary)] px-3 text-xs font-medium text-[var(--sp-primary-fg)] hover:opacity-90"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}

