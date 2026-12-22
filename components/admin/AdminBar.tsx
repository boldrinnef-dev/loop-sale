import Link from 'next/link';
import { logout } from '@/app/admin/actions';

export default function AdminBar({ name, role }: { name: string; role: string }) {
  return (
    <div className="admin-bar">
      <Link href="/admin" className="logo">
        <span className="logo-name">Nestloop</span>
        <span className="logo-tag">Admin</span>
      </Link>
      <span className="admin-who">
        {name} · {role}
      </span>
      <Link href="/" className="admin-bar-link">
        View shop
      </Link>
      <form action={logout}>
        <button className="admin-bar-link">Sign out</button>
      </form>
    </div>
  );
}
