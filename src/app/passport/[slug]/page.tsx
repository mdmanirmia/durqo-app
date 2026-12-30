import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleDashed, Clock, FileCheck2, KeyRound, Link2, Lock, MinusCircle, ShieldCheck, TrendingUp } from "lucide-react";
import PassportSettings from "@/components/dashboard/PassportSettings";
import type { IncomeSeries } from "@/lib/passport";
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
  const timeline = buildTimeline({ listedAt: p.listing.createdAt, checks: p.checks, connections, soldOnDurqoAt: p.soldOnDurqoAt, owners: p.owners, now });
  const changedHands = p.owners.length > 1;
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
      <section className="bg-[radial-gradient(60%_100%_at_15%_0%,rgba(16,185,129,0.25),transparent_60%),linear-gradient(170deg,#0B1324,#0E1A30)] px-4 pb-24 pt-10 text-white md:pt-14">
        <div className="mx-auto max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200 ring-1 ring-white/15">
            <FileCheck2 size={14} /> Business Passport
          </p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight md:text-4xl">{p.listing.title}</h1>
          <p className="mt-2 text-sm text-white/70">
            {category} · Listed {dateLabel(p.listing.createdAt)} · {statusText}
            {changedHands && ` · Owner ${p.owners[p.owners.length - 1].no} now`}
          </p>
          {p.listing.slug && p.listing.status === "published" && (
            <Link href={`/listing/${p.listing.slug}`} className="mt-4 inline-block rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/15 hover:bg-white/15">
              View the listing
            </Link>
          )}
        </div>
      </section>
      <div className="mx-auto -mt-16 max-w-3xl px-4 pb-12">
        <div className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-lift)] md:p-8">

          <h2 className="text-base font-semibold text-ink">What Durqo checked</h2>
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
                        : t === "revenue"
                          ? "Durqo could not verify the income yet. The seller has not connected an income source or shared enough proof, such as statements or screenshots for each month. The revenue shown is as reported by the seller."
                          : "Durqo could not verify the traffic yet. The seller has not connected Google Analytics or Search Console, or shared enough proof of visitors. The traffic shown is as reported by the seller.";
              const badge = checked
                ? { text: "Checked", on: true }
                : noRevenue
                  ? { text: p.listing.revenueStatus === "pre_revenue" ? "Pre-revenue" : "No revenue", on: false }
                  : noTraffic
                    ? { text: "No traffic", on: false }
                    : { text: expired ? "Expired" : t === "ownership" ? "Not checked" : "Not verified", on: false };
              return (
                <li key={t} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{CHECK_LABELS[t]}</p>
                    <p className="mt-0.5 text-justify leading-6 text-ink-soft [hyphens:auto]">{line}</p>
                    {checked && (c?.summary ?? raw?.public_summary) && <p className="mt-1 text-justify leading-6 text-ink-soft [hyphens:auto]">{c?.summary ?? raw?.public_summary}</p>}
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
                <p className="font-medium text-ink">{changedHands ? "Seller identity at the last sale" : "Seller identity"}</p>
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
                  <Link2 size={14} className="text-ink-faint" /> Google Analytics: {p.ga.status === "active" ? "connected" : p.ga.status === "disconnected" ? "ended" : "connection needs fixing"}
                  {p.ga.lastSyncedAt && <span className="text-ink-soft">· last read {dateLabel(p.ga.lastSyncedAt)}</span>}
                </li>
              )}
              {p.income.map((i) => (
                <li key={i.provider} className="flex items-center gap-2 text-ink">
                  <Link2 size={14} className="text-ink-faint" /> {PROVIDER[i.provider] ?? i.provider} (income): {i.status === "active" ? "connected" : i.status === "ended" ? "ended at the sale (history kept)" : "connection needs fixing"}
                  {i.lastSyncedAt && <span className="text-ink-soft">· last read {dateLabel(i.lastSyncedAt)}</span>}
                </li>
              ))}
            </ul>
          )}

          {p.incomeHistory.length > 0 && (
            <>
              <h2 className="mt-8 flex items-center gap-2 text-base font-semibold text-ink">
                <TrendingUp size={17} className="text-brand-strong" /> Income read from connected accounts
              </h2>
              <p className="mt-1 text-sm text-ink-soft">Monthly totals Durqo read directly from the business&rsquo;s own accounts, not typed by the seller.</p>
              {p.incomeHistory.map((h) => (
                <IncomeChart key={h.currency} h={h} />
              ))}
            </>
          )}

          <h2 className="mt-8 flex items-center gap-2 text-base font-semibold text-ink">
            <KeyRound size={17} className="text-brand-strong" /> Owners on Durqo
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Owners are shown by number only. No owner&rsquo;s name or personal details are ever on the Passport.</p>
          <ol className="mt-3 space-y-2">
            {p.owners.map((o) => (
              <li key={o.no} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rule px-4 py-3 text-sm">
                <span className="flex items-center gap-3">
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${o.until ? "bg-paper-sunk text-ink-soft" : "bg-brand-soft text-brand-strong"}`}>{o.no}</span>
                  <span>
                    <b className="text-ink">Owner {o.no}</b>
                    <span className="block text-ink-soft">
                      {o.via === "bought_on_durqo" ? "Bought on Durqo" : "Listed it on Durqo"} · {dateLabel(o.since)}
                      {o.until ? ` to ${dateLabel(o.until)}` : " to now"}
                    </span>
                  </span>
                </span>
                {o.certificateCode ? (
                  <Link href={`/verify/${o.certificateCode}`} className="text-xs font-semibold text-brand-strong hover:underline">
                    Certificate {o.certificateCode}
                  </Link>
                ) : !o.until ? (
                  <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong">Current owner</span>
                ) : null}
              </li>
            ))}
          </ol>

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
          {p.viewerIsOwner && changedHands && (
            <div className="mt-6">
              <PassportSettings listingId={p.listing.id} slug={p.listing.slug} initial={p.visibility} />
            </div>
          )}
          {p.viewerIsOwner && !changedHands && (
            <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-xs text-ink-soft">
              Who can see this: <b className="text-ink">{VISIBILITY_LABEL[p.visibility]}</b>. Every Business Passport on Durqo is public; only Durqo
              can hide one.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

// Step 21 (Dec 26, 2026): a simple bar chart of monthly income from
// connected accounts. One series, one colour; the exact value is in each
// bar's tooltip and the latest month is labelled.
function IncomeChart({ h }: { h: IncomeSeries }) {
  const max = Math.max(...h.months.map((m) => m.amount), 1);
  const money = (n: number) => `${h.currency === "USD" ? "$" : `${h.currency} `}${Math.round(n).toLocaleString("en-US")}`;
  const mon = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const last = h.months[h.months.length - 1];
  const sources = h.providers.map((x) => PROVIDER[x] ?? x).join(" + ");
  return (
    <div className="mt-3 rounded-2xl border border-rule p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-ink-soft">
          {sources} · {h.currency}
        </span>
        <span className="text-ink">
          {mon(last.month)}: <b className="mono">{money(last.amount)}</b>
        </span>
      </div>
      <div className="mt-3 flex h-32 items-end gap-[3px]" role="img" aria-label={`Monthly income, ${mon(h.months[0].month)} to ${mon(last.month)}`}>
        {h.months.map((m) => (
          <div key={m.month} className="group relative flex h-full flex-1 items-end" title={`${mon(m.month)}: ${money(m.amount)}`}>
            <div className="w-full rounded-t-[4px] bg-[#10B981] transition group-hover:bg-[#047857]" style={{ height: `${Math.max((m.amount / max) * 100, m.amount > 0 ? 2 : 0)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-ink-faint">
        <span>{mon(h.months[0].month)}</span>
        <span>{mon(last.month)}</span>
      </div>
      <table className="sr-only">
        <tbody>
          {h.months.map((m) => (
            <tr key={m.month}>
              <td>{mon(m.month)}</td>
              <td>{money(m.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
