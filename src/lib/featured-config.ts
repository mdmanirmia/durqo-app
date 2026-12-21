// Dec 21, 2026: paid Featured placement (see migration 086 and
// src/lib/featured.ts). Shared by client and server code.
export const FEATURED_PRICE_USD = 5;
export const FEATURED_DAYS = 7;
// The homepage's Featured listings section shows 6 cards per page (owner:
// "6 ta o rakha jabe"). There's no cap on paid listings: when more than 6
// are featured, the section gets Next/Previous pages of 6 (owner: "vore
// gele pagination er madhobe ... porer 6 ta").
export const FEATURED_PAGE_SIZE = 6;

