import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CircleDashed, Lock, MinusCircle, ShieldCheck } from "lucide-react";
import PassportSettings from "@/components/dashboard/PassportSettings";
import type { IncomeSeries } from "@/lib/passport";
import { loadPassport } from "@/lib/passport.server";
import { buildTimeline, currentChecks } from "@/lib/passport";
import { ACTIVE_CHECKS, CHECK_LABELS, dateLabel, periodLabel } from "@/lib/verification";
import { CATEGORY_MAP } from "@/lib/categories";
import { INCOME_PROVIDER_NAME } from "@/lib/income-sources";

// Step 8 (26 Dec 2026): Business Passport (basic). What Durqo checked about
// a business, how and when, from Durqo's own records only. Private by
// default; the owner chooses who can open it (Get verified card).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Passport | Durqo", robots: { index: false, follow: false } };

function requestNow() {
  return Date.now();
}

const PROVIDER: Record<string, string> = (INCOME_PROVIDER_NAME as Record<string, string>);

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
              ? "Durqo could not verify ownership yet. The seller has not connected an account that shows they control the business, or shared enough proof, such as documents in their verified name. Ownership is still confirmed at handover in the Transfer Room, before the seller is paid."
              : t === "revenue"
                ? "Durqo could not verify the income yet. The seller has not connected an income source or shared enough proof, such as statements or screenshots for each month. The revenue shown is as reported by the seller."
                : "Durqo could not verify the traffic yet. The seller has not connected Google Analytics or Search Console, or shared enough proof of visitors. The traffic shown is as reported by the seller.";
    // 30 Dec 2026 (owner): a pre-revenue status that Durqo confirmed is a
    // verified fact, so it shows like a verified check (the listing page's
    // Verification panel already does this). "No revenue reported" was not
    // confirmed by anyone and stays neutral.
    const preRevenue = noRevenue && p.listing.revenueStatus === "pre_revenue";
    const tone: "ok" | "na" | "open" = checked || preRevenue ? "ok" : noRevenue || noTraffic ? "na" : "open";
    const pill = checked
      ? "Verified"
      : noRevenue
        ? preRevenue ? "Verified: pre-revenue" : "No revenue"
        : noTraffic
          ? "No traffic"
          : expired ? "Expired" : "Not verified";
    return { t, label: CHECK_LABELS[t], method: checked ? (c?.methodLabel ?? "") : "", meta, text, tone, pill };
  });
  // 30 Dec 2026 (owner): a Passport exists only for a listing that Durqo
  // reviewed and published, so "Listing review" is always verified here and
  // counts as one of the checks.
  const needed = rows.filter((r) => r.tone !== "na");
  const done = needed.filter((r) => r.tone === "ok").length + 1;
  const total = needed.length + 1;
  const allDone = needed.length > 0 && done === total;
  const sources = [
    ...(p.ga ? [{ name: "Google Analytics", what: "Traffic", ...p.ga }] : []),
    ...(p.gsc ? [{ name: "Google Search Console", what: "Search traffic", ...p.gsc }] : []),
    ...(p.yt ? [{ name: "YouTube", what: "Channel and views", ...p.yt }] : []),
    ...p.income.map((i) => ({ name: PROVIDER[i.provider] ?? i.provider, what: "Income", ...i })),
  ];
  const sourceState = (st: string) =>
    st === "active" ? { text: "Connected", ok: true } : st === "ended" ? { text: "Ended at the sale", ok: false } : st === "disconnected" ? { text: "Ended", ok: false } : { text: "Needs reconnecting", ok: false };

  const lastChecked = rows
    .map((r) => p.verification?.checks[r.t]?.verifiedAt)
    .filter((d): d is string => !!d)
    .sort()
    .pop();

  return (
    <main className="dash-bg min-h-screen">
      <section className="bg-[radial-gradient(45%_90%_at_50%_0%,rgba(16,185,129,0.20),transparent_70%),linear-gradient(175deg,#0B1324,#0E1A30)] px-4 pb-24 pt-12 text-center text-white md:pt-14">
        <div className="mx-auto max-w-2xl">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300/90">Business Passport</p>
          <h1 className="mt-3 text-balance text-[1.9rem] font-bold leading-tight tracking-tight md:text-[2.4rem]">{p.listing.title}</h1>
          <p className="mt-3 text-center text-sm text-white/65">
            {category} <span className="px-1.5 text-white/30">|</span> Listed {dateLabel(p.listing.createdAt)} <span className="px-1.5 text-white/30">|</span> {statusText}
            {changedHands && (
              <>
                <span className="px-1.5 text-white/30">|</span> Owner {p.owners[p.owners.length - 1].no} now
              </>
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 ${
                allDone ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30" : "bg-white/[0.06] text-white/80 ring-white/15"
              }`}
            >
              <ShieldCheck size={16} /> {allDone ? "Verified listing" : `${done} of ${total} checks verified`}
            </span>
            {p.listing.slug && p.listing.status === "published" && (
              <Link href={`/listing/${p.listing.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0B1324] transition hover:bg-emerald-50">
                View the listing <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="relative mx-auto -mt-12 max-w-3xl space-y-5 px-4 pb-14">
        <Card title="What Durqo checked" sub={lastChecked ? `Last check ${dateLabel(lastChecked)}` : "How each check was done, when, and the months it covers."}>
          <ul className="divide-y divide-rule">
            <li className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-start gap-3">
                <StatusIcon tone="ok" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-[15px] font-semibold text-ink">Listing review</p>
                    <Pill tone="ok">Verified</Pill>
                  </div>
                  <p className="mt-1 text-[13px] font-medium text-ink">Reviewed by the Durqo team</p>
                  <p className="mt-2 text-justify text-[13.5px] leading-6 text-ink-soft">
                    Durqo checked the listing&rsquo;s details for completeness, clarity and our listing rules before it went live.
                  </p>
                </div>
              </div>
            </li>
            {rows.map((r) => (
              <li key={r.t} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <StatusIcon tone={r.tone} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="text-[15px] font-semibold text-ink">{r.label}</p>
                      <Pill tone={r.tone}>{r.pill}</Pill>
                    </div>
                    {r.method && <p className="mt-1 text-[13px] font-medium text-ink">{r.method}</p>}
                    {r.meta.length > 0 && <p className="mt-0.5 text-xs text-ink-faint">{r.meta.join("  ·  ")}</p>}
                    {r.text && <p className="mt-2 text-justify text-[13.5px] leading-6 text-ink-soft">{r.text}</p>}
                  </div>
                </div>
              </li>
            ))}
            <li className="py-4 last:pb-0">
              <div className="flex items-start gap-3">
                <StatusIcon tone={p.sellerIdVerified ? "ok" : "open"} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-[15px] font-semibold text-ink">{changedHands ? "Seller identity at the last sale" : "Seller identity"}</p>
                    <Pill tone={p.sellerIdVerified ? "ok" : "open"}>{p.sellerIdVerified ? "Verified" : "Not verified"}</Pill>
                  </div>
                  {p.sellerIdVerified ? (
                    <p className="mt-2 text-[13.5px] leading-6 text-ink-soft">
                      Durqo has checked the seller&rsquo;s government ID. Their real legal name is used on the NDA and the purchase agreement.
                    </p>
                  ) : (
                    <div className="mt-2 text-[13.5px] leading-6 text-ink-soft">
                      <p>The seller has not verified their government ID with Durqo yet.</p>
                      <p className="mt-1.5 font-medium text-ink">They must do it before any deal can start, because:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        <li>the NDA and the purchase agreement are signed with their real legal name, and</li>
                        <li>Durqo does not pay a seller whose ID is not verified.</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </li>
          </ul>
        </Card>

        <Card title="Connected to Durqo" sub="Read-only. Numbers come straight from the source and update every day.">
          {sources.length === 0 ? (
            <p className="text-sm text-ink-soft">No accounts connected yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {sources.map((x) => {
                const st = sourceState(x.status);
                return (
                  <li key={x.name} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {x.name} <span className="font-normal text-ink-faint">· {x.what}</span>
                      </p>
                      <p className="text-xs text-ink-faint">
                        {x.connectedAt ? `Connected ${dateLabel(x.connectedAt)}` : ""}
                        {x.lastSyncedAt ? `${x.connectedAt ? "  ·  " : ""}Last read ${dateLabel(x.lastSyncedAt)}` : ""}
                      </p>
                    </div>
                    <Pill tone={st.ok ? "ok" : "open"}>{st.text}</Pill>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {p.incomeHistory.length > 0 && (
          <Card title="Income read from connected accounts" sub="Monthly totals read directly from the business's own accounts, not typed by the seller.">
            {p.incomeHistory.map((h) => (
              <IncomeChart key={h.currency} h={h} />
            ))}
          </Card>
        )}

        <Card title="Owners on Durqo" sub="Shown by number only. No owner's name or personal details are on the Passport.">
          <ol className="divide-y divide-rule">
            {p.owners.map((o) => (
              <li key={o.no} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0 text-sm">
                <span className="flex items-center gap-3">
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${o.until ? "bg-paper-sunk text-ink-soft" : "bg-brand-soft text-brand-strong"}`}>{o.no}</span>
                  <span>
                    <span className="font-semibold text-ink">Owner {o.no}</span>
                    <span className="block text-xs text-ink-faint">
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

        <Card title="Timeline" sub="Every check, connection and sale, newest first.">
          <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-rule">
            {timeline.map((e, i) => (
              <li key={i} className="relative grid gap-x-4 pl-6 sm:grid-cols-[110px_1fr] sm:pl-6">
                <span className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full ring-[3px] ring-paper-raised ${e.kind === "sale" ? "bg-gold" : e.kind === "check" ? "bg-brand" : "bg-ink-faint"}`} />
                <p className="text-xs text-ink-faint sm:pt-0.5">{dateLabel(e.at)}</p>
                <div>
                  <p className="text-sm font-medium text-ink">
                    {e.text}
                    {e.kind === "sale" && p.certificateCode && (
                      <Link href={`/verify/${p.certificateCode}`} className="ml-2 text-xs font-semibold text-brand-strong hover:underline">
                        Certificate {p.certificateCode}
                      </Link>
                    )}
                  </p>
                  {e.detail && <p className="text-xs leading-5 text-ink-soft">{e.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <p className="px-1 text-justify text-xs leading-5 text-ink-faint">
          <Lock size={12} className="mr-1 inline -translate-y-px" />
          Built only from Durqo&rsquo;s own records: checks Durqo made, accounts connected to Durqo and sales completed on Durqo. A check covers
          what was seen at that time; numbers can change after it. Every Business Passport on Durqo is public; only Durqo can hide one.
        </p>
        {p.viewerIsOwner && changedHands && <PassportSettings listingId={p.listing.id} slug={p.listing.slug} initial={p.visibility} />}
      </div>
    </main>
  );
}

function StatusIcon({ tone }: { tone: "ok" | "na" | "open" }) {
  return (
    <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${tone === "ok" ? "bg-brand text-white" : "bg-paper-sunk text-ink-faint"}`}>
      {tone === "ok" ? <BadgeCheck size={14} /> : tone === "na" ? <MinusCircle size={14} /> : <CircleDashed size={14} />}
    </span>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-rule bg-paper-raised px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-24px_rgba(15,23,42,0.35)] sm:px-7 sm:py-6">
      <div className="mb-4 border-b border-rule pb-3">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-ink-faint">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

function Pill({ tone, children }: { tone: "ok" | "na" | "open"; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        tone === "ok" ? "bg-brand-soft text-brand-strong" : tone === "na" ? "bg-paper-sunk text-ink-soft" : "bg-amber-50 text-amber-800"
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
