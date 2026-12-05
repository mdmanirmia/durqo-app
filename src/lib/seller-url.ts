// Dec 5, 2026: public seller profile URL. Uses the readable name slug
// (profiles.seller_slug, migration 070) and falls back to the account id,
// which /seller/[id] redirects to the slug anyway.
export function sellerProfilePath(seller: { id: string; slug?: string | null }): string {
  return `/seller/${seller.slug || seller.id}`;
}
