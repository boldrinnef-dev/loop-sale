import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Nestloop Shop admin',
  robots: { index: false, follow: false }
};

/** Staff area. Sits outside the shop's header and footer on purpose. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin">{children}</div>;
}
