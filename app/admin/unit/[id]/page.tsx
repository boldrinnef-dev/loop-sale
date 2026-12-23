import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminBar from '@/components/admin/AdminBar';
import StatusButtons from '@/components/admin/StatusButtons';
import UnitForm from '@/components/admin/UnitForm';
import { ROLE_LABEL, requireSession } from '@/lib/admin/session';
import { adminFileUrl, adminImageUrl, explainSanityError } from '@/lib/admin/sanity-write';
import type { AdminUnit } from '@/lib/admin/units';
import { getAdminUnit } from '@/lib/admin/units';

export const dynamic = 'force-dynamic';

export default async function EditUnitPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  let unit: AdminUnit | null;
  try {
    unit = await getAdminUnit(decodeURIComponent(id));
  } catch (e) {
    return (
      <main className="admin-wrap">
        <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />
        <div className="admin-card">
          <strong>Could not load this unit</strong>
          <p>{explainSanityError(e)}</p>
        </div>
      </main>
    );
  }
  if (!unit) notFound();

  const previews: Record<string, string> = {};
  for (const img of unit.images ?? []) {
    const url = adminImageUrl(img.ref, 300);
    if (url) previews[img.ref] = url;
  }
  if (unit.defectImage) {
    const url = adminImageUrl(unit.defectImage, 300);
    if (url) previews[unit.defectImage] = url;
  }

  return (
    <main className="admin-wrap">
      <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />
      <div className="admin-head">
        <h1 className="admin-title">{unit.productCode}</h1>
        {unit.slug && unit.status !== 'draft' ? (
          <Link href={`/unit/${unit.slug}`} className="admin-bar-link" target="_blank">
            View on shop
          </Link>
        ) : null}
      </div>
      <div className="admin-card">
        <StatusButtons
          id={unit._id}
          status={unit.status}
          advanceDefault={unit.advanceAmount ?? 1000}
          paid={unit.advancePaid ? { amount: unit.advancePaid, mode: unit.advanceMode ?? '' } : null}
        />
      </div>
      <UnitForm
        role={session.role}
        unit={unit}
        previews={previews}
        videoUrl={adminFileUrl(unit.video)}
      />
    </main>
  );
}
