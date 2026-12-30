"use client";

import { useState } from "react";
import { Inbox } from "lucide-react";
import { useRouter } from "next/navigation";
import { openOwnershipDoc, refreshYouTube } from "@/app/dashboard/admin/verification-actions";
import { unwrapAction } from "@/lib/action-result";
import { DOC_TYPE_LABEL, type OwnershipDocType } from "@/lib/ownership-docs";
import { CHECK_LABELS, type CheckType } from "@/lib/verification";

// 28 Dec 2026 (owner: "ownership verification je documents submit kora
// hoiche kono doc pelam nah ... admin full check kore thik koro"): one place,
// always open, listing everything the seller sent for each check: from the
// Add New Business form or later. Recording a check still happens below.

export type SellerEvidence = {
  docs: { id: string; name: string; doc_type: string; status: string; note: string | null; created_at: string }[];
  videos: { id: string; video_url: string; checks: string[]; status: string; created_at: string }[];
  liveCalls: { checks: string[]; when: string; at: string }[];
  ga: { status: string; property: string | null; error?: string | null } | null;
  /** 30 Dec 2026: how the current traffic check was done, if traffic is verified. */
  trafficVia?: string | null;
  yt: { status: string; channel: string | null; handle: string | null; matches: boolean; views: number | null; revenueMonths: number; monetary: boolean } | null;
  /** 28 Dec 2026: Google Search Console connected by the seller. */
  gsc?: { status: string; site: string | null; owner: boolean; matches: boolean; clicks: number | null; impressions: number | null; error: string | null } | null;
  income: { provider: string; status: string; months: number }[];
  gaAccessTicked: boolean;
  gscAccessTicked: boolean;
  proofCounts: { revenue: number; revenueWithMonth: number; ga: number; gsc: number };
  loomWalkthrough: string | null;
};

