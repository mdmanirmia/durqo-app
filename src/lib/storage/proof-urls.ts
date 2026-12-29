import type { SupabaseClient } from "@supabase/supabase-js";

// Master Blueprint, Step 1 / Phase 0 item P0-1 (26 Dec 2026): income-proof,
// Google Analytics, Search Console, Semrush and Ahrefs screenshots live in
// the "listing-proofs" bucket. That bucket becomes private at release
// (migration 098), so a stored link no longer opens by itself: every page
// that shows a proof image asks for a short-lived signed link here, and only
// for a viewer who is allowed to see it (signed-in visitors on the listing
// page, the seller and admins on the edit pages).
//
// listing_images.url keeps its original "…/object/public/listing-proofs/<path>"
// form as the stored identifier, so existing rows need no data change.

export const PROOF_BUCKET = "listing-proofs";
export const PROOF_LINK_TTL_SECONDS = 60 * 60; // one hour

const MARKER = `/object/public/${PROOF_BUCKET}/`;

/** The object path inside the bucket, or null for a URL that is not one of ours. */
export function proofPathFromUrl(url: string): string | null {
  const i = url.indexOf(MARKER);
  if (i === -1) return null;
  const path = url.slice(i + MARKER.length).split("?")[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * Returns a map from each stored URL to a signed URL. URLs that are not in
 * the proof bucket (for example external cover images) map to themselves.
 * If signing fails, the URL is left out, so a private file is never shown
 * through a permanent link.
 */
export async function signProofUrls(admin: SupabaseClient, urls: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const paths: { url: string; path: string }[] = [];
  for (const url of new Set(urls)) {
    const path = proofPathFromUrl(url);
    if (path) paths.push({ url, path });
    else out.set(url, url);
  }
  if (!paths.length) return out;
  const { data, error } = await admin.storage
    .from(PROOF_BUCKET)
    .createSignedUrls(paths.map((p) => p.path), PROOF_LINK_TTL_SECONDS);
  if (error || !data) {
    console.error("[proof-urls] signing failed:", error?.message);
    return out;
  }
  data.forEach((row, i) => {
    if (row.signedUrl && !row.error) out.set(paths[i].url, row.signedUrl);
  });
  return out;
}

/** Same as signProofUrls, for rows that carry a `url` field. Unsigned private rows are dropped. */
export async function withSignedProofUrls<T extends { url: string }>(admin: SupabaseClient, rows: T[]): Promise<T[]> {
  const map = await signProofUrls(admin, rows.map((r) => r.url));
  return rows.filter((r) => map.has(r.url)).map((r) => ({ ...r, url: map.get(r.url)! }));
}
