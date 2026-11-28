import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Package,
  Pencil,
  ShieldAlert,
  ShoppingBag,
  Store,
  Tag,
  Wallet,
  Star,
  EyeOff,
} from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtUSD, fmtBDTWhole } from "@/lib/format";
import { computeSuccessFee } from "@/lib/fees";
import { CATEGORY_MAP } from "@/lib/categories";
import { countryFlagEmoji, countryName } from "@/lib/countries";
import { statusLabel } from "@/components/ui/Badge";

// Nov 28, 2026 ("admin dashboard theke user der profile dekhar o bebostha
// kore dao, k ki ki list korbe, ki ki sale korbe etc"): one page per user,
// opened from the name in Admin > Users. Read-only: who they are, every
// listing they've made, everything they've sold and bought, and their
// withdrawals. Uses the service-role client behind requireAdmin().

export const dynamic = "force-dynamic";

const LISTING_TONE: Record<string, string> = {
  published: "bg-brand-soft text-brand-hover ring-brand/25",
  sold: "bg-[#0B1324] text-white ring-[#0B1324]",
  pending_review: "bg-gold-soft text-[#8A6A0C] ring-gold/30",
  draft: "bg-paper-sunk text-ink-soft ring-rule",
  archived: "bg-paper-sunk text-ink-faint ring-rule",
  rejected: "bg-danger-soft text-danger ring-danger/25",
};
const ORDER_TONE: Record<string, string> = {
  completed: "bg-brand-soft text-brand-hover ring-brand/25",
  in_durqo: "bg-sky-50 text-sky-700 ring-sky-200",
  in_escrow: "bg-sky-50 text-sky-700 ring-sky-200",
  awaiting_payment: "bg-gold-soft text-[#8A6A0C] ring-gold/30",
  requested: "bg-paper-sunk text-ink-soft ring-rule",
  cancelled: "bg-danger-soft text-danger ring-danger/25",
};
const WITHDRAWAL_TONE: Record<string, string> = {
  paid: "bg-brand-soft text-brand-hover ring-brand/25",
  approved: "bg-sky-50 text-sky-700 ring-sky-200",
  requested: "bg-gold-soft text-[#8A6A0C] ring-gold/30",
  under_review: "bg-gold-soft text-[#8A6A0C] ring-gold/30",
  rejected: "bg-danger-soft text-danger ring-danger/25",
  cancelled: "bg-paper-sunk text-ink-faint ring-rule",
};
const CHANNEL_LABEL: Record<string, string> = {
  stripe: "Card (Stripe)",
  bangladesh_gateway: "bKash/Nagad/Bank",
  sslcommerz: "bKash/Nagad/Bank",
  escrow_com: "Escrow.com",
  durqo_platform: "Pay Later",
};
const METHOD_LABEL: Record<string, string> = {
  bank_transfer: "Bank Transfer",
  bkash: "bKash",
  rocket: "Rocket",
  nagad: "Nagad",
  paypal: "PayPal",
  wise: "Wise",
  other: "Other",
};
const PAID = new Set(["in_durqo", "in_escrow", "completed"]);

