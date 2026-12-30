import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CircleDashed, Clock, FileCheck2, KeyRound, Link2, Lock, MinusCircle, ShieldCheck, TrendingUp } from "lucide-react";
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

const PROVIDER: Record<string, string> = { stripe: "Stripe", woocommerce: "WooCommerce", adsense: "Google AdSense", admob: "AdMob" };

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
    ...(p.gsc ? [{ label: "Google Search Console", connectedAt: p.gsc.connectedAt }] : []),
    ...(p.yt ? [{ label: "YouTube", connectedAt: p.yt.connectedAt }] : []),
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

  // 30 Dec 2026 (owner: "more premium"): one row per check, with its state worked out once.
  const rows = ACTIVE_CHECKS.map((t) => {
    const c = p.verification?.checks[t];
    const raw = current[t];
    const checked = c?.state === "verified";
    const expired = c?.state === "expired";
    // 26 Dec 2026 (owner): a business with no revenue or no traffic has nothing to check there.
    const noRevenue = t === "revenue" && !checked && (p.listing.revenueStatus === "pre_revenue" || (p.listing.revenueStatus !== "revenue" && !p.verification?.reportsIncome));
    const noTraffic = t === "traffic" && !checked && !p.verification?.reportsTraffic;
    const meta = checked
      ? [
          c?.verifiedAt ? `Checked ${dateLabel(c.verifiedAt)}` : c?.sourceKind === "connected_source" ? "Kept up to date by the connection" : "",
          periodLabel(c?.periodStart, c?.periodEnd) ? `Covers ${periodLabel(c?.periodStart, c?.periodEnd)}` : "",
        ].filter(Boolean)
      : [];
    const text = checked
      ? (c?.summary ?? raw?.public_summary ?? "")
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
    const tone: "ok" | "na" | "open" = checked ? "ok" : noRevenue || noTraffic ? "na" : "open";
    const pill = checked
      ? "Verified"
      : noRevenue
        ? p.listing.revenueStatus === "pre_revenue" ? "Pre-revenue" : "No revenue"
        : noTraffic
          ? "No traffic"
          : expired ? "Expired" : t === "ownership" ? "Not checked" : "Not verified";
    return { t, label: CHECK_LABELS[t], method: checked ? (c?.methodLabel ?? "") : "", meta, text, tone, pill };
  });
  const needed = rows.filter((r) => r.tone !== "na");
  const done = needed.filter((r) => r.tone === "ok").length;
  const allDone = needed.length > 0 && done === needed.length;
  const sources = [
    ...(p.ga ? [{ name: "Google Analytics", what: "Traffic", ...p.ga }] : []),
    ...(p.gsc ? [{ name: "Google Search Console", what: "Search traffic", ...p.gsc }] : []),
    ...(p.yt ? [{ name: "YouTube", what: "Channel and views", ...p.yt }] : []),
    ...p.income.map((i) => ({ name: PROVIDER[i.provider] ?? i.provider, what: "Income", ...i })),
  ];
  const sourceState = (st: string) =>
    st === "active" ? { text: "Connected", ok: true } : st === "ended" ? { text: "Ended at the sale", ok: false } : st === "disconnected" ? { text: "Ended", ok: false } : { text: "Needs reconnecting", ok: false };

  return (
    <main className="dash-bg min-h-screen">
      <section className="relative overflow-hidden bg-[radial-gradient(50%_80%_at_50%_0%,rgba(16,185,129,0.26),transparent_65%),linear-gradient(170deg,#0B1324,#0E1A30)] px-4 pb-28 pt-12 text-center text-white md:pt-16">
        <div className="mx-auto max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-200 ring-1 ring-white/15">
            <FileCheck2 size={13} /> Business Passport
          </p>
          <h1 className="mx-auto mt-5 max-w-3xl text-balance text-3xl font-bold leading-tight tracking-tight md:text-[2.75rem]">{p.listing.title}</h1>
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-white/85 ring-1 ring-white/10">{category}</span>
            <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-white/85 ring-1 ring-white/10">Listed {dateLabel(p.listing.createdAt)}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-white/85 ring-1 ring-white/10">
              <span className={`h-1.5 w-1.5 rounded-full ${p.listing.status === "published" ? "bg-emerald-400" : "bg-white/50"}`} /> {statusText}
            </span>
            {changedHands && <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-white/85 ring-1 ring-white/10">Owner {p.owners[p.owners.length - 1].no} now</span>}
          </div>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-6 text-white/70">
            What Durqo checked about this business, how and when, plus a dated timeline. Built only from Durqo&rsquo;s own records.
          </p>

          <div className="mx-auto mt-7 max-w-2xl rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/15 backdrop-blur sm:p-5">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${allDone ? "bg-emerald-500 text-white" : "bg-white/10 text-emerald-200"}`}>
                <ShieldCheck size={20} />
              </span>
              <p className="text-lg font-bold">{allDone ? "Verified listing" : `${done} of ${needed.length} checks done`}</p>
            </div>
            <div className="mx-auto mt-3 h-1.5 max-w-md overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${needed.length ? Math.round((done / needed.length) * 100) : 0}%` }} />
            </div>
            <ul className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
              {rows.map((r) => (
                <li key={r.t} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ring-1 ${r.tone === "ok" ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30" : "bg-white/[0.05] text-white/70 ring-white/10"}`}>
                  {r.tone === "ok" ? <BadgeCheck size={13} /> : r.tone === "na" ? <MinusCircle size={13} /> : <CircleDashed size={13} />}
                  <span className="font-semibold">{r.label}</span>
                  <span className="opacity-80">· {r.pill}</span>
                </li>
              ))}
              <li className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ring-1 ${p.sellerIdVerified ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30" : "bg-white/[0.05] text-white/70 ring-white/10"}`}>
                <ShieldCheck size={13} />
                <span className="font-semibold">Seller identity</span>
                <span className="opacity-80">· {p.sellerIdVerified ? "Verified" : "Not yet"}</span>
              </li>
            </ul>
          </div>

          {p.listing.slug && p.listing.status === "published" && (
            <Link href={`/listing/${p.listing.slug}`} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1324] shadow-sm transition hover:bg-emerald-50">
              View the listing <ArrowRight size={15} />
            </Link>
          )}
        </div>
      </section>

      <div className="relative mx-auto -mt-16 max-w-5xl space-y-6 px-4 pb-14">
        <Card icon={<BadgeCheck size={18} />} title="What Durqo checked" sub="Each check shows how it was done, when, and the months its numbers cover.">
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.t} className={`rounded-xl border p-4 sm:p-5 ${r.tone === "ok" ? "border-brand/25 bg-brand-soft/30" : "border-rule bg-paper-raised"}`}>
                <div className="flex items-start gap-3.5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${r.tone === "ok" ? "bg-brand text-white" : "bg-paper-sunk text-ink-faint"}`}>
                    {r.tone === "ok" ? <BadgeCheck size={17} /> : r.tone === "na" ? <MinusCircle size={17} /> : <CircleDashed size={17} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] font-bold text-ink">{r.label}</p>
                      <Pill tone={r.tone}>{r.pill}</Pill>
                    </div>
                    {(r.method || r.meta.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                        {r.method && <span className="rounded-md bg-ink/[0.06] px-2 py-1 font-semibold text-ink">{r.method}</span>}
                        {r.meta.map((m) => (
                          <span key={m} className="inline-flex items-center gap-1 rounded-md bg-paper-sunk px-2 py-1 text-ink-soft">
                            <Clock size={11} /> {m}
                          </span>
                        ))}
                      </div>
                    )}
                    {r.text && <p className="mt-2 text-justify text-[13.5px] leading-6 text-ink-soft">{r.text}</p>}
                  </div>
                </div>
              </li>
            ))}
            <li className={`rounded-xl border p-4 sm:p-5 ${p.sellerIdVerified ? "border-brand/25 bg-brand-soft/30" : "border-rule bg-paper-raised"}`}>
              <div className="flex items-start gap-3.5">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${p.sellerIdVerified ? "bg-brand text-white" : "bg-paper-sunk text-ink-faint"}`}>
                  <ShieldCheck size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[15px] font-bold text-ink">{changedHands ? "Seller identity at the last sale" : "Seller identity"}</p>
                    <Pill tone={p.sellerIdVerified ? "ok" : "open"}>{p.sellerIdVerified ? "Verified" : "Not yet"}</Pill>
                  </div>
                  <p className="mt-2 text-justify text-[13.5px] leading-6 text-ink-soft">
                    {p.sellerIdVerified ? "Government ID reviewed by Durqo." : "Not verified yet. Durqo checks it before any payout and before a deal starts."}
                  </p>
                </div>
              </div>
            </li>
          </ul>
        </Card>

        <Card icon={<Link2 size={18} />} title="Connected to Durqo" sub="Read-only connections. Their numbers are read straight from the source and updated every day.">
          {sources.length === 0 ? (
            <p className="rounded-xl border border-dashed border-rule-strong px-4 py-5 text-center text-sm text-ink-soft">No accounts connected yet.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {sources.map((x) => {
                const st = sourceState(x.status);
                return (
                  <li key={x.name} className="rounded-xl border border-rule bg-paper-raised p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-ink">{x.name}</p>
                      <Pill tone={st.ok ? "ok" : "open"}>{st.text}</Pill>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">{x.what}</p>
                    <p className="mt-2 text-xs text-ink-faint">
                      {x.connectedAt ? `Connected ${dateLabel(x.connectedAt)}` : ""}
                      {x.lastSyncedAt ? `${x.connectedAt ? " · " : ""}last read ${dateLabel(x.lastSyncedAt)}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {p.incomeHistory.length > 0 && (
          <Card icon={<TrendingUp size={18} />} title="Income read from connected accounts" sub="Monthly totals Durqo read directly from the business's own accounts, not typed by the seller.">
            {p.incomeHistory.map((h) => (
              <IncomeChart key={h.currency} h={h} />
            ))}
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          <Card icon={<KeyRound size={18} />} title="Owners on Durqo" sub="Shown by number only. No owner's name or personal details are ever on the Passport.">
            <ol className="space-y-2.5">
              {p.owners.map((o) => (
                <li key={o.no} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rule bg-paper-raised px-4 py-3 text-sm">
                  <span className="flex items-center gap-3">
                    <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${o.until ? "bg-paper-sunk text-ink-soft" : "bg-brand text-white"}`}>{o.no}</span>
                    <span>
                      <b className="text-ink">Owner {o.no}</b>
                      <span className="block text-xs text-ink-soft">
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
                    <Pill tone="ok">Current owner</Pill>
                  ) : null}
                </li>
              ))}
            </ol>
          </Card>

          <Card icon={<Clock size={18} />} title="Timeline" sub="Every check, connection and sale, newest first.">
            <ol className="relative space-y-4 before:absolute before:bottom-1 before:left-[7px] before:top-1 before:w-px before:bg-rule">
              {timeline.map((e, i) => (
                <li key={i} className="relative pl-7">
                  <span className={`absolute left-0 top-1 h-[15px] w-[15px] rounded-full border-[3px] border-paper-raised ${e.kind === "sale" ? "bg-gold" : e.kind === "check" ? "bg-brand" : e.kind === "connection" ? "bg-sky-500" : "bg-ink-faint"} ring-1 ring-rule`} />
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">{dateLabel(e.at)}</p>
                  <p className="text-sm font-semibold text-ink">
                    {e.text}
                    {e.kind === "sale" && p.certificateCode && (
                      <Link href={`/verify/${p.certificateCode}`} className="ml-2 text-xs font-semibold text-brand-strong hover:underline">
                        Certificate {p.certificateCode}
                      </Link>
                    )}
                  </p>
                  {e.detail && <p className="text-xs leading-5 text-ink-soft">{e.detail}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-rule bg-paper-raised px-5 py-4 text-xs leading-5 text-ink-soft">
          <Lock size={15} className="mt-0.5 shrink-0 text-ink-faint" />
          <p className="text-justify">
            Built only from Durqo&rsquo;s own records: checks Durqo made, accounts connected to Durqo and sales completed on Durqo. A check
            covers what was seen at that time; numbers can change after it. Every Business Passport on Durqo is public; only Durqo can hide one.
          </p>
        </div>
        {p.viewerIsOwner && changedHands && <PassportSettings listingId={p.listing.id} slug={p.listing.slug} initial={p.visibility} />}
        {p.viewerIsOwner && !changedHands && (
          <p className="text-center text-xs text-ink-soft">
            Who can see this: <b className="text-ink">{VISIBILITY_LABEL[p.visibility]}</b>
          </p>
        )}
      </div>
    </main>
  );
}

function Card({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-rule bg-paper-raised p-5 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_16px_36px_-22px_rgba(15,23,42,0.30)] sm:p-7">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">{icon}</span>
        <div>
          <h2 className="text-lg font-bold leading-7 text-ink">{title}</h2>
          {sub && <p className="text-[13px] leading-5 text-ink-soft">{sub}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Pill({ tone, children }: { tone: "ok" | "na" | "open"; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
        tone === "ok" ? "bg-brand text-white" : tone === "na" ? "bg-paper-sunk text-ink-soft" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
      }`}
    >
      {children}
    </span>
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
    <div className="mt-3 rounded-xl border border-rule bg-paper-raised p-4">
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
