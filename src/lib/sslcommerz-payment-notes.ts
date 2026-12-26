import { createAdminClient } from "@/lib/supabase/admin";

// Records that a buyer landed on SSLCommerz's fail or cancel page (P0-8,
// migration 099). Writes one fixed value to the unpaid order(s) carrying the
// posted tran_id; never changes order status and never stores posted text.
export async function notePaymentPage(request: Request, value: "bdt_fail_page" | "bdt_cancel_page"): Promise<void> {
  try {
    const form = await request.clone().formData();
    const tranId = String(form.get("tran_id") ?? "").trim();
    if (!tranId || tranId.length > 100) return;
    const admin = createAdminClient();
    if (!admin) return;
    await admin
      .from("orders")
      .update({ last_payment_error: value })
      .eq("sslcommerz_tran_id", tranId)
      .eq("status", "awaiting_payment");
  } catch (err) {
    console.error("[sslcommerz] could not record payment page note:", err);
  }
}
