import Link from 'next/link';
import { Suspense } from 'react';
import HeaderSearch from '@/components/HeaderSearch';
import DeliveryCheckControl from '@/components/DeliveryCheck';

/** Everything a shopper sees. The Studio sits outside this on purpose. */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="header">
        <div className="wrap header-inner">
          <Link href="/" className="logo logo-img" aria-label="Refurb by Nestloop, shop home">
            <img src="/brand/refurb-logo.png" alt="Refurb by Nestloop" width={168} height={40} />
          </Link>
          <Suspense fallback={<div className="header-search" />}>
            <HeaderSearch />
          </Suspense>
          <Link className="header-link" href="/visit">
            Visit godown
          </Link>
          <a className="header-link" href="https://nestloop.in">
            Rent instead
          </a>
          <DeliveryCheckControl />
        </div>
      </header>

      {children}

      <footer className="footer">
        <div className="wrap footer-inner">
          <span>Nestloop godown, Eroor, Kochi. Visits Mon to Sat, 10 AM to 5 PM.</span>
          <span>Every unit is one piece, photographed before it is listed.</span>
        </div>
      </footer>
    </>
  );
}
