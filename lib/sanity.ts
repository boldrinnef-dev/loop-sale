// Minimal Sanity client. No SDK on purpose: the query API is a GET request and
// the image CDN is a URL pattern, so this keeps the dependency list at Next and
// React only. Swap in next-sanity later if live preview is wanted.

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production';
const apiVersion = '2024-10-01';

/** False until NEXT_PUBLIC_SANITY_PROJECT_ID is set. Pages show a setup card instead of crashing. */
export const sanityConfigured = Boolean(projectId);

export async function sanityFetch<T>(
  query: string,
  params: Record<string, unknown> = {}
): Promise<T | null> {
  if (!projectId) return null;

  const url = new URL(
    `https://${projectId}.api.sanity.io/v${apiVersion}/data/query/${dataset}`
  );
  url.searchParams.set('query', query);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(`$${key}`, JSON.stringify(value));
  }

  const res = await fetch(url.toString(), {
    // Tagged so the admin can refresh every page that lists stock the moment
    // a unit changes (updateTag('units')). The 15 s window is only a backstop
    // for edits made in the Studio, which does not trigger the tag.
    next: { revalidate: 15, tags: ['units'] }
  });

  if (!res.ok) {
    throw new Error(`Sanity query failed with ${res.status}: ${await res.text()}`);
  }

  const json = (await res.json()) as { result: T };
  return json.result;
}

/** CDN URL for a file asset _ref such as file-abc123-mp4 (used for unit videos). */
export function fileUrl(ref: string | null | undefined): string | null {
  if (!ref || !projectId) return null;
  const m = ref.match(/^file-([a-zA-Z0-9]+)-([a-z0-9]+)$/);
  if (!m) return null;
  return `https://cdn.sanity.io/files/${projectId}/${dataset}/${m[1]}.${m[2]}`;
}

/**
 * Build a CDN URL from an asset _ref such as
 * image-abc123...-1600x1200-jpg
 */
export function imageUrl(
  ref: string | null | undefined,
  width: number,
  height?: number,
  /** 'max' keeps the whole photo (no cropping) and fits it inside width x height. */
  fit: 'crop' | 'max' = 'crop'
): string | null {
  if (!ref || !projectId) return null;

  const parts = ref.split('-');
  if (parts.length < 4 || parts[0] !== 'image') return null;

  const [, assetId, dimensions, ext] = parts;
  const query = new URLSearchParams({
    w: String(width),
    auto: 'format',
    fit
  });
  if (height) query.set('h', String(height));

  return `https://cdn.sanity.io/images/${projectId}/${dataset}/${assetId}-${dimensions}.${ext}?${query.toString()}`;
}
