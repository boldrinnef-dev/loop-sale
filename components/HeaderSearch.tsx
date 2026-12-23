'use client';

import { useSearchParams } from 'next/navigation';

/**
 * Search in the top bar, on every shop page. Always searches the stock list
 * on the homepage, keeping any category, grade or price filter already set.
 */
export default function HeaderSearch() {
  const sp = useSearchParams();
  const keep = (['c', 'g', 'p'] as const).filter((k) => sp.get(k));

  return (
    <form className="header-search" action="/#stock" role="search">
      {keep.map((k) => (
        <input key={k} type="hidden" name={k} value={sp.get(k) ?? ''} />
      ))}
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        name="q"
        defaultValue={sp.get('q') ?? ''}
        key={sp.get('q') ?? ''}
        placeholder="Search fridges, washing machines, brands…"
        aria-label="Search the stock"
        enterKeyHint="search"
      />
    </form>
  );
}
