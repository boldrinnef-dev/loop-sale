import Link from 'next/link';
import AdminBar from '@/components/admin/AdminBar';
import StatusButtons from '@/components/admin/StatusButtons';
import { ROLE_LABEL, requireSession } from '@/lib/admin/session';
import { adminImageUrl, explainSanityError, writeConfigured } from '@/lib/admin/sanity-write';
import { listUnits, type AdminUnit } from '@/lib/admin/units';
import { categoryLabel, rupees } from '@/lib/units';

export const dynamic = 'force-dynamic';

const TABS: { key: string; label: string; match: (u: AdminUnit) => boolean }[] = [
  { key: 'live', label: 'On sale', match: (u) => u.status === 'available' },
  { key: 'held', label: 'Reserved', match: (u) => u.status === 'reserved' },
  { key: 'draft', label: 'Drafts', match: (u) => u.status === 'draft' },
  { key: 'sold', label: 'Sold', match: (u) => u.status === 'sold' },
  { key: 'all', label: 'All', match: () => true }
];

export default async function AdminHome({
  searchParams
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const session = await requireSession();
  const { tab = 'live', q = '' } = await searchParams;

  if (!writeConfigured()) {
    return (
      <main className="admin-wrap">
        <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />
        <div className="admin-card">
          <strong>Stock is not connected</strong>
          <p>
            Add <code>SANITY_API_WRITE_TOKEN</code> in Vercel: an Editor token from
            sanity.io/manage, project nestloop.in, API, Tokens. Then redeploy.
          </p>
        </div>
      </main>
    );
  }

  let units: AdminUnit[];
  try {
    units = await listUnits();
  } catch (e) {
    return (
      <main className="admin-wrap">
        <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />
        <div className="admin-card">
          <strong>Could not load stock</strong>
          <p>{explainSanityError(e)}</p>
        </div>
      </main>
    );
  }
  const active = TABS.find((t) => t.key === tab) ?? TABS[0];
  const needle = q.trim().toLowerCase();
  const shown = units
    .filter(active.match)
    .filter(
      (u) =>
        !needle ||
        (u.productCode ?? '').toLowerCase().includes(needle) ||
        (u.title ?? '').toLowerCase().includes(needle) ||
        (u.brand ?? '').toLowerCase().includes(needle)
    );

  return (
    <main className="admin-wrap">
      <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />

      <div className="admin-head">
        <h1 className="admin-title">Stock</h1>
        <Link className="btn btn-small" href="/admin/new">
          + Add unit
        </Link>
      </div>

      <nav className="admin-tabs">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin?tab=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
            className="admin-tab"
            aria-current={t.key === active.key ? 'page' : undefined}
          >
            {t.label} <span>{units.filter(t.match).length}</span>
          </Link>
        ))}
      </nav>

      <form className="admin-search">
        <input type="hidden" name="tab" value={active.key} />
        <input name="q" defaultValue={q} placeholder="Search code, title or brand" />
      </form>

      {shown.length === 0 ? (
        <p className="admin-empty">Nothing here.</p>
      ) : (
        <ul className="admin-list">
          {shown.map((u) => {
            const thumb = adminImageUrl(u.images?.[0]?.ref, 160);
            return (
              <li key={u._id} className="admin-row">
                <Link href={`/admin/unit/${u._id}`} className="admin-row-main">
                  <span className="admin-thumb">
                    {thumb ? <img src={thumb} alt="" /> : <span>No photo</span>}
                  </span>
                  <span className="admin-row-text">
                    <strong>{u.title || 'Untitled unit'}</strong>
                    <span className="mono">
                      {u.productCode || 'No code'} · {categoryLabel(u.category)}
                      {u.grade ? ` · Grade ${u.grade}` : ''}
                    </span>
                    <span>
                      {u.salePrice ? rupees(u.salePrice) : 'No price'} ·{' '}
                      {u.images?.length ?? 0} photos
                      {u.updatedBy ? ` · last change by ${u.updatedBy}` : ''}
                    </span>
                  </span>
                </Link>
                <StatusButtons
                  id={u._id}
                  status={u.status}
                  advanceDefault={u.advanceAmount ?? 1000}
                  paid={u.advancePaid ? { amount: u.advancePaid, mode: u.advanceMode ?? '' } : null}
                />
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
