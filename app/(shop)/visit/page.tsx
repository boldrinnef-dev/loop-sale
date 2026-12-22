import type { Metadata } from 'next';
import Link from 'next/link';
import VisitForm from '@/components/VisitForm';
import { GODOWN, hoursLine, mapEmbedUrl } from '@/lib/godown';
import { sanityConfigured } from '@/lib/sanity';
import { SAMPLE_UNITS } from '@/lib/sample';
import { getUnit, type Unit } from '@/lib/units';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Visit the godown, Nestloop Shop',
  description:
    'See a refurbished fridge or washing machine running before you book. Eroor, Kochi, Monday to Saturday, 10 AM to 5 PM.'
};

async function resolveUnit(slug: string | undefined): Promise<Unit | null> {
  if (!slug) return null;
  if (sanityConfigured) return getUnit(slug);
  return SAMPLE_UNITS.find((u) => u.slug === slug) ?? null;
}

export default async function VisitPage({
  searchParams
}: {
  searchParams: Promise<{ unit?: string }>;
}) {
  const { unit: slug } = await searchParams;
  const unit = await resolveUnit(slug);
  const embed = mapEmbedUrl();

  return (
    <main className="wrap book-page">
      <Link href={unit ? `/unit/${unit.slug}` : '/'} className="back">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M10 3L5 8l5 5"
            fill="none"
            stroke="#0F3B5C"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Back
      </Link>

      <h1 className="book-title">Visit the godown</h1>
      <p className="visit-intro">
        Come and see it running before you book. Every unit is plugged in and checked
        in front of you.
      </p>

      <section className="godown-card">
        {embed ? (
          <iframe
            className="godown-map"
            src={embed}
            title={`Map of ${GODOWN.name}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : null}
        <div className="godown-info">
          <strong>{GODOWN.name}</strong>
          <span>{GODOWN.area}</span>
          <span>{hoursLine()}. Closed Sunday.</span>
          <a className="btn btn-small" href={GODOWN.mapsLink} target="_blank" rel="noopener">
            Get directions
          </a>
        </div>
      </section>

      <VisitForm
        whatsappNumber={process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || ''}
        unitCode={unit?.status === 'available' ? unit.productCode : undefined}
        unitTitle={unit?.status === 'available' ? unit.title : undefined}
      />
    </main>
  );
}
