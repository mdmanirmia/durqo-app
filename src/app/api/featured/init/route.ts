import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSslcommerzConfig, createSslcommerzSession } from "@/lib/sslcommerz";
import { convertUsdToBdt } from "@/lib/currency";
import { createStripeClient } from "@/lib/stripe";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";

// Dec 21, 2026: starts a Featured purchase ($5 for 7 days, migration 086)
// for one of the signed-in seller's own published listings. Body:
// { listingId, method: "bdt" | "card" }. Creates a pending listing_features
// row, then returns the SSLCommerz or Stripe checkout URL. The purchase is
// only marked paid by the gateway's own confirmation:
//   - SSLCommerz: /api/featured/sslcommerz/ipn and /return (both validate
//     the val_id server to server)
//   - Stripe: the checkout.session.completed webhook (metadata.kind
//     "featured"), plus the feature page re-checking the session on return.
export async function POST(request: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Backend isn't connected yet." }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return NextResponse.json({ error: "Please log in first." }, { status: 401 });

  let listingId = "";
  let method = "";
  try {
    const body = await request.json();
    listingId = typeof body?.listingId === "string" ? body.listingId : "";
    method = body?.method === "card" ? "card" : body?.method === "bdt" ? "bdt" : "";
  } catch {
    // fall through
  }
  if (!listingId || !method) return NextResponse.json({ error: "Missing listing or payment method." }, { status: 400 });

  const { data: listing } = await admin
    .from("listings")
    .select("id, title, slug, seller_id, status")
    .eq("id", listingId)
    .maybeSingle();
  if (!listing || listing.seller_id !== user.id) return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  if (listing.status !== "published") {
    return NextResponse.json({ error: "Only a live listing can be featured. You can feature it once it's approved." }, { status: 400 });
  }

  const channel = method === "bdt" ? "bangladesh_gateway" : "stripe";
  const { data: feature, error: insertError } = await admin
    .from("listing_features")
    .insert({ listing_id: listing.id, seller_id: user.id, amount_usd: FEATURED_PRICE_USD, days: FEATURED_DAYS, channel })
    .select("id")
    .single();
  if (insertError || !feature) return NextResponse.json({ error: "Couldn't start the payment. Please try again." }, { status: 500 });

  const origin = new URL(request.url).origin;
  const pageUrl = `${origin}/dashboard/seller/listings/${listing.id}/feature`;
  const productName = `Featured listing (${FEATURED_DAYS} days): ${listing.title}`.slice(0, 255);

  try {
    if (method === "bdt") {
      const config = getSslcommerzConfig();
      if (!config) throw new Error("Bangladesh payment gateway isn't set up yet.");
      const tranId = `DURQO-FEAT-${feature.id}-${Date.now()}`;
      const { bdtAmount } = await convertUsdToBdt(FEATURED_PRICE_USD);
      const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      const session = await createSslcommerzSession(config, {
        tranId,
        totalAmount: bdtAmount,
        currency: "BDT",
        productName,
        productCategory: "Listing promotion",
        custName: (profile?.full_name as string | null) || user.email || "Durqo Seller",
        custEmail: user.email ?? "seller@durqo.com",
        custPhone: "01700000000",
        custAdd1: "N/A",
        custCity: "Dhaka",
        custPostcode: "1200",
        custCountry: "Bangladesh",
        successUrl: `${origin}/api/featured/sslcommerz/return?r=success`,
        failUrl: `${origin}/api/featured/sslcommerz/return?r=failed`,
        cancelUrl: `${origin}/api/featured/sslcommerz/return?r=cancelled`,
        ipnUrl: `${origin}/api/featured/sslcommerz/ipn`,
      });
      if (session.status !== "SUCCESS" || !session.gatewayPageUrl) {
        throw new Error(session.failedreason || "The payment page couldn't be opened.");
      }
      await admin.from("listing_features").update({ sslcommerz_tran_id: tranId, bdt_amount: bdtAmount }).eq("id", feature.id);
      return NextResponse.json({ url: session.gatewayPageUrl });
    }

    const stripe = createStripeClient();
    if (!stripe) throw new Error("Card payments aren't set up yet.");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      adaptive_pricing: { enabled: false },
      line_items: [
        {
          quantity: 1,
          price_data: { currency: "usd", unit_amount: Math.round(FEATURED_PRICE_USD * 100), product_data: { name: productName } },
        },
      ],
      success_url: `${pageUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${pageUrl}?payment=cancelled`,
      customer_email: user.email ?? undefined,
      metadata: { kind: "featured", feature_id: feature.id, listing_id: listing.id },
    });
    if (!session.url) throw new Error("Stripe didn't return a checkout URL.");
    await admin.from("listing_features").update({ stripe_checkout_session_id: session.id }).eq("id", feature.id);
    return NextResponse.json({ url: session.url });
  } catch (err) {
    await admin.from("listing_features").delete().eq("id", feature.id);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't start the payment." }, { status: 500 });
  }
}
