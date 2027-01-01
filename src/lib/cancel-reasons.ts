// Why an order was cancelled or left unpaid (migration 099, Master Blueprint
// Step 1 / Phase 0 item P0-8). The database only accepts these values.
export type CancelReason =
  | "card_checkout_expired"
  | "bdt_payment_failed"
  | "bdt_payment_cancelled"
  | "buyer_cancelled"
  | "admin_cancelled"
  | "not_recorded"
  | "unpaid_expired";

export const CANCEL_REASON_LABEL: Record<CancelReason, string> = {
  card_checkout_expired: "Card checkout expired without payment",
  bdt_payment_failed: "BDT payment failed (SSLCommerz)",
  bdt_payment_cancelled: "Buyer cancelled on the BDT payment page",
  buyer_cancelled: "Buyer cancelled the order",
  admin_cancelled: "Cancelled by admin",
  not_recorded: "Reason not recorded (older order)",
  unpaid_expired: "Not paid within 3 days, closed automatically",
};

export const PAYMENT_ERROR_LABEL: Record<string, string> = {
  bdt_fail_page: "Buyer reached the BDT payment failed page",
  bdt_cancel_page: "Buyer left the BDT payment page",
  card_checkout_expired: "Card checkout expired",
};

export function cancelReasonLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return CANCEL_REASON_LABEL[reason as CancelReason] ?? reason;
}
