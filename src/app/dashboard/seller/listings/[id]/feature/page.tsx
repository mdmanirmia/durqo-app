import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarClock, CheckCircle2, Clock, Home, LayoutGrid, Sparkles, XCircle } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeClient } from "@/lib/stripe";
import { convertUsdToBdt } from "@/lib/currency";
import { activateFeature, nextFeaturedStart } from "@/lib/featured";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";
import FeaturePayButtons from "@/components/dashboard/FeaturePayButtons";

export const dynamic = "force-dynamic";

// Dec 21, 2026: where a seller buys (or checks) the paid Featured
// placement for one of their listings ($5 for 7 days, migration 086). The
// approval email and the seller dashboard's "Feature" link lead here.
const fmt = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Dhaka" });

export default async function FeatureListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string; session_id?: string }>;
}) {
  const { id } = await params;
  const { payment, session_id: sessionId } = await searchParams;
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/dashboard/seller/listings/${id}/feature`);

  const { data: listing } = await supabase.from("listings").select("id, title, slug, price, discounted_price, status, seller_id").eq("id", id).maybeSingle();
  if (!listing || listing.seller_id !== user.id) notFound();

  // Back from Stripe: confirm the session ourselves so the seller sees the
  // result right away, even if the webhook is a few seconds behind.
  let stripeResult: "paid" | null = null;
  if (sessionId) {
    try {
      const stripe = createStripeClient();
      const s = stripe ? await stripe.checkout.sessions.retrieve(sessionId) : null;
      if (s && s.payment_status === "paid" && s.metadata?.kind === "featured" && s.metadata.listing_id === listing.id && s.metadata.feature_id) {
        await activateFeature(admin, s.metadata.feature_id, { stripe_checkout_session_id: s.id });
        stripeResult = "paid";
      }
    } catch (err) {
      console.error("[feature-page] stripe session check failed:", err);
    }
  }

  const nowIso = new Date().toISOString();
  const [{ data: runs }, start, { bdtAmount }, { data: profile }] = await Promise.all([
    admin
      .from("listing_features")
      .select("starts_at, ends_at")
      .eq("listing_id", listing.id)
      .eq("status", "paid")
      .gt("ends_at", nowIso)
      .order("starts_at", { ascending: true }),
    nextFeaturedStart(admin, listing.id),
    convertUsdToBdt(FEATURED_PRICE_USD),
    supabase.from("profiles").select("country").eq("id", user.id).maybeSingle(),
  ]);
  const current = (runs ?? []).find((r) => (r.starts_at as string) <= nowIso);
  const queued = (runs ?? []).filter((r) => (r.starts_at as string) > nowIso);
  const lastEnd = runs?.length ? (runs[runs.length - 1].ends_at as string) : null;
  const startsLater = start.getTime() > Date.parse(nowIso) + 60_000;
  const isLive = listing.status === "published";
  const result = stripeResult ?? payment;

  return (
    <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <Link href="/dashboard/seller" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-brand-strong">
          <ArrowLeft size={15} /> Back to my listings
        </Link>

        {result === "paid" && (
          <Banner tone="success" icon={<CheckCircle2 size={18} />} title="Payment received">
            {current || !startsLater ? "Your listing is now Featured." : "Your extra days are added."} We&rsquo;ve emailed you the details.
          </Banner>
        )}
        {result === "pending" && (
          <Banner tone="info" icon={<Clock size={18} />} title="Confirming your payment">
            This usually takes under a minute. Refresh this page shortly.
          </Banner>
        )}
        {(result === "failed" || result === "cancelled") && (
          <Banner tone="danger" icon={<XCircle size={18} />} title={result === "failed" ? "The payment didn't go through" : "Payment cancelled"}>
            Nothing was charged. You can try again below.
          </Banner>
        )}

        <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="relative bg-brand-strong px-6 py-7 sm:px-8">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/20 blur-3xl" aria-hidden />
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-amber-950">
                <Sparkles size={13} /> Featured listing
              </span>
              <h1 className="mt-4 text-2xl font-extrabold text-white sm:text-3xl">Put {listing.title} in front of more buyers</h1>
              <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-white/70">
                Featured listings appear on the Durqo homepage and at the top of the marketplace, where every buyer starts.
              </p>
            </div>
          </div>

          <div className="grid gap-8 px-6 py-7 sm:px-8 md:grid-cols-[1.1fr_1fr]">
            <div className="flex flex-col gap-5">
              <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">What you get</div>
              <Perk icon={<Home size={18} />} title="Homepage Featured listings" text="Shown in Featured listings on the Durqo homepage." />
              <Perk icon={<LayoutGrid size={18} />} title="Top of the marketplace" text="Shown first on the marketplace, above every other listing." />
              <Perk icon={<Sparkles size={18} />} title="Featured badge" text="A gold Featured badge on your listing card so it stands out." />
              <Perk icon={<CalendarClock size={18} />} title={`${FEATURED_DAYS} full days`} text="It switches off by itself after 7 days. Buy again any time to extend." />
            </div>

            <div className="flex flex-col gap-4 rounded-2xl border border-rule bg-paper p-5">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="mono text-3xl font-extrabold text-ink">${FEATURED_PRICE_USD}</div>
                  <div className="text-xs text-ink-faint">for {FEATURED_DAYS} days &middot; or ৳{bdtAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })} in BDT</div>
                </div>
                {current && (
                  <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-strong">Featured now</span>
                )}
              </div>

              {current && (
                <p className="rounded-xl bg-brand-soft/60 px-4 py-3 text-sm text-ink">
                  Featured until <strong>{fmt(current.ends_at as string)}</strong>.
                  {queued.length > 0 && <> Extra days are added, so it stays Featured until <strong>{fmt(lastEnd!)}</strong>.</>}
                </p>
              )}

              {isLive ? (
                <>
                  <p className="text-sm leading-relaxed text-ink-soft">
                    {current || queued.length
                      ? `Buying again adds ${FEATURED_DAYS} more days, until ${fmt(new Date(start.getTime() + FEATURED_DAYS * 86_400_000))}.`
                      : "Your listing is featured as soon as the payment goes through."}
                  </p>
                  <FeaturePayButtons
                    listingId={listing.id}
                    bdtAmount={bdtAmount}
                    defaultCurrency={profile?.country === "BD" ? "BDT" : "USD"}
                  />
                </>
              ) : (
                <p className="rounded-xl border border-dashed border-rule-strong px-4 py-3 text-sm text-ink-soft">
                  You can feature this listing once it&rsquo;s approved and live. We&rsquo;ll email you a link as soon as it is.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

function Perk({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand/20 bg-brand-soft text-brand-strong">{icon}</span>
      <div>
        <div className="text-sm font-bold text-ink">{title}</div>
        <div className="mt-0.5 text-sm leading-relaxed text-ink-soft">{text}</div>
      </div>
    </div>
  );
}

function Banner({ tone, icon, title, children }: { tone: "success" | "info" | "danger"; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  const cls =
    tone === "success"
      ? "border-brand/30 bg-brand-soft text-brand-strong"
      : tone === "danger"
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-sky-200 bg-sky-50 text-sky-800";
  return (
    <div className={`flex gap-3 rounded-xl border px-4 py-3 ${cls}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div>
        <div className="text-sm font-bold">{title}</div>
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  );
}
