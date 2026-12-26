// Step 5 (26 Dec 2026): every business event lands in public.durqo_events,
// written by database triggers (migration 104), so every path is covered:
// website, admin tools, payment webhooks and scheduled jobs. Page views,
// listing views and searches keep their own tables (user_page_views,
// listing_views). The admin dashboard (Step 11) reads these.

export const EVENT_LABELS: Record<string, string> = {
  account_created: "Account created",
  listing_submitted: "Listing submitted",
  listing_published: "Listing went live",
  listing_sold: "Listing marked sold",
  listing_status_changed: "Listing status changed",
  valuation_requested: "Free valuation requested",
  buyer_contacted_seller: "Buyer contacted a seller",
  wishlist_added: "Added to wishlist",
  order_created: "Order started",
  order_paid: "Order paid",
  order_cancelled: "Order cancelled",
  order_completed: "Order completed",
  check_verified: "Verification check passed",
  check_ended: "Verification check ended",
  verification_video_sent: "Seller sent a verification video",
  proof_requested: "Durqo asked for stronger proof",
  seller_reminder_sent: "Reminder sent to a seller",
};

export type DurqoEvent = keyof typeof EVENT_LABELS;
