'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  endSession,
  requireSession,
  roleForPasscode,
  startSession
} from '@/lib/admin/session';
import { explainSanityError, mutate } from '@/lib/admin/sanity-write';
import { PAYMENT_MODES, codeTaken, getAdminUnit, parseCode, suggestCode } from '@/lib/admin/units';
import type { UnitStatus } from '@/lib/units';

export type LoginState = { error: string | null; name?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const name = String(form.get('name') || '').trim();
  const passcode = String(form.get('passcode') || '');
  if (name.length < 2) return { error: 'Enter your name, so changes show who made them.', name };
  const role = roleForPasscode(passcode);
  if (!role) return { error: 'That passcode is not right.', name };
  await startSession(role, name);
  redirect('/admin');
}

export async function logout() {
  await endSession();
  redirect('/admin/login');
}

export async function nextCode(category: string): Promise<string> {
  await requireSession();
  return suggestCode(category);
}

const STATUSES: UnitStatus[] = ['draft', 'available', 'reserved', 'sold', 'withdrawn'];

function refreshShop(slug: string | null) {
  // Expire the cached stock everywhere: homepage tiles, unit pages, booking
  // pages. The next visitor gets the new status, not a 15-second-old copy.
  updateTag('units');
  revalidatePath('/admin');
  revalidatePath('/');
  if (slug) {
    revalidatePath(`/unit/${slug}`);
    revalidatePath(`/book/${slug}`);
  }
}

/** One tap status change from the unit list. Returns an error sentence, or null. */
export type Payment = { amount: number; mode: string };

export async function setStatus(
  id: string,
  status: UnitStatus,
  payment?: Payment
): Promise<string | null> {
  const session = await requireSession();
  if (!STATUSES.includes(status)) return 'Unknown status';
  if (status === 'reserved') {
    if (!payment || !Number.isFinite(payment.amount) || payment.amount <= 0)
      return 'Enter the amount received.';
    if (!(PAYMENT_MODES as readonly string[]).includes(payment.mode)) return 'Pick how it was paid.';
  }
  try {
    return await setStatusInner(id, status, session.name, payment);
  } catch (e) {
    return explainSanityError(e);
  }
}

async function setStatusInner(
  id: string,
  status: UnitStatus,
  who: string,
  payment?: Payment
): Promise<string | null> {
  const unit = await getAdminUnit(id);
  if (!unit) return 'This unit no longer exists.';

  if (status === 'available' && !publishable(unit)) {
    return 'Add at least 3 photos, a price and a condition note before listing.';
  }

  const set: Record<string, unknown> = { status, updatedBy: who };
  const unset: string[] = [];
  const now = new Date().toISOString();
  if (status === 'available' && !unit.listedAt) set.listedAt = now;
  if (status === 'sold') set.soldAt = now;
  if (status === 'available' || status === 'draft') unset.push('soldAt');
  if (status === 'reserved' && payment) {
    set.advancePaid = Math.round(payment.amount);
    set.advanceMode = payment.mode;
    set.advancePaidAt = now;
  }
  // A deal that fell through: the recorded advance no longer applies.
  if (status === 'available' || status === 'draft' || status === 'withdrawn') {
    unset.push('advancePaid', 'advanceMode', 'advancePaidAt');
  }

  await mutate([{ patch: { id, ifRevisionID: unit._rev, set, ...(unset.length ? { unset } : {}) } }]);
  refreshShop(unit.slug);
  return null;
}

export type UnitInput = {
  id?: string;
  productCode: string;
  title: string;
  category: string;
  brand: string;
  model: string;
  capacity: string;
  approxAgeYears: number | null;
  grade: 'A' | 'B';
  conditionNote: string;
  salePrice: number | null;
  strikePrice: number | null;
  advanceAmount: number;
  warrantyEligible: boolean;
  images: { key: string; ref: string }[];
  defectImage: string | null;
  video: string | null;
  /** 'draft' to save without listing, 'available' to put it on the site. */
  status: 'draft' | 'available';
};

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

function publishable(u: {
  images?: unknown[] | null;
  salePrice?: number | null;
  conditionNote?: string | null;
  grade?: string | null;
  defectImage?: string | null;
}): boolean {
  return Boolean(
    (u.images?.length ?? 0) >= 3 &&
      u.salePrice &&
      (u.conditionNote?.trim().length ?? 0) >= 20 &&
      (u.grade !== 'B' || u.defectImage)
  );
}

