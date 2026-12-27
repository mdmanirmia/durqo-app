import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleDashed, Clock, FileCheck2, Link2, Lock, MinusCircle, ShieldCheck } from "lucide-react";
import { loadPassport } from "@/lib/passport.server";
import { VISIBILITY_LABEL, buildTimeline, currentChecks } from "@/lib/passport";
import { ACTIVE_CHECKS, CHECK_LABELS, dateLabel, periodLabel } from "@/lib/verification";
import { CATEGORY_MAP } from "@/lib/categories";

// Step 8 (26 Dec 2026): Business Passport (basic). What Durqo checked about
// a business, how and when, from Durqo's own records only. Private by
// default; the owner chooses who can open it (Get verified card).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Passport | Durqo", robots: { index: false, follow: false } };

function requestNow() {
  return Date.now();
}

const PROVIDER: Record<string, string> = { stripe: "Stripe", woocommerce: "WooCommerce" };

export default async function PassportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await loadPassport(slug);
  if (p === "hidden") {
    return (
      <main className="dash-bg min-h-screen">
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <Lock className="mx-auto text-ink-faint" size={28} />
          <h1 className="mt-3 text-xl font-semibold text-ink">This Business Passport isn&rsquo;t available</h1>
          <p className="mt-2 text-sm text-ink-soft">It may be private, or the link may be wrong. If you&rsquo;re the owner, log in to see it.</p>
          <Link href="/buy" className="mt-5 inline-block text-sm font-semibold text-brand-strong hover:underline">Browse the marketplace</Link>
        </div>
      </main>
    );
  }

  const now = requestNow();
  const current = currentChecks(p.checks, now);
  const connections = [
    ...(p.ga ? [{ label: "Google Analytics", connectedAt: p.ga.connectedAt }] : []),
    ...p.income.map((i) => ({ label: `${PROVIDER[i.provider] ?? i.provider} (income)`, connectedAt: i.connectedAt })),
  ];
  const timeline = buildTimeline({ listedAt: p.listing.createdAt, checks: p.checks, connections, soldOnDurqoAt: p.soldOnDurqoAt, now });
  const category = CATEGORY_MAP[p.listing.categoryId]?.name ?? p.listing.categoryId;
  const statusText =
    p.listing.status === "published"
      ? "Live on Durqo"
      : p.listing.saleOutcome === "sold_on_durqo"
        ? "Sold on Durqo"
        : p.listing.saleOutcome === "sold_legacy"
          ? "Sold"
          : p.listing.saleOutcome === "sold_outside"
            ? "Sold outside Durqo"
            : "No longer for sale";

  return (
    <main className="dash-bg min-h-screen">
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <div className="rounded-2xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)] md:p-8">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-strong">
            <FileCheck2 size={15} /> Business Passport
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-ink md:text-3xl">{p.listing.title}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {category} · Listed {dateLabel(p.listing.createdAt)} · {statusText}
          </p>
          {p.listing.slug && p.listing.status === "published" && (
            <Link href={`/listing/${p.listing.slug}`} className="mt-3 inline-block text-sm font-semibold text-brand-strong hover:underline">
              View the listing
            </Link>
          )}

          <h2 className="mt-8 text-base font-semibold text-ink">What Durqo checked</h2>
          <ul className="mt-3 divide-y divide-rule rounded-xl border border-rule">
            {ACTIVE_CHECKS.map((t) => {
              const c = p.verification?.checks[t];
              const raw = current[t];
              const checked = c?.state === "verified";
              const expired = c?.state === "expired";
              // 26 Dec 2026 (owner): a business with no revenue or no traffic
              // has nothing to check there, so it isn't "not checked".
              const noRevenue = t === "revenue" && !checked && (p.listing.revenueStatus === "pre_revenue" || (p.listing.revenueStatus !== "revenue" && !p.verification?.reportsIncome));
              const noTraffic = t === "traffic" && !checked && !p.verification?.reportsTraffic;
              const line = checked
                ? [
                    c?.methodLabel,
                    c?.verifiedAt ? `checked ${dateLabel(c.verifiedAt)}` : c?.sourceKind === "connected_source" ? "kept up to date by the connection" : "",
                    periodLabel(c?.periodStart, c?.periodEnd) ? `covers ${periodLabel(c?.periodStart, c?.periodEnd)}` : "",
                    c?.expiresAt ? `valid until ${dateLabel(c.expiresAt)}` : "",
                  ].filter(Boolean).join(" · ")
                : noRevenue
                  ? p.listing.revenueStatus === "pre_revenue"
                    ? "Pre-revenue business, confirmed by Durqo. There is no revenue to check."
                    : "No revenue reported, so there is nothing to check."
                  : noTraffic
                    ? "No traffic reported, so there is nothing to check."
                    : expired
                      ? `The last check expired${c?.expiresAt ? ` on ${dateLabel(c.expiresAt)}` : ""} and needs renewing.`
                      : t === "ownership"
                        ? "Not checked by Durqo yet. Ownership is confirmed at handover in the Transfer Room, before the seller is paid."
                        : "Not checked by Durqo yet. Numbers on the listing are reported by the seller.";
              const badge = checked
                ? { text: "Checked", on: true }
                : noRevenue
                  ? { text: p.listing.revenueStatus === "pre_revenue" ? "Pre-revenue" : "No revenue", on: false }
                  : noTraffic
                    ? { text: "No traffic", on: false }
                    : { text: expired ? "Expired" : "Not checked", on: false };
              return (
                <li key={t} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{CHECK_LABELS[t]}</p>
                    <p className="text-ink-soft">{line}</p>
                    {checked && (c?.summary ?? raw?.public_summary) && <p className="mt-0.5 text-ink-soft">{c?.summary ?? raw?.public_summary}</p>}
                  </div>
                  {badge.on ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong"><BadgeCheck size={13} /> {badge.text}</span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-paper-sunk px-2.5 py-1 text-xs font-semibold text-ink-soft">
                      {noRevenue || noTraffic ? <MinusCircle size={13} /> : <CircleDashed size={13} />} {badge.text}
                    </span>
                  )}
                </li>
              );
            })}
            <li className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">Seller identity</p>
                <p className="text-ink-soft">{p.sellerIdVerified ? "Government ID reviewed by Durqo." : "Not verified yet. Durqo checks it before any payout and before a deal starts."}</p>
              </div>
              {p.sellerIdVerified ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong"><ShieldCheck size={13} /> Verified</span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-paper-sunk px-2.5 py-1 text-xs font-semibold text-ink-soft"><CircleDashed size={13} /> Not yet</span>
              )}
            </li>
          </ul>

          <h2 className="mt-8 text-base font-semibold text-ink">Connected to Durqo</h2>
          {connections.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No accounts connected yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {p.ga && (
                <li className="flex items-center gap-2 text-ink">
                  <Link2 size={14} className="text-ink-faint" /> Google Analytics: {p.ga.status === "active" ? "connected" : "connection needs fixing"}
                  {p.ga.lastSyncedAt && <span className="text-ink-soft">· last read {dateLabel(p.ga.lastSyncedAt)}</span>}
                </li>
              )}
              {p.income.map((i) => (
                <li key={i.provider} className="flex items-center gap-2 text-ink">
                  <Link2 size={14} className="text-ink-faint" /> {PROVIDER[i.provider] ?? i.provider} (income): {i.status === "active" ? "connected" : "connection needs fixing"}
                  {i.lastSyncedAt && <span className="text-ink-soft">· last read {dateLabel(i.lastSyncedAt)}</span>}
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-8 text-base font-semibold text-ink">Timeline</h2>
          <ol className="mt-3 space-y-3 border-l border-rule pl-4">
            {timeline.map((e, i) => (
              <li key={i} className="relative text-sm">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-paper-raised bg-brand" />
                <span className="text-ink">{e.text}</span>
                {e.kind === "sale" && p.certificateCode && (
                  <Link href={`/verify/${p.certificateCode}`} className="ml-2 text-xs font-semibold text-brand-strong hover:underline">
                    Certificate {p.certificateCode}
                  </Link>
                )}
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-ink-soft"><Clock size={11} /> {dateLabel(e.at)}</span>
              </li>
            ))}
          </ol>

          <p className="mt-8 border-t border-rule pt-4 text-xs leading-5 text-ink-soft">
            Built only from Durqo&rsquo;s own records: checks Durqo made, accounts connected to Durqo and sales completed on Durqo. A check
            covers what was seen at that time; numbers can change after it.
          </p>
          {p.viewerIsOwner && (
            <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-xs text-ink-soft">
              Who can see this: <b className="text-ink">{VISIBILITY_LABEL[p.visibility]}</b>. Change it on your listing&rsquo;s{" "}
              <Link href={`/dashboard/seller/listings/${p.listing.id}/edit`} className="font-semibold text-brand-strong hover:underline">edit page</Link>.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
