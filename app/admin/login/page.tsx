import { redirect } from 'next/navigation';
import LoginForm from '@/components/admin/LoginForm';
import { getSession, setupProblems } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getSession()) redirect('/admin');
  const problems = setupProblems();

  return (
    <main className="admin-wrap admin-narrow">
      <h1 className="admin-title">Shop admin</h1>
      {problems.length === 0 ? (
        <LoginForm />
      ) : (
        <div className="admin-card">
          <strong>Not set up yet</strong>
          <ul className="setup-list">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p>Fix these in Vercel, Environment Variables, then redeploy.</p>
        </div>
      )}
    </main>
  );
}
