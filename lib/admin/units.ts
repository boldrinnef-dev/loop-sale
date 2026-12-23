import 'server-only';
import { adminQuery } from './sanity-write';
import type { UnitStatus } from '@/lib/units';

/** How an advance can be paid. */
export const PAYMENT_MODES = ['UPI', 'Cash', 'Bank transfer'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/**
 * Resale product codes: NLSL + type + running number, e.g. NLSLFD012 for a
 * fridge, NLSLWM035 for a washing machine. Rental units use NLKOC, never this.
 */
export const CODE_TYPE: Record<string, string> = {
  refrigerator: 'FD',
  'washing-machine': 'WM',
  'air-conditioner': 'AC',
  wardrobe: 'WR',
  cot: 'CT',
  mattress: 'MT',
  sofa: 'SF',
  'study-table': 'ST',
  'dining-set': 'DS',
  'air-cooler': 'CL',
  'water-purifier': 'WP',
  'gas-stove': 'GS',
  'mixer-grinder': 'MG',
  'air-fryer': 'AF',
  other: 'OT'
};

export type AdminUnit = {
  _id: string;
  _rev: string;
  productCode: string;
  slug: string | null;
  title: string;
  category: string;
  brand: string | null;
  model: string | null;
  capacity: string | null;
  approxAgeYears: number | null;
  grade: 'A' | 'B' | null;
  conditionNote: string | null;
  salePrice: number | null;
  strikePrice: number | null;
  advanceAmount: number | null;
  advancePaid: number | null;
  advanceMode: string | null;
  advancePaidAt: string | null;
  warrantyEligible: boolean | null;
  status: UnitStatus | null;
  images: { key: string; ref: string }[] | null;
  defectImage: string | null;
  video: string | null;
  listedAt: string | null;
  soldAt: string | null;
  updatedBy: string | null;
  _updatedAt: string;
};

const FIELDS = `_id, _rev, productCode, "slug": slug.current, title, category, brand, model,
  capacity, approxAgeYears, grade, conditionNote, salePrice, strikePrice, advanceAmount, advancePaid, advanceMode, advancePaidAt,
  warrantyEligible, status, listedAt, soldAt, updatedBy, _updatedAt,
  "images": images[]{ "key": _key, "ref": asset._ref },
  "defectImage": defectImage.asset._ref,
  "video": video.asset._ref`;

export async function listUnits(): Promise<AdminUnit[]> {
  return adminQuery<AdminUnit[]>(
    `*[_type == "resaleUnit" && !(_id in path("drafts.**"))] | order(_updatedAt desc)[0...500]{ ${FIELDS} }`
  );
}

export async function getAdminUnit(id: string): Promise<AdminUnit | null> {
  return adminQuery<AdminUnit | null>(`*[_type == "resaleUnit" && _id == $id][0]{ ${FIELDS} }`, {
    id
  });
}

/** Next free code for a category, e.g. NLSLFD013 after NLSLFD012. */
export async function suggestCode(category: string): Promise<string> {
  const type = CODE_TYPE[category] ?? 'OT';
  const codes = await adminQuery<string[]>(`*[_type == "resaleUnit"].productCode`);
  // Count both the current format (NLSLFD012) and the older one (NL-SL-FD-0057),
  // so numbering carries on from the units already listed.
  const max = codes.reduce((m, c) => {
    const parsed = parseCode(c);
    return parsed && parsed.type === type && parsed.number > m ? parsed.number : m;
  }, 0);
  return `NLSL${type}${String(max + 1).padStart(3, '0')}`;
}

/** NLSLFD012 or the older NL-SL-FD-0057. */
export function parseCode(code: string): { type: string; number: number } | null {
  const m = code.toUpperCase().match(/^NL-?SL-?([A-Z]{2})-?(\d{2,})$/);
  return m ? { type: m[1], number: Number(m[2]) } : null;
}

export async function codeTaken(code: string, exceptId?: string): Promise<boolean> {
  const id = await adminQuery<string | null>(
    `*[_type == "resaleUnit" && upper(productCode) == upper($code) && _id != $except][0]._id`,
    { code, except: exceptId ?? '' }
  );
  return Boolean(id);
}
