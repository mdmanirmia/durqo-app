import { NextResponse } from "next/server";
import { notePaymentPage } from "@/lib/sslcommerz-payment-notes";

// SSLCommerz's cancel_url — the buyer backed out of their hosted checkout
// page voluntarily, rather than a failed payment attempt. Same forwarding
// pattern as fail/route.ts, distinguished only by the error flag so
// CartView can show a slightly different message ("cancelled" vs
// "failed") if it wants to.
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  // 26 Dec 2026 (P0-8): note that the buyer reached this page, on the still-
  // unpaid order with this transaction id. Only a fixed value is written, and
  // the order's status is never changed here (the IPN decides that).
  await notePaymentPage(request, "bdt_cancel_page");
  const url = new URL("/cart", origin);
  url.searchParams.set("sslcommerz_error", "cancelled");
  return NextResponse.redirect(url, 303);
}
