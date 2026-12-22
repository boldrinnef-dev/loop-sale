import { redirect } from 'next/navigation';
import LoginForm from '@/components/admin/LoginForm';
import { adminConfigured, getSession } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getSession()) redirect('/admin');

  return (
    <main className="admin-wrap admin-narrow">
      <h1 className="admin-title">Shop admin</h1>
      {adminConfigured() ? (
        <LoginForm />
      ) : (
        <div className="admin-card">
          <strong>Not set up yet</strong>
          <p>
            Add <code>ADMIN_SESSION_SECRET</code> and <code>ADMIN_PASSCODE</code> (plus{' '}
            <code>SALES_PASSCODE</code> and <code>OPS_PASSCODE</code> if you want them) in
            Vercel, then redeploy.
          </p>
        </div>
      )}
    </main>
  );
}
