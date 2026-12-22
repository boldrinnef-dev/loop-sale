'use client';

import { useState, useTransition } from 'react';
import { setStatus } from '@/app/admin/actions';
import type { UnitStatus } from '@/lib/units';

const LABEL: Record<UnitStatus, string> = {
  draft: 'Draft',
  available: 'On sale',
  reserved: 'Reserved',
  sold: 'Sold',
  withdrawn: 'Withdrawn'
};

/** What a unit can move to from where it is. Keeps the row to two or three buttons. */
const NEXT: Record<UnitStatus, UnitStatus[]> = {
  draft: ['available', 'withdrawn'],
  available: ['reserved', 'sold', 'withdrawn'],
  reserved: ['sold', 'available'],
  sold: ['available'],
  withdrawn: ['draft', 'available']
};

const ACTION: Partial<Record<UnitStatus, string>> = {
  available: 'Put on sale',
  reserved: 'Advance paid',
  sold: 'Mark sold',
  withdrawn: 'Take down',
  draft: 'Back to draft'
};

const MODES = ['UPI', 'Cash', 'Bank transfer'];

type Props = {
  id: string;
  status: UnitStatus | null;
  /** The unit's booking advance, pre-filled in the payment box. */
  advanceDefault?: number;
  /** What was recorded when the advance came in, if it has. */
  paid?: { amount: number; mode: string } | null;
};

export default function StatusButtons({ id, status: raw, advanceDefault = 1000, paid }: Props) {
  const status: UnitStatus = raw && raw in NEXT ? raw : 'draft';
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState(String(advanceDefault));
  const [mode, setMode] = useState<string | null>(null);

  function run(next: UnitStatus, payment?: { amount: number; mode: string }) {
    setError(null);
    start(async () => {
      try {
        const problem = await setStatus(id, next, payment);
        if (problem) setError(problem);
        else setAsking(false);
      } catch {
        setError('Could not save. Reload the page and try again.');
      }
    });
  }

  function go(next: UnitStatus) {
    if (next === 'reserved') {
      setAmount(String(advanceDefault));
      setMode(null);
      setError(null);
      setAsking(true);
      return;
    }
    // Undoing a sale or a reservation is rare and easy to fat-finger.
    if ((status === 'sold' || status === 'reserved') && next === 'available') {
      if (!confirm('Put this unit back on sale? Only do this if the deal fell through.')) return;
    }
    run(next);
  }

  function confirmAdvance() {
    const value = Number(amount);
    if (!value || value <= 0) return setError('Enter the amount received.');
    if (!mode) return setError('Pick how it was paid.');
    run('reserved', { amount: value, mode });
  }

  return (
    <div className="admin-status">
      <span className={`status-pill status-${status}`}>{LABEL[status]}</span>
      {paid && (status === 'reserved' || status === 'sold') ? (
        <span className="paid-note">
          Advance Rs {paid.amount.toLocaleString('en-IN')}
          {paid.mode ? ` · ${paid.mode}` : ''}
        </span>
      ) : null}
      <div className="admin-status-actions">
        {NEXT[status].map((n) => (
          <button
            key={n}
            type="button"
            className={`status-btn${n === 'withdrawn' || n === 'draft' ? ' quiet' : ''}`}
            disabled={pending}
            onClick={() => go(n)}
          >
            {ACTION[n]}
          </button>
        ))}
      </div>
      {error && !asking ? <p className="field-note bad">{error}</p> : null}

      {asking ? (
        <div className="pay-backdrop" onClick={() => !pending && setAsking(false)}>
          <div
            className="pay-box"
            role="dialog"
            aria-modal="true"
            aria-label="Advance received"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Advance received</h3>
            <div className="field">
              <label htmlFor={`pay-${id}`}>Amount (Rs)</label>
              <input
                id={`pay-${id}`}
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <div className="field">
              <span className="field-label">Paid by</span>
              <div className="pick-chips">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="pick-chip"
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            {error ? <p className="field-note bad">{error}</p> : null}
            <div className="pay-actions">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={pending}
                onClick={() => setAsking(false)}
              >
                Cancel
              </button>
              <button type="button" className="btn" disabled={pending} onClick={confirmAdvance}>
                {pending ? 'Saving…' : 'Mark reserved'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
