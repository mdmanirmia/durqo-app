// Dec 21, 2026: Refer & Earn settings (migration 087, src/lib/referrals.ts).
// Shared by client and server code.
export const REFERRAL_RATE = 0.25; // 25% of Durqo's success fee
export const REFERRAL_WINDOW_DAYS = 730; // sales within 2 years of joining
export const REF_COOKIE = "durqo_ref";
export const REF_COOKIE_DAYS = 90; // a click is remembered for 90 days
export const REFERRAL_MIN_WITHDRAWAL_USD = 10;
// An account counts as new if it was created after the click (with a small
// allowance for clock differences).
export const REF_CLICK_GRACE_MS = 10 * 60 * 1000;

export function referralLink(code: string) {
  return `https://www.durqo.com/?ref=${code}`;
}
