import AdminBar from '@/components/admin/AdminBar';
import UnitForm from '@/components/admin/UnitForm';
import { ROLE_LABEL, requireSession } from '@/lib/admin/session';
import { suggestCode } from '@/lib/admin/units';
import { writeConfigured } from '@/lib/admin/sanity-write';

export const dynamic = 'force-dynamic';

export default async function NewUnitPage() {
  const session = await requireSession();
  const code = writeConfigured() ? await suggestCode('refrigerator') : 'NLSLFD001';
  return (
    <main className="admin-wrap">
      <AdminBar name={session.name} role={ROLE_LABEL[session.role]} />
      <h1 className="admin-title">Add a unit</h1>
      <UnitForm role={session.role} suggestedCode={code} />
    </main>
  );
}
