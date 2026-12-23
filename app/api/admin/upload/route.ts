import { getSession } from '@/lib/admin/session';
import { uploadFile, uploadImage, writeConfigured } from '@/lib/admin/sanity-write';

// One photo per request. The phone shrinks each photo to about 1600 px before
// sending, so a request stays well under Vercel's 4.5 MB body limit.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  // Read the whole upload before answering anything. Answering early (say,
  // "sign in again") while the phone is still sending makes the browser drop
  // the connection and show "Failed to fetch" instead of the real reason.
  let body: ArrayBuffer;
  try {
    body = await req.arrayBuffer();
  } catch {
    return Response.json({ error: 'The upload was cut off. Try again on a steadier connection.' }, { status: 400 });
  }

  if (!(await getSession())) {
    return Response.json({ error: 'Your sign-in has expired. Reload the page and sign in again.' }, { status: 401 });
  }
  if (!writeConfigured()) {
    return Response.json({ error: 'Uploads are not set up yet (no Sanity token).' }, { status: 503 });
  }

  const type = (req.headers.get('content-type') || '').split(';')[0].trim();
  const isImage = /^image\/(jpeg|png|webp)$/.test(type);
  const isVideo = /^video\/(mp4|webm|quicktime)$/.test(type);
  if (!isImage && !isVideo) {
    return Response.json({ error: 'Only photos (JPEG, PNG, WebP) or videos (MP4, WebM, MOV).' }, { status: 415 });
  }
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
    return Response.json({ error: 'File is empty or over 4 MB.' }, { status: 413 });
  }

  const name = req.headers.get('x-filename') || 'unit-photo.jpg';
  try {
    const ref = isVideo ? await uploadFile(body, type, name) : await uploadImage(body, type, name);
    return Response.json({ ref });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
