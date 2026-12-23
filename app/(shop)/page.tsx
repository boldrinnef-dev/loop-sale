import Link from 'next/link';
import Filters, { PRICE_BANDS, type Active } from '@/components/Filters';
import SetupNotice from '@/components/SetupNotice';
import UnitCard from '@/components/UnitCard';
import { sanityConfigured } from '@/lib/sanity';
import { SAMPLE_UNITS } from '@/lib/sample';
import { CATEGORIES, categoryLabel, getCatalog, type Unit } from '@/lib/units';
import { FREE_RADIUS_KM, MAX_RADIUS_KM, PER_KM } from '@/lib/delivery';

export const revalidate = 15;

const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '';

export default async function CatalogPage({
  searchParams
}: {
  searchParams: Promise<{ c?: string; p?: string; g?: string; q?: string }>;
}) {
  const sp = await searchParams;

  const catalog = sanityConfigured
    ? await getCatalog()
    : {
        available: SAMPLE_UNITS.filter((u) => u.status === 'available'),
        recentlySold: SAMPLE_UNITS.filter((u) => u.status !== 'available')
      };

  const everything = [...catalog.available, ...catalog.recentlySold];
  const present = CATEGORIES.filter((cat) =>
    everything.some((u) => u.category === cat.value)
  );
  const band = PRICE_BANDS.find((b) => b.value === sp.p) ?? null;

  const active: Active = {
    c: present.some((p) => p.value === sp.c) ? sp.c! : null,
    p: band ? band.value : null,
    g: sp.g === 'A' || sp.g === 'B' ? sp.g : null
  };

  const query = (sp.q ?? '').trim().slice(0, 60);
  const filtering = Boolean(active.c || active.p || active.g || query);
  const fits = (u: Unit) => matches(u, active) && searchHit(u, query);
  const available = catalog.available.filter(fits);
  // Reserved units stay in the main grid, marked, so the catalogue shows
  // stock moving. Only sold units drop into the section below.
  const reserved = catalog.recentlySold.filter((u) => u.status === 'reserved').filter(fits);
  const sold = catalog.recentlySold.filter((u) => u.status === 'sold').filter(fits);
  const shown = [...available, ...reserved];

  return (
    <main>
      <Hero />

      {!sanityConfigured && <SetupNotice />}

      {present.length > 0 && (
        <nav className="chips" aria-label="Filter by category">
          <Link href="/" className="chip" aria-current={active.c === null}>
            All
          </Link>
          {present.map((cat) => (
            <Link
              key={cat.value}
              href={`/?c=${cat.value}`}
              className="chip"
              aria-current={active.c === cat.value}
            >
              {cat.label}
            </Link>
          ))}
        </nav>
      )}

      <div className="wrap catalog" id="stock">
        {present.length > 0 && (
          <Filters active={active} categories={present} units={everything} />
        )}

        <div className="catalog-main">
          {query ? (
            <p className="search-note">
              Showing results for <strong>“{query}”</strong>.{' '}
              <Link href="/#stock">Clear search</Link>
            </p>
          ) : null}

          <div className="count-row">
            <strong>
              {available.length} available
              {reserved.length > 0 ? ` · ${reserved.length} reserved` : ''}
            </strong>
            {shown.length > 0 && (
              <span>Every unit is one piece. Once it goes, it is gone.</span>
            )}
          </div>

          {shown.length > 0 ? (
            <div className="grid">
              {shown.map((unit) => (
                <UnitCard key={unit.productCode} unit={unit} />
              ))}
            </div>
          ) : (
            <SoldOut filtering={filtering} hasSold={sold.length > 0} />
          )}

          {sold.length > 0 && (
            <section className="sold-section">
              <div className="sold-head">
                <h2>Recently sold</h2>
                <span>
                  These have gone. New stock lands at the godown most weeks.
                </span>
              </div>
              <div className="grid">
                {sold.map((unit) => (
                  <UnitCard key={unit.productCode} unit={unit} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <Faq />
    </main>
  );
}

function SoldOut({ filtering, hasSold }: { filtering: boolean; hasSold: boolean }) {
  if (filtering) {
    return (
      <div className="empty">
        <h2>Nothing in stock matching that</h2>
        <p>
          Try clearing a filter. {hasSold && 'What sold recently is below.'} New stock
          lands at the godown most weeks.
        </p>
        <p>
          <Link href="/">Show everything</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="empty">
      <h2>Everything has sold</h2>
      <p>
        We buy and refurbish a fresh batch most weeks, so this does not stay empty for
        long. Tell us what you are looking for and we will message you the day something
        matching lands, before it goes on the site.
      </p>
      {WHATSAPP && (
        <p>
          <a
            className="btn btn-inline"
            href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
              'Hi Nestloop, nothing is in stock on the shop right now. Can you tell me when something turns up? I am looking for:'
            )}`}
            target="_blank"
            rel="noopener"
          >
            Tell us what you need
          </a>
        </p>
      )}
    </div>
  );
}

/** Every word typed must appear somewhere in the unit's title, brand, code, size or category. */
function searchHit(unit: Unit, query: string): boolean {
  if (!query) return true;
  const hay = [
    unit.title,
    unit.brand,
    unit.model,
    unit.capacity,
    unit.productCode,
    categoryLabel(unit.category),
    unit.category === 'refrigerator' ? 'fridge' : '',
    unit.grade ? `grade ${unit.grade}` : ''
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => hay.includes(word.replace(/s$/, '')));
}

function matches(unit: Unit, active: Active): boolean {
  if (active.c && unit.category !== active.c) return false;
  if (active.g && unit.grade !== active.g) return false;
  if (active.p) {
    const band = PRICE_BANDS.find((b) => b.value === active.p);
    if (band && (unit.salePrice < band.min || unit.salePrice > band.max)) return false;
  }
  return true;
}

function Hero() {
  // The banner carries the headline and two drawn buttons. Transparent links
  // sit exactly over those buttons, measured from the artwork in percent so
  // they stay aligned at every screen width. Separate artwork for phones.
  return (
    <section className="hero hero-banner">
      <h1 className="sr-only">Set up your home for less. Rent or buy appliances and furniture in Kochi.</h1>
      <div className="wrap">
        <div className="banner banner-desktop">
          <img
            src="/banner/home-desktop.webp"
            alt="Set up your home for less. Rent or buy appliances and furniture in Kochi."
            width={2400}
            height={600}
            fetchPriority="high"
          />
          <a className="banner-hit" href="#stock" style={{ left: '4.5%', top: '70%', width: '21.6%', height: '19.4%' }}>
            <span className="sr-only">See what is in stock</span>
          </a>
          <Link className="banner-hit" href="/visit" style={{ left: '26.9%', top: '70%', width: '19.2%', height: '19.4%' }}>
            <span className="sr-only">Visit the godown</span>
          </Link>
        </div>
        <div className="banner banner-phone">
          <img
            src="/banner/home-phone.webp"
            alt="Set up your home for less. Rent or buy appliances and furniture in Kochi."
            width={1080}
            height={1080}
            fetchPriority="high"
          />
          <a className="banner-hit" href="#stock" style={{ left: '4.6%', top: '33.7%', width: '46.2%', height: '11.5%' }}>
            <span className="sr-only">See what is in stock</span>
          </a>
          <Link className="banner-hit" href="/visit" style={{ left: '52.6%', top: '33.7%', width: '42.9%', height: '11.5%' }}>
            <span className="sr-only">Visit the godown</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'What does Nestloop do?',
    a: 'We rent and sell home essentials in Kochi: refurbished fridges and washing machines, plus furniture. This page is for buying. To rent monthly instead, go to nestloop.in.'
  },
  {
    q: 'Is the unit in the photos the one I get?',
    a: 'Yes. Every listing is one physical unit with its own photos, dents included. Grade A works and looks clean; Grade B works and shows wear, with a close-up of every mark. Once a unit sells, it is gone.'
  },
  {
    q: 'How do I book?',
    a: `Pay Rs 1,000 to book the unit and your delivery slot. The rest is paid when it reaches your door, in cash or UPI. The Rs 1,000 is part of the price, not an extra.`
  },
  {
    q: 'How much is delivery?',
    a: `Free within ${FREE_RADIUS_KM} km of our Eroor godown. Beyond that it is Rs ${PER_KM} a km, up to ${MAX_RADIUS_KM} km. Enter your pincode at the top of the page to see your fee before you book.`
  },
  {
    q: 'Can I see it working before I buy?',
    a: (
      <>
        Yes. <Link href="/visit">Book a godown visit</Link>, Monday to Saturday, 10 AM to 5
        PM, and we will switch it on in front of you.
      </>
    )
  },
  {
    q: 'What if something goes wrong after delivery?',
    a: 'Every refurbished appliance comes with a one-month warranty: if a fault shows up in that month, we exchange it. When you book you can add six months of repairs on top: Silver, Rs 499, covers the technician\'s labour and you pay only for parts; Gold, Rs 899, covers labour and parts both.'
  }
];

function Faq() {
  return (
    <section className="faq" id="faq">
      <div className="wrap">
        <h2>Questions people ask</h2>
        {FAQ.map((item) => (
          <details key={item.q} className="faq-item">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