function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold ring-1 ring-inset ${tone}`}>
      {children}
    </span>
  );
}

function day(iso: string | null | undefined) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Section({ icon: Icon, title, count, children }: { icon: React.ComponentType<{ size?: number }>; title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-16px_rgba(11,19,36,0.18)]">
      <header className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0B1324] text-white">
            <Icon size={15} />
          </span>
          <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        </div>
        {count !== undefined && (
          <span className="rounded-full bg-paper-sunk px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-soft ring-1 ring-inset ring-rule">{count}</span>
        )}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-ink-faint">{children}</p>;
}

export default async function AdminUserProfile({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  if (!admin) notFound();

  const [{ data: profile }, { data: authData }] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id, full_name, first_name, last_name, legal_name, role, bio, location, address, country, is_verified, verification_status, verification_method, verification_submitted_at, verification_reviewed_at, is_active, payout_verified, created_at"
      )
      .eq("id", id)
      .maybeSingle(),
    admin.auth.admin.getUserById(id),
  ]);
  if (!profile) notFound();
  const authUser = authData?.user ?? null;

  const [{ data: listings }, { data: sales }, { data: purchases }, { data: withdrawals }, { data: reviews }] = await Promise.all([
    admin.from("listings").select("id, title, slug, status, price, category_id, created_at").eq("seller_id", id).order("created_at", { ascending: false }),
    admin.from("orders").select("id, listing_id, buyer_id, amount, status, payment_channel, created_at, completed_at").eq("seller_id", id).order("created_at", { ascending: false }),
    admin.from("orders").select("id, listing_id, seller_id, amount, status, payment_channel, created_at, completed_at").eq("buyer_id", id).order("created_at", { ascending: false }),
    admin
      .from("withdrawal_requests")
      .select("id, net_amount, bdt_amount, payout_method, status, requested_at, paid_at")
      .eq("seller_id", id)
      .order("requested_at", { ascending: false }),
    // Nov 28, 2026 ("profile er review o dekhte parbo, k ki review diyeche
    // etc soho"): reviews this user received and wrote (order_reviews,
    // mutual buyer/seller reviews), including ones an admin has hidden.
    admin
      .from("order_reviews")
      .select("id, order_id, reviewer_id, reviewee_id, reviewer_role, rating, comment, hidden_at, hidden_reason, created_at")
      .or(`reviewer_id.eq.${id},reviewee_id.eq.${id}`)
      .order("created_at", { ascending: false }),
  ]);

  // Names and titles for the other side of each order, plus transfer rooms
  // so an order can open its admin transfer page.
  const allOrders = [...(sales ?? []), ...(purchases ?? [])];
  const listingIds = [...new Set(allOrders.map((o) => o.listing_id as string).filter(Boolean))];
  const otherIds = [
    ...new Set(
      [
        ...(sales ?? []).map((o) => o.buyer_id as string),
        ...(purchases ?? []).map((o) => o.seller_id as string),
        ...(reviews ?? []).flatMap((rv) => [rv.reviewer_id as string, rv.reviewee_id as string]),
      ].filter((x) => x && x !== id)
    ),
  ];
  const orderIds = allOrders.map((o) => o.id as string);
  const [{ data: orderListings }, { data: others }, { data: rooms }] = await Promise.all([
    listingIds.length ? admin.from("listings").select("id, title, slug").in("id", listingIds) : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null }[] }),
    otherIds.length ? admin.from("profiles").select("id, full_name").in("id", otherIds) : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    orderIds.length ? admin.from("asset_transfer_rooms").select("id, order_id").in("order_id", orderIds) : Promise.resolve({ data: [] as { id: string; order_id: string }[] }),
  ]);
  const listingById = new Map((orderListings ?? []).map((l) => [l.id as string, l]));
  const nameById = new Map((others ?? []).map((p) => [p.id as string, (p.full_name as string | null) || "Unknown"]));
  const roomByOrder = new Map((rooms ?? []).map((r) => [r.order_id as string, r.id as string]));
  const orderListingId = new Map(allOrders.map((o) => [o.id as string, o.listing_id as string]));
  const received = (reviews ?? []).filter((rv) => rv.reviewee_id === id);
  const given = (reviews ?? []).filter((rv) => rv.reviewer_id === id);
  const visibleReceived = received.filter((rv) => !rv.hidden_at);
  const avgRating = visibleReceived.length ? visibleReceived.reduce((n, rv) => n + Number(rv.rating), 0) / visibleReceived.length : null;

  const name = (profile.full_name as string | null) || [profile.first_name, profile.last_name].filter(Boolean).join(" ") || "Unnamed user";
  const metaRole = (authUser?.user_metadata as { role?: string } | null)?.role;
  const joinedAs = metaRole === "seller" ? "Seller" : metaRole === "buyer" ? "Buyer" : "Invited";

  const completedSales = (sales ?? []).filter((o) => o.status === "completed");
  const soldUsd = completedSales.reduce((n, o) => n + Number(o.amount), 0);
  const commissionUsd = completedSales.reduce((n, o) => n + computeSuccessFee(Number(o.amount)).feeCents / 100, 0);
  const paidPurchases = (purchases ?? []).filter((o) => PAID.has(o.status as string));
  const boughtUsd = paidPurchases.reduce((n, o) => n + Number(o.amount), 0);
  const paidOutUsd = (withdrawals ?? []).filter((w) => w.status === "paid").reduce((n, w) => n + Number(w.net_amount), 0);
  const liveListings = (listings ?? []).filter((l) => l.status === "published").length;

  const stats = [
    { icon: Tag, label: "Listings", value: String(listings?.length ?? 0), sub: `${liveListings} live now` },
    { icon: Store, label: "Sold", value: fmtUSD(soldUsd), sub: `${completedSales.length} completed sale${completedSales.length === 1 ? "" : "s"}` },
    { icon: Banknote, label: "Durqo commission", value: commissionUsd > 0 && commissionUsd < 100 ? `$${commissionUsd.toFixed(2)}` : fmtUSD(commissionUsd), sub: "Success Fee from their sales", accent: true },
    { icon: ShoppingBag, label: "Bought", value: fmtUSD(boughtUsd), sub: `${paidPurchases.length} paid purchase${paidPurchases.length === 1 ? "" : "s"}` },
    { icon: Wallet, label: "Paid out", value: paidOutUsd > 0 && paidOutUsd < 100 ? `$${paidOutUsd.toFixed(2)}` : fmtUSD(paidOutUsd), sub: `${(withdrawals ?? []).filter((w) => w.status === "paid").length} withdrawal(s) paid` },
  ];

  const verification = profile.is_verified
    ? { label: "ID verified", tone: "bg-brand-soft text-brand-hover ring-brand/25" }
    : profile.verification_status === "pending"
      ? { label: "Verification pending", tone: "bg-gold-soft text-[#8A6A0C] ring-gold/30" }
      : profile.verification_status === "rejected"
        ? { label: "Verification rejected", tone: "bg-danger-soft text-danger ring-danger/25" }
        : { label: "Not verified", tone: "bg-paper-sunk text-ink-soft ring-rule" };

  const thCls = "px-5 py-2.5 text-left text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-ink-faint";

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard" wide>
      <Link
        href="/dashboard/admin/users"
        className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper-raised px-3.5 py-1.5 text-xs font-semibold text-ink-soft shadow-[var(--shadow-card)] hover:border-brand hover:text-ink"
      >
        <ArrowLeft size={14} /> All Users
      </Link>

      {/* Profile header */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0B1324] p-5 text-white shadow-[0_20px_50px_-24px_rgba(11,19,36,0.6)] md:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-xl font-bold text-[#0B1324]">
              {initials(name)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-[-0.02em] text-white md:text-[1.75rem]">{name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/70">
                {authUser?.email && (
                  <a href={`mailto:${authUser.email}`} className="inline-flex items-center gap-1.5 hover:text-white">
                    <Mail size={14} /> {authUser.email}
                  </a>
                )}
                {profile.country && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{countryFlagEmoji(profile.country as string)}</span> {countryName(profile.country as string) ?? profile.country}
                  </span>
                )}
                {profile.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={14} /> {profile.location as string}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold capitalize ring-1 ring-inset ring-white/15">Role: {profile.role as string}</span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/15">Joined as {joinedAs}</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${verification.tone}`}>
              <BadgeCheck size={13} /> {verification.label}
            </span>
            {avgRating !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200 ring-1 ring-inset ring-amber-200/25">
                <Star size={13} className="fill-current" /> {avgRating.toFixed(1)} ({visibleReceived.length} review{visibleReceived.length === 1 ? "" : "s"})
              </span>
            )}
            {profile.payout_verified && (
              <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/25">Payout access</span>
            )}
            {profile.is_active === false && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-400/15 px-3 py-1 text-xs font-semibold text-red-200 ring-1 ring-inset ring-red-300/25">
                <ShieldAlert size={13} /> Blocked
              </span>
            )}
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-white/50">Joined</div>
            <div className="font-medium">{day(profile.created_at as string)}</div>
          </div>
          <div>
            <div className="text-xs text-white/50">Email verified</div>
            <div className="font-medium">{authUser?.email_confirmed_at ? day(authUser.email_confirmed_at) : "No"}</div>
          </div>
          <div>
            <div className="text-xs text-white/50">Last sign-in</div>
            <div className="font-medium">{day(authUser?.last_sign_in_at)}</div>
          </div>
          <div>
            <div className="text-xs text-white/50">Legal name (KYC)</div>
            <div className="truncate font-medium">{(profile.legal_name as string | null) || "-"}</div>
          </div>
        </div>
        {profile.bio && <p className="relative mt-4 max-w-3xl text-sm leading-relaxed text-white/70">{profile.bio as string}</p>}
      </section>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s) => (
          <div
            key={s.label}
            className={`min-w-0 rounded-2xl border p-4 shadow-[var(--shadow-card)] ${s.accent ? "border-brand/30 bg-gradient-to-br from-brand-soft/80 to-brand-soft/20" : "border-rule bg-paper-raised"}`}
          >
            <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
              <s.icon size={15} /> {s.label}
            </div>
            <div className={`mt-2 truncate text-[1.5rem] font-bold leading-none tracking-[-0.02em] tabular-nums ${s.accent ? "text-brand-hover" : "text-ink"}`}>{s.value}</div>
            <div className="mt-1.5 text-xs text-ink-faint">{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-6">
        {/* Listings */}
        <Section icon={Package} title="Listings" count={listings?.length ?? 0}>
          {!listings?.length ? (
            <Empty>No listings yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-paper-sunk">
                  <tr>
                    <th className={thCls}>Listing</th>
                    <th className={thCls}>Status</th>
                    <th className={`${thCls} text-right`}>Price</th>
                    <th className={thCls}>Created</th>
                    <th className={thCls}></th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((l) => (
                    <tr key={l.id} className="border-t border-rule">
                      <td className="max-w-[340px] px-5 py-3">
                        <div className="truncate font-medium text-ink">{l.title as string}</div>
                        <div className="text-xs text-ink-faint">{CATEGORY_MAP[l.category_id as string]?.name ?? (l.category_id as string)}</div>
                      </td>
                      <td className="px-5 py-3">
                        <Pill tone={LISTING_TONE[l.status as string] ?? LISTING_TONE.draft}>{statusLabel(l.status as string)}</Pill>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">{fmtUSD(Number(l.price))}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{day(l.created_at as string)}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="flex justify-end gap-3 text-xs font-semibold">
                          {l.slug && (l.status === "published" || l.status === "sold") && (
                            <Link href={`/listing/${l.slug}`} className="inline-flex items-center gap-1 text-brand-hover hover:underline">
                              View <ExternalLink size={12} />
                            </Link>
                          )}
                          <Link href={`/dashboard/admin/listings/${l.id}/edit`} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink">
                            <Pencil size={12} /> Edit
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Sales and purchases */}
        {[
          { key: "sales", icon: Store, title: "Sales (as seller)", rows: sales ?? [], otherLabel: "Buyer", otherKey: "buyer_id" as const, empty: "No sales yet." },
          { key: "purchases", icon: ShoppingBag, title: "Purchases (as buyer)", rows: purchases ?? [], otherLabel: "Seller", otherKey: "seller_id" as const, empty: "No purchases yet." },
        ].map((block) => (
          <Section key={block.key} icon={block.icon} title={block.title} count={block.rows.length}>
            {!block.rows.length ? (
              <Empty>{block.empty}</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-paper-sunk">
                    <tr>
                      <th className={thCls}>Listing</th>
                      <th className={thCls}>{block.otherLabel}</th>
                      <th className={`${thCls} text-right`}>Amount</th>
                      <th className={thCls}>Payment</th>
                      <th className={thCls}>Status</th>
                      <th className={thCls}>Date</th>
                      <th className={thCls}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((o) => {
                      const l = listingById.get(o.listing_id as string);
                      const otherId = (o as Record<string, unknown>)[block.otherKey] as string;
                      const room = roomByOrder.get(o.id as string);
                      return (
                        <tr key={o.id as string} className="border-t border-rule">
                          <td className="max-w-[300px] px-5 py-3">
                            <div className="truncate font-medium text-ink">{(l?.title as string | undefined) ?? "Deleted listing"}</div>
                            <div className="text-xs tabular-nums text-ink-faint">#{(o.id as string).slice(0, 8).toUpperCase()}</div>
                          </td>
                          <td className="px-5 py-3">
                            {otherId ? (
                              <Link href={`/dashboard/admin/users/${otherId}`} className="font-medium text-ink hover:text-brand-hover hover:underline">
                                {nameById.get(otherId) ?? "Unknown"}
                              </Link>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums">{fmtUSD(Number(o.amount))}</td>
                          <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{CHANNEL_LABEL[o.payment_channel as string] ?? (o.payment_channel as string)}</td>
                          <td className="px-5 py-3">
                            <Pill tone={ORDER_TONE[o.status as string] ?? ORDER_TONE.requested}>{statusLabel(o.status as string)}</Pill>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{day((o.completed_at as string | null) ?? (o.created_at as string))}</td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            {room && (
                              <Link href={`/dashboard/admin/transfers/${room}`} className="text-xs font-semibold text-brand-hover hover:underline">
                                Transfer
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        ))}

        {/* Reviews */}
        <Section icon={Star} title="Reviews" count={(reviews ?? []).length}>
          <div className="grid gap-px bg-rule lg:grid-cols-2">
            {[
              {
                key: "received",
                title: "Received",
                hint: avgRating !== null ? `${avgRating.toFixed(1)} average from ${visibleReceived.length} visible review${visibleReceived.length === 1 ? "" : "s"}` : "No visible reviews yet",
                rows: received,
                otherKey: "reviewer_id" as const,
                otherLabel: "From",
                empty: "Nobody has reviewed this user yet.",
              },
              {
                key: "given",
                title: "Given",
                hint: `${given.length} review${given.length === 1 ? "" : "s"} written`,
                rows: given,
                otherKey: "reviewee_id" as const,
                otherLabel: "For",
                empty: "This user hasn't reviewed anyone yet.",
              },
            ].map((col) => (
              <div key={col.key} className="bg-paper-raised">
                <div className="flex items-baseline justify-between gap-2 border-b border-rule px-5 py-3">
                  <h3 className="text-sm font-semibold text-ink">{col.title}</h3>
                  <span className="text-xs text-ink-faint">{col.hint}</span>
                </div>
                {!col.rows.length ? (
                  <Empty>{col.empty}</Empty>
                ) : (
                  <ul className="divide-y divide-rule">
                    {col.rows.map((rv) => {
                      const otherId = rv[col.otherKey] as string;
                      const listingTitle = (listingById.get(orderListingId.get(rv.order_id as string) ?? "")?.title as string | undefined) ?? null;
                      const rating = Number(rv.rating);
                      return (
                        <li key={rv.id as string} className={`px-5 py-4 ${rv.hidden_at ? "bg-paper-sunk/60" : ""}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${rating} out of 5`}>
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star key={n} size={15} className={n <= rating ? "fill-current" : "text-rule-strong"} />
                              ))}
                              <span className="ml-1.5 text-xs font-semibold tabular-nums text-ink-soft">{rating}/5</span>
                            </div>
                            <span className="text-xs text-ink-faint">{day(rv.created_at as string)}</span>
                          </div>
                          {rv.comment ? (
                            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">&ldquo;{rv.comment as string}&rdquo;</p>
                          ) : (
                            <p className="mt-2 text-sm italic text-ink-faint">No comment</p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-faint">
                            <span>
                              {col.otherLabel}{" "}
                              {otherId ? (
                                <Link href={`/dashboard/admin/users/${otherId}`} className="font-semibold text-ink hover:text-brand-hover hover:underline">
                                  {nameById.get(otherId) ?? "Unknown"}
                                </Link>
                              ) : (
                                "-"
                              )}{" "}
                              <span className="text-ink-faint">({rv.reviewer_role === "buyer" ? "buyer reviewing seller" : "seller reviewing buyer"})</span>
                            </span>
                            {listingTitle && <span className="truncate">on {listingTitle}</span>}
                          </div>
                          {rv.hidden_at && (
                            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-0.5 text-[0.72rem] font-semibold text-danger">
                              <EyeOff size={12} /> Hidden{rv.hidden_reason ? `: ${rv.hidden_reason as string}` : ""}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Section>

        {/* Withdrawals */}
        <Section icon={Wallet} title="Withdrawals" count={withdrawals?.length ?? 0}>
          {!withdrawals?.length ? (
            <Empty>No withdrawal requests.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-paper-sunk">
                  <tr>
                    <th className={thCls}>Requested</th>
                    <th className={`${thCls} text-right`}>Amount</th>
                    <th className={thCls}>Method</th>
                    <th className={thCls}>Status</th>
                    <th className={thCls}>Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {withdrawals.map((w) => (
                    <tr key={w.id as string} className="border-t border-rule">
                      <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{day(w.requested_at as string)}</td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">
                        ${Number(w.net_amount).toFixed(2)}
                        {w.bdt_amount != null && <div className="text-xs font-semibold text-brand-hover">{fmtBDTWhole(Number(w.bdt_amount))}</div>}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{METHOD_LABEL[w.payout_method as string] ?? (w.payout_method as string)}</td>
                      <td className="px-5 py-3">
                        <Pill tone={WITHDRAWAL_TONE[w.status as string] ?? WITHDRAWAL_TONE.requested}>{(w.status as string).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}</Pill>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-ink-soft">{w.paid_at ? day(w.paid_at as string) : <Clock size={14} className="text-ink-faint" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </DashboardShell>
  );
}
