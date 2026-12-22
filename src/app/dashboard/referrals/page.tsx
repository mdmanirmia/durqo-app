import { redirect } from "next/navigation";
import Link from "next/link";
import { Gift, Link2, Users, Handshake, Wallet, Clock, BadgeCheck, ShieldCheck, MousePointerClick } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { BUYER_NAV, SELLER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureReferralCode } from "@/lib/referrals";
import { REFERRAL_MIN_WITHDRAWAL_USD, REFERRAL_RATE, REFERRAL_WINDOW_DAYS, REF_COOKIE_DAYS, referralLink } from "@/lib/referral-config";
import { getUsdToBdtWithdrawalRate } from "@/lib/currency";
import { fmtUSD2 } from "@/lib/format";
import ReferralLinkBox from "@/components/referrals/ReferralLinkBox";
import ReferralWithdrawForm from "@/components/referrals/ReferralWithdrawForm";
import PayoutMethodIcon from "@/components/ui/PayoutMethodIcon";

const PAYOUT_METHODS = [
  { id: "bank_transfer", label: "Bank Transfer" },
  { id: "paypal", label: "PayPal" },
  { id: "wise", label: "Wise" },
  { id: "bkash", label: "bKash" },
  { id: "rocket", label: "Rocket" },
  { id: "nagad", label: "Nagad" },
];

export const dynamic = "force-dynamic";

// Dec 21, 2026: Refer & Earn (migration 087, src/lib/referrals.ts). Every
// buyer and seller gets a referral link here, sees who joined and what they
// earned, and withdraws through the usual payout methods.

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Dhaka" });

