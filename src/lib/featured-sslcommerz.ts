import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSslcommerzConfig, validateSslcommerzPayment } from "@/lib/sslcommerz";
import { activateFeature } from "@/lib/featured";

// Dec 21, 2026: shared by the Featured IPN and browser-return routes.
// Validates a val_id with SSLCommerz and marks the matching Featured
// purchase paid (or cancelled).
export async function handleFeatureValidation(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  config: NonNullable<ReturnType<typeof getSslcommerzConfig>>,
  valId: string,
  postedTranId?: string
): Promise<{ status: string; featureId?: string }> {
  const v = await validateSslcommerzPayment(config, valId);
  const tranId = v.tranId || postedTranId;
  if (!tranId) return { status: "no_tran_id" };
  const { data: f } = await admin
    .from("listing_features")
    .select("id, bdt_amount")
    .eq("sslcommerz_tran_id", tranId)
    .maybeSingle();
  if (!f) return { status: "unknown_tran" };

  if (v.status === "VALID" || v.status === "VALIDATED") {
    // Don't accept a payment smaller than what this purchase asked for.
    const paid = Number(v.amount ?? 0);
    if (f.bdt_amount != null && paid + 0.01 < Number(f.bdt_amount)) {
      console.error(`[featured-ipn] tran ${tranId}: paid ${paid} BDT, expected ${f.bdt_amount}`);
      return { status: "amount_mismatch", featureId: f.id as string };
    }
    await activateFeature(admin, f.id as string, { sslcommerz_val_id: v.valId ?? valId });
    return { status: "paid", featureId: f.id as string };
  }
  if (v.status === "FAILED" || v.status === "CANCELLED") {
    await admin.from("listing_features").update({ status: "cancelled" }).eq("id", f.id).eq("status", "pending");
  }
  return { status: v.status, featureId: f.id as string };
}
