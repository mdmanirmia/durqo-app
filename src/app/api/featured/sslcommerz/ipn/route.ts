import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSslcommerzConfig } from "@/lib/sslcommerz";
import { handleFeatureValidation } from "@/lib/featured-sslcommerz";

// Dec 21, 2026: SSLCommerz IPN for Featured purchases (tran_id
// "DURQO-FEAT-..."). Same rule as /api/sslcommerz/ipn: never trust the
// posted fields, always re-validate the val_id with SSLCommerz.
export async function POST(request: Request) {
  const config = getSslcommerzConfig();
  const admin = createAdminClient();
  if (!config || !admin) return NextResponse.json({ error: "Not configured." }, { status: 500 });

  const form = await request.formData();
  const valId = form.get("val_id")?.toString();
  const postedTranId = form.get("tran_id")?.toString();
  const status = form.get("status")?.toString();

  if (!valId) {
    if (postedTranId && (status === "FAILED" || status === "CANCELLED")) {
      await admin.from("listing_features").update({ status: "cancelled" }).eq("sslcommerz_tran_id", postedTranId).eq("status", "pending");
    }
    return NextResponse.json({ received: true });
  }

  const result = await handleFeatureValidation(admin, config, valId, postedTranId);
  return NextResponse.json({ received: true, ...result });
}