export default async function ReferralsPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) redirect("/");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/referrals");

  const [{ data: profile }, code] = await Promise.all([
    admin.from("profiles").select("role, payout_verified").eq("id", user.id).maybeSingle(),
    ensureReferralCode(admin, user.id),
  ]);
  const nav = profile?.role === "seller" ? SELLER_NAV : BUYER_NAV;
  const switchProps =
    profile?.role === "seller"
      ? { switchHref: "/dashboard/buyer", switchLabel: "Go to Buyer Dashboard" }
      : { switchHref: "/dashboard/seller", switchLabel: "Go to Seller Dashboard" };

  const [{ count: visits }, { count: joined }, { data: commissions }, { data: available }, { data: openWithdrawal }, rate] = await Promise.all([
    admin.from("referral_visits").select("id", { count: "exact", head: true }).eq("referrer_id", user.id),
    admin.from("referrals").select("referred_user_id", { count: "exact", head: true }).eq("referrer_id", user.id),
    admin
      .from("referral_commissions")
      .select("id, order_id, side, sale_amount_usd, commission_usd, status, withdrawal_id, created_at")
      .eq("referrer_id", user.id)
      .neq("status", "void")
      .order("created_at", { ascending: false }),
    admin.rpc("referral_available_balance", { p_user_id: user.id }),
    admin
      .from("withdrawal_requests")
      .select("id, net_amount, bdt_amount, payout_method, status, requested_at")
      .eq("seller_id", user.id)
      .eq("kind", "referral")
      .not("status", "in", "(paid,rejected,cancelled)")
      .maybeSingle(),
    getUsdToBdtWithdrawalRate(),
  ]);

  const rows = commissions ?? [];
  const withdrawalIds = [...new Set(rows.map((r) => r.withdrawal_id).filter(Boolean) as string[])];
  const orderIds = [...new Set(rows.map((r) => r.order_id as string))];
  const [{ data: withdrawals }, { data: orders }] = await Promise.all([
    withdrawalIds.length
      ? admin.from("withdrawal_requests").select("id, status").in("id", withdrawalIds)
      : Promise.resolve({ data: [] as { id: string; status: string }[] }),
    orderIds.length
      ? admin.from("orders").select("id, listing_id").in("id", orderIds)
      : Promise.resolve({ data: [] as { id: string; listing_id: string }[] }),
  ]);
  const listingIds = [...new Set((orders ?? []).map((o) => o.listing_id as string))];
  const { data: listings } = listingIds.length
    ? await admin.from("listings").select("id, title").in("id", listingIds)
    : { data: [] as { id: string; title: string }[] };
  const wStatus = new Map((withdrawals ?? []).map((w) => [w.id as string, w.status as string]));
  const titleByOrder = new Map(
    (orders ?? []).map((o) => [o.id as string, ((listings ?? []).find((l) => l.id === o.listing_id)?.title as string | undefined) ?? "A business"])
  );

  const label = (r: (typeof rows)[number]) => {
    if (r.status === "pending") return { text: "Deal in progress", cls: "bg-sky-50 text-sky-700" };
    const ws = r.withdrawal_id ? wStatus.get(r.withdrawal_id as string) : null;
    if (ws === "paid") return { text: "Paid", cls: "bg-brand-soft text-brand-strong" };
    if (ws && ws !== "rejected" && ws !== "cancelled") return { text: "Withdrawal requested", cls: "bg-amber-50 text-amber-800" };
    return { text: "Available", cls: "bg-brand-soft text-brand-strong" };
  };

  const pending = rows.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.commission_usd), 0);
  const paid = rows.filter((r) => r.withdrawal_id && wStatus.get(r.withdrawal_id as string) === "paid").reduce((s, r) => s + Number(r.commission_usd), 0);
  const availableUsd = Number(available ?? 0);
  const sales = rows.length;
  const link = code ? referralLink(code) : null;
  const pct = Math.round(REFERRAL_RATE * 100);

  return (
    <DashboardShell title={profile?.role === "seller" ? "Seller Dashboard" : "Buyer Dashboard"} nav={nav} {...switchProps}>
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <section className="relative overflow-hidden rounded-[28px] bg-brand-strong px-6 py-8 sm:px-9 sm:py-10">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "radial-gradient(ellipse 80% 80% at 30% 30%, #000 40%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(ellipse 80% 80% at 30% 30%, #000 40%, transparent 100%)",
            }}
            aria-hidden
          />
          <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand/20 blur-[90px]" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-emerald-400/15 blur-[90px]" aria-hidden />
          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-10">
            <div className="min-w-0">
              <h1 className="text-[30px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-[40px]">
                Refer once.
                <br />
                <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">Earn for {Math.round(REFERRAL_WINDOW_DAYS / 365)} years.</span>
              </h1>
              <div className="mt-5 inline-flex max-w-full items-center gap-2.5 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.07] py-1.5 pl-1.5 pr-3.5">
                <span className="mono rounded-xl bg-emerald-300 px-2 py-0.5 text-base font-extrabold text-brand-strong">{pct}%</span>
                <span className="text-[13px] font-semibold text-white/85">of Durqo&rsquo;s fee on every deal you bring</span>
              </div>
              <p className="mt-4 max-w-[46ch] text-left text-sm leading-relaxed text-white/60 sm:text-[15px]">
                Share your link with people who want to buy or sell an online business. You earn on every deal they complete, as buyer or seller.
              </p>
            </div>
            {link ? <div className="min-w-0"><ReferralLinkBox link={link} /></div> : <p className="text-sm text-white/70">Your link couldn&rsquo;t be created. Please refresh the page.</p>}
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Stat icon={<MousePointerClick size={17} />} label="Link visits" value={String(visits ?? 0)} hint="Unique visitors" />
          <Stat
            icon={<Users size={17} />}
            label="People joined"
            value={String(joined ?? 0)}
            hint={(visits ?? 0) > 0 ? `${Math.round(((joined ?? 0) / (visits ?? 1)) * 100)}% of visitors` : undefined}
          />
          <Stat icon={<Handshake size={17} />} label="Deals" value={String(sales)} />
          <Stat icon={<Clock size={17} />} label="Pending" value={fmtUSD2(pending)} hint="Deals still in progress" />
          <Stat icon={<Wallet size={17} />} label="Available" value={fmtUSD2(availableUsd)} highlight hint={paid > 0 ? `${fmtUSD2(paid)} paid so far` : undefined} />
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          <section className="rounded-2xl border border-rule bg-paper-raised p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-bold tracking-tight text-ink">Your earnings</h2>
            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-rule-strong px-5 py-10 text-center">
                <Gift size={22} className="mx-auto text-ink-faint" />
                <p className="mt-2 text-sm font-semibold text-ink">No earnings yet</p>
                <p className="mx-auto mt-1 max-w-[40ch] text-sm text-ink-soft">Share your link in Facebook groups, with friends or with clients. Your earnings will show up here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-rule">
                {rows.map((r) => {
                  const l = label(r);
                  return (
                    <li key={r.id as string} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink">{titleByOrder.get(r.order_id as string)}</div>
                        <div className="text-xs text-ink-faint">
                          {r.side === "buyer" ? "Your referral bought" : "Your referral sold"} &middot; {fmtUSD2(Number(r.sale_amount_usd))} &middot; {fmtDate(r.created_at as string)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="mono text-sm font-bold text-ink">{fmtUSD2(Number(r.commission_usd))}</div>
                        <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${l.cls}`}>{l.text}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-rule bg-paper-raised p-5 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
                  <Wallet size={18} className="text-brand-strong" /> Withdraw
                </h2>
                <p className="mt-0.5 text-sm text-ink-soft">Minimum {fmtUSD2(REFERRAL_MIN_WITHDRAWAL_USD)}, paid in 3 to 5 business days.</p>
              </div>
            </div>
            {(openWithdrawal || !profile?.payout_verified || availableUsd < REFERRAL_MIN_WITHDRAWAL_USD) && (
              <div className="mb-4 grid grid-cols-3 gap-2">
                {PAYOUT_METHODS.map((m) => (
                  <div key={m.id} className="flex items-center gap-2 rounded-xl border border-rule bg-paper px-2.5 py-2">
                    <PayoutMethodIcon method={m.id} size={13} />
                    <span className="truncate text-xs font-semibold text-ink">{m.label}</span>
                  </div>
                ))}
              </div>
            )}
            {openWithdrawal ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-ink">
                <strong>Withdrawal in progress:</strong> {fmtUSD2(Number(openWithdrawal.net_amount))}
                {openWithdrawal.bdt_amount != null && <> (৳{Math.round(Number(openWithdrawal.bdt_amount)).toLocaleString("en-US")})</>} requested on{" "}
                {fmtDate(openWithdrawal.requested_at as string)}. We normally pay within 3 to 5 business days.
              </div>
            ) : !profile?.payout_verified ? (
              <div className="rounded-xl border border-rule bg-paper px-4 py-3 text-sm text-ink-soft">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <ShieldCheck size={16} className="text-brand-strong" /> Verify your identity to withdraw
                </div>
                <p className="mt-1">For everyone&rsquo;s safety, payouts go only to verified accounts. It takes a few minutes.</p>
                <Link href="/dashboard/seller/verification" className="mt-2 inline-block text-sm font-semibold text-brand-strong hover:underline">
                  Verify now &rarr;
                </Link>
              </div>
            ) : availableUsd < REFERRAL_MIN_WITHDRAWAL_USD ? (
              <p className="rounded-xl border border-dashed border-rule-strong px-4 py-4 text-sm text-ink-soft">
                You have {fmtUSD2(availableUsd)} available. You can withdraw once you reach {fmtUSD2(REFERRAL_MIN_WITHDRAWAL_USD)}.
              </p>
            ) : (
              <ReferralWithdrawForm availableUsd={availableUsd} mfsRate={rate.rate} />
            )}
          </section>
        </div>

        <section className="rounded-2xl border border-rule bg-paper-raised p-5 sm:p-6">
          <h2 className="mb-5 text-lg font-bold tracking-tight text-ink">How it works</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Step n={1} icon={<Link2 size={17} />} title="Share your link" text={`Anyone who opens it is remembered for ${REF_COOKIE_DAYS} days.`} />
            <Step n={2} icon={<Users size={17} />} title="They join Durqo" text="They create a free account and buy or sell an online business." />
            <Step n={3} icon={<BadgeCheck size={17} />} title="You earn" text={`${pct}% of Durqo's fee once the buyer approves the transfer, for every deal within ${Math.round(REFERRAL_WINDOW_DAYS / 365)} years.`} />
          </div>
          <ul className="mt-5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink-faint">
            <li>Only new accounts created through your link count. You can&rsquo;t refer yourself or earn on a deal you&rsquo;re part of.</li>
            <li>Cancelled or refunded deals don&rsquo;t earn a commission.</li>
            <li>Durqo may withhold commissions from spam, fake accounts or misleading promotion. See the full rules on the <Link href="/earn" className="font-semibold text-brand-strong hover:underline">Refer &amp; Earn page</Link>.</li>
          </ul>
        </section>
      </div>
    </DashboardShell>
  );
}

function Stat({ icon, label, value, hint, highlight }: { icon: React.ReactNode; label: string; value: string; hint?: string; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${highlight ? "border-brand/30 bg-gradient-to-br from-brand-soft/80 to-paper-raised" : "border-rule bg-paper-raised"}`}>
      <div className="flex items-center gap-2.5">
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${highlight ? "bg-brand text-white" : "bg-paper-sunk text-ink-soft"}`}>{icon}</span>
        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-faint">{label}</span>
      </div>
      <div className={`mono mt-3 text-[26px] font-extrabold leading-none tracking-tight ${highlight ? "text-brand-strong" : "text-ink"}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs text-ink-faint">{hint}</div>}
    </div>
  );
}

function Step({ n, icon, title, text }: { n: number; icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
        {icon}
        <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-brand-strong text-[10px] font-bold text-white">{n}</span>
      </span>
      <div>
        <div className="text-sm font-bold text-ink">{title}</div>
        <div className="mt-0.5 text-sm leading-relaxed text-ink-soft">{text}</div>
      </div>
    </div>
  );
}
