import { postToSheet } from '@/lib/sheet';

/**
 * Saves a godown visit request to the shop's orders sheet, before WhatsApp
 * opens, so people who never press send in WhatsApp are still a row someone
 * can call back.
 *
 * Uses the same Apps Script as bookings (BOOKING_SHEET_URL), without changing
 * it: the visit goes into the existing columns, with Source "visit" and the
 * visit day and time in the "Delivery date" column.
 *
 * Never fails the customer: if the sheet is down or not set up, this still
 * answers ok and the WhatsApp handoff carries on. Never logs names or numbers.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FIELD = 300;

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD) : '';
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, stored: false }, { status: 400 });
  }

  const name = clean(body.name);
  const phone = clean(body.phone);
  if (!name || phone.replace(/\D/g, '').length < 10) {
    return Response.json({ ok: false, stored: false }, { status: 400 });
  }

  const endpoint = process.env.BOOKING_SHEET_URL?.trim();
  if (!endpoint) return Response.json({ ok: true, stored: false });

  const now = new Date();
  const stamp = new Date(now.getTime() + 5.5 * 3600 * 1000)
    .toISOString()
    .slice(2, 16)
    .replace(/[-T:]/g, '');
  const lookingFor = clean(body.lookingFor);
  const details = clean(body.details);

  try {
    const answer = await postToSheet(endpoint, {
      secret: (process.env.BOOKING_SHEET_SECRET ?? '').trim(),
      receivedAt: now.toISOString(),
      source: 'visit',
      orderId: `VISIT-${stamp}`,
      unitCode: clean(body.unitCode),
      title: ['Godown visit', lookingFor && `for ${lookingFor}`, details].filter(Boolean).join(': '),
      name,
      phone,
      address: '',
      pincode: '',
      deliveryDate: `Visit ${clean(body.day)}, ${clean(body.time)}`,
      deliveryFee: '',
      warranty: '',
      payChoice: '',
      dueNow: 0,
      total: 0
    });
    console.log('[visit] sheet said:', answer.detail);
    return Response.json({ ok: true, stored: answer.stored });
  } catch (err) {
    console.error('[visit] could not reach the sheet:', (err as Error).name);
    return Response.json({ ok: true, stored: false });
  }
}