export async function saveUnit(input: UnitInput): Promise<SaveResult> {
  try {
    return await saveUnitInner(input);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e; // let redirects through
    return { ok: false, error: explainSanityError(e) };
  }
}

async function saveUnitInner(input: UnitInput): Promise<SaveResult> {
  const session = await requireSession();

  const code = input.productCode.trim().toUpperCase().replace(/\s+/g, '');
  if (!parseCode(code)) {
    return { ok: false, error: 'Product code must look like NLSLFD012: NLSL, two letters, then the number.' };
  }
  if (await codeTaken(code, input.id)) {
    return { ok: false, error: `${code} is already used by another unit.` };
  }
  if (input.title.trim().length < 5) return { ok: false, error: 'Add a display title.' };
  if (!input.brand.trim()) return { ok: false, error: 'Add the brand.' };

  const existing = input.id ? await getAdminUnit(input.id) : null;
  if (input.id && !existing) return { ok: false, error: 'This unit no longer exists.' };

  // Only admins change the price of a unit that is already on the site.
  const priceChanged =
    existing &&
    existing.status !== 'draft' &&
    (existing.salePrice !== input.salePrice || existing.strikePrice !== input.strikePrice);
  if (priceChanged && session.role !== 'admin') {
    return { ok: false, error: 'Only an admin can change the price of a listed unit.' };
  }

  if (input.strikePrice && input.salePrice && input.strikePrice <= input.salePrice) {
    return { ok: false, error: 'The "new price" must be higher than the sale price.' };
  }

  // Editing a reserved or sold unit keeps its status; the form only chooses
  // between draft and available for units that are not yet taken.
  const keepStatus = existing && ['reserved', 'sold', 'withdrawn'].includes(existing.status ?? '');
  const status = keepStatus ? existing!.status : input.status;

  if (status === 'available' && !publishable(input)) {
    return {
      ok: false,
      error:
        input.grade === 'B' && !input.defectImage
          ? 'A Grade B unit needs a close-up photo of the defect.'
          : 'To list it, add at least 3 photos, the sale price and a condition note of a sentence or two. Or save it as a draft.'
    };
  }

  const doc: Record<string, unknown> = {
    productCode: code,
    slug: { _type: 'slug', current: code.toLowerCase() },
    title: input.title.trim(),
    category: input.category,
    brand: input.brand.trim(),
    model: input.model.trim() || undefined,
    capacity: input.capacity.trim() || undefined,
    approxAgeYears: input.approxAgeYears ?? undefined,
    grade: input.grade,
    conditionNote: input.conditionNote.trim(),
    salePrice: input.salePrice ?? undefined,
    strikePrice: input.strikePrice ?? undefined,
    advanceAmount: input.advanceAmount || 1000,
    warrantyEligible: input.warrantyEligible,
    images: input.images.map((img) => ({
      _key: img.key,
      _type: 'image',
      asset: { _type: 'reference', _ref: img.ref }
    })),
    defectImage: input.defectImage
      ? { _type: 'image', asset: { _type: 'reference', _ref: input.defectImage } }
      : undefined,
    video: input.video
      ? { _type: 'file', asset: { _type: 'reference', _ref: input.video } }
      : undefined,
    status,
    updatedBy: session.name
  };
  if (status === 'available' && !existing?.listedAt) doc.listedAt = new Date().toISOString();

  // Drop empty fields so a cleared field is removed rather than stored blank.
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  for (const [k, v] of Object.entries(doc)) {
    if (v === undefined) unset.push(k);
    else set[k] = v;
  }

  if (existing) {
    await mutate([
      { patch: { id: existing._id, ifRevisionID: existing._rev, set, ...(unset.length ? { unset } : {}) } }
    ]);
    if (existing.slug && existing.slug !== code.toLowerCase()) refreshShop(existing.slug);
    refreshShop(code.toLowerCase());
    return { ok: true, id: existing._id };
  }

  const id = `unit-${code.toLowerCase()}`;
  await mutate([{ create: { _id: id, _type: 'resaleUnit', owner: 'company', ...set } }]);
  refreshShop(code.toLowerCase());
  return { ok: true, id };
}
