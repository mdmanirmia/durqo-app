// Dec 21, 2026: paid Featured placement (see migration 086 and
// src/lib/featured.ts). Shared by client and server code.
export const FEATURED_PRICE_USD = 5;
export const FEATURED_DAYS = 7;
// The homepage's Featured listings section shows 6 cards per page (owner:
// "6 ta o rakha jabe"). There's no cap on paid listings: when more than 6
// are featured, the section gets Next/Previous pages of 6 (owner: "vore
// gele pagination er madhobe ... porer 6 ta").
export const FEATURED_PAGE_SIZE = 6;

// The Featured offer at the end of the "your listing is now live" email.
// Sellers who ticked "Feature this listing" on the new-listing form get it
// as a direct next step; everyone else gets a lighter mention.
export function featuredOfferHtml(origin: string, listingId: string, requested: boolean) {
  const href = `${origin}/dashboard/seller/listings/${listingId}/feature`;
  return requested
    ? `<p><strong>You asked to feature this listing.</strong> Pay $${FEATURED_PRICE_USD} for ${FEATURED_DAYS} days, in BDT or by card, and it goes straight into Featured listings on the homepage and to the top of the marketplace.</p>
       <p><a href="${href}" style="display:inline-block;background:#10B981;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">Feature my listing for $${FEATURED_PRICE_USD}</a></p>`
    : `<p>Want more buyers to see it? <a href="${href}">Feature it on the homepage for $${FEATURED_PRICE_USD} (${FEATURED_DAYS} days)</a>.</p>`;
}
