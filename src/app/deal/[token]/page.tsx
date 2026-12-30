import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Lock, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEAL_STEPS, INVITE_PAY_DAYS, inviteStatus } from "@/lib/deal-invite";
import { CATEGORY_MAP } from "@/lib/categories";
import InviteAccept from "@/components/deals/InviteAccept";

// Step 16 (Dec 26, 2026): the private invite a seller sends to a buyer they met
// elsewhere. Not indexed; only people with the link can open it.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private deal invite | Durqo", robots: { index: false, follow: false } };

function requestNow() {
  return Date.now();
}
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = createAdminClient();
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const { data: inv } = admin && token.length >= 24 ? await admin.from("deal_invites").select("*").eq("token", token).maybeSingle() : { data: null };
  const [{ data: l }, { data: seller }, { data: cover }] = inv && admin
    ? await Promise.all([
        admin.from("listings").select("title, slug, category_id, status, business_url").eq("id", inv.listing_id).maybeSingle(),
        admin.from("profiles").select("full_name, is_verified").eq("id", inv.seller_id).maybeSingle(),
        admin.from("listing_images").select("url").eq("listing_id", inv.listing_id).eq("kind", "cover").limit(1).maybeSingle(),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const st = inv ? inviteStatus(inv, requestNow()) : null;

  if (!inv || !l) {
    return (
      <main className="dash-bg min-h-screen">
        <div className="mx-auto max-w-lg px-4 py-24 text-center">
          <Lock className="mx-auto text-ink-faint" size={28} />
          <h1 className="mt-3 text-xl font-semibold text-ink">This invite link doesn&rsquo;t work</h1>
          <p className="mt-2 text-sm text-ink-soft">Check the link, or ask the seller to send a new one.</p>
        </div>
      </main>
    );
  }

  const category = CATEGORY_MAP[l.category_id as string]?.name ?? (l.category_id as string);
  const amount = Number(inv.amount);
  const usable = st === "open" && l.status === "published";

  return (
    <main className="dash-bg min-h-screen">
      <section className="relative overflow-hidden bg-[radial-gradient(60%_90%_at_15%_0%,rgba(16,185,129,0.25),transparent_60%),linear-gradient(170deg,#0B1324,#0E1A30)] pb-28 pt-12 text-white">
        <div className="mx-auto max-w-4xl px-4">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200 ring-1 ring-white/15">
            <Lock size={13} /> Private invite
          </p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">You&rsquo;re invited to buy {l.title}</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-white/75">
            {seller?.full_name ?? "The seller"} wants to complete your sale safely through Durqo. Durqo checks both IDs, prepares a signed
            agreement and holds your payment until you&rsquo;ve received everything.
          </p>
        </div>
      </section>

      <div className="mx-auto -mt-20 max-w-4xl px-4 pb-16">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="overflow-hidden rounded-3xl border border-rule bg-paper-raised shadow-[var(--shadow-lift)]">
            {cover?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover.url as string} alt="" className="h-48 w-full object-cover" />
            ) : (
              <div className="h-24 bg-[linear-gradient(120deg,#E3F7EF,#F1F5F9)]" />
            )}
            <div className="p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{category}</p>
              <h2 className="mt-1 text-xl font-semibold text-ink">{l.title}</h2>
              {l.slug && l.status === "published" && (
                <Link href={`/listing/${l.slug}`} className="mt-1 inline-block text-sm font-semibold text-brand hover:underline">
                  See the full listing
                </Link>
              )}
              {inv.note && <p className="mt-4 rounded-2xl bg-paper px-4 py-3 text-sm italic text-ink-soft">&ldquo;{inv.note as string}&rdquo; — the seller</p>}

              <h3 className="mt-6 text-sm font-semibold text-ink">How it works</h3>
              <ol className="mt-3 space-y-3">
                {DEAL_STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-[#047857]">{i + 1}</span>
                    <span className="text-sm">
                      <b className="text-ink">{s.title}.</b> <span className="text-ink-soft">{s.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <aside className="h-fit space-y-4 md:sticky md:top-24">
            <div className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-lift)]">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Agreed price</p>
              <p className="mt-1 text-4xl font-semibold tabular-nums text-ink">{usd(amount)}</p>
              <p className="mt-1 text-xs text-ink-soft">No Durqo fee for the buyer. Pay with Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD).</p>
              <ul className="mt-4 space-y-2 text-sm text-ink">
                <li className="flex items-center gap-2">
                  {seller?.is_verified ? <BadgeCheck size={16} className="text-[#047857]" /> : <ShieldCheck size={16} className="text-ink-faint" />}
                  Seller ID {seller?.is_verified ? "verified" : "not verified yet"}
                </li>
                <li className="flex items-center gap-2"><Lock size={16} className="text-[#047857]" /> Payment held by Durqo</li>
              </ul>
              <div className="mt-5">
                {usable ? (
                  <InviteAccept token={token} signedIn={!!user} />
                ) : (
                  <p className="rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft">
                    {st === "accepted" ? "This invite has already been accepted." : st === "cancelled" ? "The seller cancelled this invite." : st === "expired" ? "This invite has expired. Ask the seller for a new link." : "This business is no longer available."}
                  </p>
                )}
              </div>
              {usable && <p className="mt-3 text-xs leading-5 text-ink-soft">After accepting you have {INVITE_PAY_DAYS} days to finish the paperwork and pay. You can still walk away before paying.</p>}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
