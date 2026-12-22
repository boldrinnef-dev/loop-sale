import { getSession } from '@/lib/admin/session';
import { uploadImage, writeConfigured } from '@/lib/admin/sanity-write';

// One photo per request. The phone shrinks each photo to about 1600 px before
// sending, so a request stays well under Vercel's 4.5 MB body limit.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  if (!(await getSession())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  if (!writeConfigured()) {
    return Response.json({ error: 'Uploads are not set up yet (no Sanity token).' }, { status: 503 });
  }

  const type = req.headers.get('content-type') || '';
  if (!/^image\/(jpeg|png|webp)$/.test(type)) {
    return Response.json({ error: 'Only JPEG, PNG or WebP photos.' }, { status: 415 });
  }
  const body = await req.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
    return Response.json({ error: 'Photo is empty or too large.' }, { status: 413 });
  }

  const name = req.headers.get('x-filename') || 'unit-photo.jpg';
  try {
    const ref = await uploadImage(body, type, name);
    return Response.json({ ref });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
