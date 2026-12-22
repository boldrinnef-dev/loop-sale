// Server-only Sanity access for the admin: reads every status (including
// drafts and withdrawn units, which the public site never shows), writes
// documents and uploads photos. Uses SANITY_API_WRITE_TOKEN, an Editor token
// from sanity.io/manage > API > Tokens. Never expose it to the browser.

import 'server-only';

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production';
const token = process.env.SANITY_API_WRITE_TOKEN;
const apiVersion = '2024-10-01';

export function writeConfigured(): boolean {
  return Boolean(projectId && token);
}

function base(): string {
  return `https://${projectId}.api.sanity.io/v${apiVersion}`;
}

function headers(extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${token}`, ...extra };
}

export async function adminQuery<T>(
  query: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const url = new URL(`${base()}/data/query/${dataset}`);
  url.searchParams.set('query', query);
  url.searchParams.set('perspective', 'published');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(`$${k}`, JSON.stringify(v));
  const res = await fetch(url, { headers: headers(), cache: 'no-store' });
  if (!res.ok) throw new Error(`Sanity query failed (${res.status}): ${await res.text()}`);
  return ((await res.json()) as { result: T }).result;
}

export async function mutate(mutations: unknown[]): Promise<void> {
  const res = await fetch(`${base()}/data/mutate/${dataset}?returnIds=true`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ mutations }),
    cache: 'no-store'
  });
  if (!res.ok) throw new Error(`Sanity save failed (${res.status}): ${await res.text()}`);
}

/** Upload one image. Returns the asset document id, e.g. image-abc-1600x1200-jpg. */
export async function uploadImage(body: ArrayBuffer, contentType: string, filename: string) {
  const url = `${base()}/assets/images/${dataset}?filename=${encodeURIComponent(filename)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: headers({ 'Content-Type': contentType }),
    body,
    cache: 'no-store'
  });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status}): ${await res.text()}`);
  const json = (await res.json()) as { document: { _id: string } };
  return json.document._id;
}

export function adminImageUrl(ref: string | null | undefined, width: number): string | null {
  if (!ref || !projectId) return null;
  const [, id, dims, ext] = ref.split('-');
  if (!id || !dims || !ext) return null;
  return `https://cdn.sanity.io/images/${projectId}/${dataset}/${id}-${dims}.${ext}?w=${width}&h=${width}&fit=crop&auto=format`;
}