const date = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function Row({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-[13px] leading-5 text-ink">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-400"}`} aria-hidden />
      <span>{children}</span>
    </li>
  );
}

function Calls({ list }: { list: SellerEvidence["liveCalls"] }) {
  return (
    <>
      {list.map((c, i) => (
        <Row key={i}>
          Live call asked on {date(c.at)}
          {c.when ? <span className="text-ink-soft"> · times that suit: {c.when}</span> : null}. Reply to the seller to set a time.
        </Row>
      ))}
    </>
  );
}

function Videos({ list }: { list: SellerEvidence["videos"] }) {
  return (
    <>
      {list.map((v) => (
        <Row key={v.id} ok={v.status === "accepted"}>
          Loom recording ({v.status}) ·{" "}
          <a href={v.video_url} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-hover underline">
            Watch
          </a>
        </Row>
      ))}
    </>
  );
}

export default function SellerEvidencePanel({ listingId, e }: { listingId: string; e: SellerEvidence }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const for_ = (t: CheckType) => ({
    videos: e.videos.filter((v) => v.checks.includes(t) && v.status !== "rejected"),
    calls: e.liveCalls.filter((c) => c.checks.includes(t)),
  });
  const own = for_("ownership");
  const rev = for_("revenue");
  const tra = for_("traffic");
  const nothing = (l: number) => (l === 0 ? <li className="text-[13px] text-ink-faint">Nothing sent yet.</li> : null);

  const ownItems =
    (e.yt ? 1 : 0) + (e.ga ? 1 : 0) + (e.gsc ? 1 : 0) + (e.gscAccessTicked ? 1 : 0) + e.docs.length + own.videos.length + own.calls.length;
  const revItems =
    e.proofCounts.revenue + e.income.length + (e.yt?.revenueMonths ? 1 : 0) + rev.videos.length + rev.calls.length + (e.loomWalkthrough ? 1 : 0);
  const traItems = (e.ga ? 1 : 0) + (e.yt ? 1 : 0) + (e.gsc ? 1 : 0) + e.proofCounts.ga + e.proofCounts.gsc + tra.videos.length + tra.calls.length;

  return (
    <div className="border-t border-rule bg-paper px-5 py-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Inbox size={15} aria-hidden /> What the seller sent
      </p>
      <p className="mt-0.5 text-xs text-ink-faint">Everything for each check in one place. Open it, then record the check below.</p>
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-rule bg-paper-raised p-3">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-ink-soft">{CHECK_LABELS.ownership}</p>
          <ul className="mt-2 space-y-1.5">
            {e.yt && (
              <Row ok={e.yt.status === "active" && e.yt.matches}>
                YouTube connected: <b>{e.yt.channel ?? "channel"}</b>
                {e.yt.handle ? ` (${e.yt.handle})` : ""}.{" "}
                {e.yt.matches ? "Matches the listing's channel URL." : <span className="font-semibold text-danger">Doesn&rsquo;t match the listing&rsquo;s channel URL: check it.</span>}{" "}
                Record with &ldquo;YouTube Analytics (connected by the seller)&rdquo;.{" "}
                <button
                  type="button"
                  disabled={busy}
                  className="font-semibold text-brand-hover underline disabled:opacity-60"
                  onClick={async () => {
                    setErr("");
                    setBusy(true);
                    try {
                      unwrapAction(await refreshYouTube(listingId));
                      router.refresh();
                    } catch (x) {
                      setErr(x instanceof Error ? x.message : "Couldn't read YouTube.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Reading YouTube…" : "Read YouTube again"}
                </button>
              </Row>
            )}
            {e.ga && (
              <Row ok={e.ga.status === "active"}>
                Google Analytics connected ({e.ga.status}){e.ga.property ? `: ${e.ga.property}` : ""}.
              </Row>
            )}
            {e.gsc && (
              <Row ok={e.gsc.status === "active" && e.gsc.owner && e.gsc.matches}>
                Search Console connected ({e.gsc.status}){e.gsc.site ? `: ${e.gsc.site.replace(/^sc-domain:/, "")}` : ""}.{" "}
                {e.gsc.owner ? "Seller is a verified owner of the site." : <span className="font-semibold text-danger">Seller is not an owner of the site in Search Console.</span>}{" "}
                {e.gsc.matches ? "Matches the listing's website." : <span className="font-semibold text-danger">Doesn&rsquo;t match the listing&rsquo;s website.</span>}{" "}
                Record with &ldquo;Google Search Console (connected by the seller)&rdquo;.
              </Row>
            )}
            {e.gscAccessTicked && <Row>Seller ticked: added support@durqo.com to Search Console. Check it there.</Row>}
            {e.docs.map((d) => (
              <Row key={d.id} ok={d.status === "accepted"}>
                Document: <b>{DOC_TYPE_LABEL[d.doc_type as OwnershipDocType] ?? d.doc_type}</b> · {d.name} · {d.status} · {date(d.created_at)}{" "}
                <button
                  type="button"
                  className="font-semibold text-brand-hover underline"
                  onClick={async () => {
                    setErr("");
                    try {
                      window.open(unwrapAction(await openOwnershipDoc(listingId, d.id)), "_blank", "noopener");
                    } catch (x) {
                      setErr(x instanceof Error ? x.message : "Couldn't open it.");
                    }
                  }}
                >
                  Open
                </button>
                {d.note ? <span className="block text-ink-soft">Seller: {d.note}</span> : null}
              </Row>
            ))}
            <Videos list={own.videos} />
            <Calls list={own.calls} />
            {nothing(ownItems)}
          </ul>
        </div>

        <div className="rounded-xl border border-rule bg-paper-raised p-3">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-ink-soft">{CHECK_LABELS.revenue}</p>
          <ul className="mt-2 space-y-1.5">
            {e.proofCounts.revenue > 0 && (
              <Row>
                {e.proofCounts.revenue} Proof of Revenue image{e.proofCounts.revenue === 1 ? "" : "s"}
                {e.proofCounts.revenueWithMonth ? ` (${e.proofCounts.revenueWithMonth} tagged to a month)` : ""}: see Proof of Revenue in the form below.
              </Row>
            )}
            {e.income.map((c) => (
              <Row key={c.provider} ok={c.status === "active"}>
                {c.provider === "stripe" ? "Stripe" : "WooCommerce"} connected ({c.status}) · {c.months} months read.
              </Row>
            ))}
            {e.yt && (
              <Row ok={e.yt.revenueMonths > 0}>
                YouTube revenue:{" "}
                {e.yt.revenueMonths
                  ? `${e.yt.revenueMonths} months read from YouTube Analytics.`
                  : e.yt.monetary
                    ? "allowed, but YouTube reported none (not monetized or no earnings)."
                    : "the seller didn't share revenue."}
              </Row>
            )}
            {e.loomWalkthrough && (
              <Row>
                Loom walkthrough of income ·{" "}
                <a href={e.loomWalkthrough} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-hover underline">
                  Watch
                </a>
              </Row>
            )}
            <Videos list={rev.videos} />
            <Calls list={rev.calls} />
            {nothing(revItems)}
          </ul>
        </div>

        <div className="rounded-xl border border-rule bg-paper-raised p-3">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-ink-soft">{CHECK_LABELS.traffic}</p>
          <ul className="mt-2 space-y-1.5">
            {e.yt && (
              <Row ok={e.yt.status === "active"}>
                YouTube views, last 12 months: {e.yt.views !== null ? e.yt.views.toLocaleString("en-US") : "not read yet"} (verified automatically).
              </Row>
            )}
            {e.ga && (
              <Row ok={e.ga.status === "active"}>
                {e.ga.status === "active"
                  ? e.trafficVia === "ga4_connected"
                    ? "Google Analytics connected: traffic verified from it."
                    : "Google Analytics connected: traffic is verified from it at the next daily read."
                  : `Google Analytics connection stopped${e.ga.error ? ` (${e.ga.error})` : ""}. Ask the seller to connect again.`}
              </Row>
            )}
            {e.gsc && (
              <Row ok={e.gsc.status === "active" && e.gsc.matches}>
                Search Console, last 12 months:{" "}
                {e.gsc.clicks !== null ? `${e.gsc.clicks.toLocaleString("en-US")} clicks, ${(e.gsc.impressions ?? 0).toLocaleString("en-US")} impressions` : "not read yet"}
                {e.gsc.status !== "active"
                  ? e.gsc.error ? ` · ${e.gsc.error}` : "."
                  : e.trafficVia === "gsc_connected"
                    ? " (traffic verified from it)."
                    : e.gsc.matches
                      ? " · Not verified yet: record it below with \"Search Console (connected by the seller)\", or it verifies when the seller saves the listing or at the next daily read."
                      : " · The site doesn't match the listing's website, so it isn't verified automatically."}
              </Row>
            )}
            {e.proofCounts.ga > 0 && (
              <Row>
                {e.proofCounts.ga} Google Analytics screenshot{e.proofCounts.ga === 1 ? "" : "s"}
                {e.gaAccessTicked ? " · seller ticked support@durqo.com added as Viewer" : " · Viewer access not ticked"}.
              </Row>
            )}
            {e.proofCounts.gsc > 0 && (
              <Row>
                {e.proofCounts.gsc} Search Console screenshot{e.proofCounts.gsc === 1 ? "" : "s"}
                {e.gscAccessTicked ? " · seller ticked support@durqo.com added" : " · access not ticked"}.
              </Row>
            )}
            <Videos list={tra.videos} />
            <Calls list={tra.calls} />
            {nothing(traItems)}
          </ul>
        </div>
      </div>
    </div>
  );
}
