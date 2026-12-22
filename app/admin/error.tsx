'use client';

import Link from 'next/link';

/** Admin crash screen: says what happened instead of a blank error page. */
export default function AdminError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="admin-wrap admin-narrow">
      <h1 className="admin-title">Something went wrong</h1>
      <div className="admin-card">
        <p>{error.message || 'The page hit an error.'}</p>
        {error.digest ? <p className="mono">Reference: {error.digest}</p> : null}
        <p>Send a screenshot of this to Boldrin, then try again.</p>
      </div>
      <div className="admin-actions">
        <button className="btn" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn btn-ghost" href="/admin">
          Back to stock
        </Link>
      </div>
    </main>
  );
}
