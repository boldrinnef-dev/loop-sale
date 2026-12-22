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

export default function StatusButtons({ id, status: raw }: { id: string; status: UnitStatus | null }) {
  const status: UnitStatus = raw && raw in NEXT ? raw : 'draft';
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function go(next: UnitStatus) {
    // Undoing a sale or a reservation is rare and easy to fat-finger.
    if ((status === 'sold' || status === 'reserved') && next === 'available') {
      if (!confirm('Put this unit back on sale? Only do this if the deal fell through.')) return;
    }
    setError(null);
    start(async () => {
      try {
        const problem = await setStatus(id, next);
        if (problem) setError(problem);
      } catch {
        setError('Could not save. Check your connection and try again.');
      }
    });
  }

  return (
    <div className="admin-status">
      <span className={`status-pill status-${status}`}>{LABEL[status]}</span>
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
      {error ? <p className="field-note bad">{error}</p> : null}
    </div>
  );
}
