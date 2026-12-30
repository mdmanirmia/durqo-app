"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { GX_POPUP_MESSAGE } from "@/lib/google-extra-connect";
import { chooseGscSite, disconnectGsc, getGscState, refreshGsc, type GscState } from "@/app/dashboard/seller/listings/gsc-actions";

// 28 Dec 2026 (owner): Connect Google Search Console, in the Add New Business
// form and on the listing's "Get verified" card. Google opens in a small
// window; the last 12 months of clicks and impressions are read and traffic is
// verified automatically when the site is the listing's website.
export default function GscConnectInForm({
  draftId,
  ensureDraft,
  onTotals,
  onConnectedChange,
  compact = false,
}: {
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  onTotals?: (t: { clicks: number; impressions: number; ctr: number | null; indexed?: number; notIndexed?: number }) => void;
  onConnectedChange?: (connected: boolean) => void;
  compact?: boolean;
}) {
  const [st, setSt] = useState<GscState | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [site, setSite] = useState("");

  const load = useCallback(
    async (id: string) => {
      const s = await getGscState(id);
      setSt(s);
      onConnectedChange?.(s.connected && s.status === "active");
      if (s.connected && s.status === "active" && s.totals) onTotals?.({
          clicks: s.totals.clicks,
          impressions: s.totals.impressions,
          ctr: s.totals.ctr,
          ...(s.totals.indexing ? { indexed: s.totals.indexing.indexed, notIndexed: s.totals.indexing.notIndexed } : {}),
        });
      return s;
    },
    [onTotals, onConnectedChange]
  );

  useEffect(() => {
    if (!draftId) return;
    const t = setTimeout(() => void load(draftId), 0);
    return () => clearTimeout(t);
  }, [draftId, load]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.data?.type !== GX_POPUP_MESSAGE || e.data?.kind !== "gsc") return;
      if (e.data.ok && draftId) {
        void load(draftId).then((s) =>
          setMsg(
            s.status === "pending_site"
              ? { ok: true, text: "Connected. Choose which Search Console site is this business." }
              : { ok: true, text: "Connected. Clicks and impressions for the last 12 months were read from Search Console." }
          )
        );
      } else if (!e.data.ok) setMsg({ ok: false, text: e.data.error || "Search Console wasn't connected. Please try again." });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [draftId, load]);

  async function connect() {
    setMsg(null);
    const w = window.open("about:blank", "durqo-gsc", "width=520,height=680");
    setBusy(true);
    try {
      const id = draftId ?? (await ensureDraft());
      if (!id) {
        w?.close();
        return;
      }
      const url = `/api/google-extra/connect?kind=gsc&listingId=${id}&popup=1`;
      if (w) w.location.assign(url);
      else window.open(url, "durqo-gsc");
    } finally {
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    if (!draftId) return;
    setBusy(true);
    const r = await fn();
    await load(draftId);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error ?? "Something went wrong." });
  }

  const connected = !!draftId && !!st?.connected;
  const t = st?.totals;
  return (
    <div className={compact ? "rounded-xl border border-rule bg-paper p-4" : "mb-5 rounded-xl border-2 border-brand-strong bg-brand-soft/30 p-4"}>
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <Search size={15} aria-hidden /> Connect Google Search Console
        {!compact && <span className="rounded-full bg-brand-strong px-2 py-0.5 text-[11px] font-bold text-white">Strongest</span>}
      </p>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        Sign in with the Google account that has this website in Search Console. Read-only: Durqo can only read clicks and impressions. Traffic is then
        verified automatically and kept up to date. If Google shows you as a verified owner of the site, business ownership is verified
        automatically too.
      </p>
      {connected ? (
        <>
          {st?.status === "pending_site" ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select value={site} onChange={(e) => setSite(e.target.value)} className="rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm">
                <option value="">Choose the site…</option>
                {st.sites.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/^sc-domain:/, "")}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !site}
                onClick={() => act(() => chooseGscSite(draftId!, site), "Done. Clicks and impressions for the last 12 months were read.")}
                className="rounded-md bg-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                Use this site
              </button>
            </div>
          ) : st?.status === "error" ? (
            <p className="mt-3 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger">Needs attention: {st.error ?? "couldn't read Search Console"}</p>
          ) : (
            <p className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-paper px-3 py-2 text-[13px] font-semibold text-brand-strong">
              <Check size={15} aria-hidden /> Connected: {st?.siteUrl?.replace(/^sc-domain:/, "")}
              {t && (
                <span className="font-normal text-ink-soft">
                  · {t.clicks.toLocaleString("en-US")} clicks · {t.impressions.toLocaleString("en-US")} impressions (last 12 months)
                  {t.indexing ? ` · ${t.indexing.indexed} of ${t.indexing.checked} sitemap pages indexed` : ""}
                </span>
              )}
            </p>
          )}
          {st?.status === "active" && st.siteMatches === false && (
            <p className="mt-2 text-xs text-danger">This Search Console site isn&rsquo;t the website in your listing, so traffic can&rsquo;t be verified from it.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => act(() => refreshGsc(draftId!), "Numbers refreshed.")} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              Refresh numbers
            </button>
            <button type="button" disabled={busy} onClick={connect} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              {st?.status === "error" ? "Connect again" : "Use another Google account"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await disconnectGsc(draftId!);
                setSt(null);
                onConnectedChange?.(false);
                setBusy(false);
                setMsg(null);
              }}
              className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-danger hover:text-danger"
            >
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={connect} className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
          <Search size={15} aria-hidden /> {busy ? "Opening Google…" : "Connect Search Console"}
        </button>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      {!connected && !compact && <p className="mt-3 text-xs font-semibold text-ink-soft">Can&rsquo;t connect? Enter the numbers and upload screenshots below, as before.</p>}
    </div>
  );
}
