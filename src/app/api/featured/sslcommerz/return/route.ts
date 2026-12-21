import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSslcommerzConfig } from "@/lib/sslcommerz";
import { handleFeatureValidation } from "@/lib/featured-sslcommerz";

// Dec 21, 2026: where SSLCommerz sends the seller's browser back (POST)
// after a Featured payment, for success, failure and cancel alike (?r=).
// On success it validates right away, so the listing is featured without
// waiting for the IPN; both are idempotent. Then it redirects to the
// listing's Feature page with the outcome.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const outcome = url.searchParams.get("r") ?? "failed";
  const admin = createAdminClient();
  const config = getSslcommerzConfig();

  let tranId: string | undefined;
  let valId: string | undefined;
  try {
    const form = await request.formData();
    tranId = form.get("tran_id")?.toString();
    valId = form.get("val_id")?.toString();
  } catch {
    // no form body
  }

  let featureId: string | undefined;
  let result = outcome === "success" ? "pending" : outcome;
  if (admin && config) {
    if (outcome === "success" && valId) {
      try {
        const r = await handleFeatureValidation(admin, config, valId, tranId);
        featureId = r.featureId;
        result = r.status === "paid" ? "paid" : "pending";
      } catch (err) {
        console.error("[featured-return] validation failed:", err);
      }
    } else if (tranId) {
      await admin.from("listing_features").update({ status: "cancelled" }).eq("sslcommerz_tran_id", tranId).eq("status", "pending");
    }
    if (!featureId && tranId) {
      const { data } = await admin.from("listing_features").select("id").eq("sslcommerz_tran_id", tranId).maybeSingle();
      featureId = (data?.id as string | undefined) ?? undefined;
    }
  }

  let listingId: string | undefined;
  if (admin && featureId) {
    const { data } = await admin.from("listing_features").select("listing_id").eq("id", featureId).maybeSingle();
    listingId = (data?.listing_id as string | undefined) ?? undefined;
  }
  const dest = new URL(listingId ? `/dashboard/seller/listings/${listingId}/feature` : "/dashboard/seller", url.origin);
  dest.searchParams.set("payment", result);
  return NextResponse.redirect(dest, 303);
}
