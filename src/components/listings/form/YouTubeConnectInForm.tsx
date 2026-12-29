"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, PlayCircle } from "lucide-react";
import { YT_POPUP_MESSAGE } from "@/components/listings/form/GaPopupDone";

export type YtFormState = {
  connected: boolean;
  status?: string;
  error?: string | null;
  channel?: string | null;
  handle?: string | null;
  matches?: boolean | null;
  monetary?: boolean;
  totals?: {
    views: number;
    minutesWatched: number;
    subscribersGained: number;
    subscribersLost: number;
    revenueByMonth: Record<string, number> | null;
    revenueError?: string | null;
    from: string;
    to: string;
    topVideos?: { videoUrl: string; title: string; views: number | null; likes: number | null; duration: string; publishedOn: string }[];
    channel?: {
      id: string;
      title: string;
      handle: string | null;
      subscribers?: number | null;
      totalViews?: number | null;
      totalVideos?: number | null;
      publishedOn?: string | null;
      avatarUrl?: string | null;
    };
  } | null;
};

// 28 Dec 2026 (owner: "You tube er khete ... GA er moto kore connect"):
// Connect YouTube inside the Add New Business form. Google opens in a small
// window; the form keeps everything. Connecting proves the seller controls
// the channel (an admin confirms it's the listing's channel), verifies views
// automatically and, for monetized channels when the seller allows it,
// fills Proof of Revenue from YouTube's estimated revenue.
export default function YouTubeConnectInForm({
  draftId,
  ensureDraft,
  monthKeys,
  onState,
}: {
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  /** The form's Proof of Revenue months, "YYYY-MM-01". */
  monthKeys: string[];
  /** Connection state, plus a revenue value per form month (null = leave as typed). */
  onState: (s: YtFormState, monthValues: (string | null)[]) => void;
}) {
  const [state, setState] = useState<YtFormState>({ connected: false });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // A string key, so a new array with the same months doesn't reload.
  const monthKeysKey = monthKeys.join(",");
  const load = useCallback(
    async (id: string, refresh = false) => {
      const keys = monthKeysKey ? monthKeysKey.split(",") : [];
      const res = await fetch(`/api/youtube/form-totals?listingId=${id}${refresh ? "&refresh=1" : ""}`);
      const body = (await res.json().catch(() => ({ connected: false }))) as YtFormState;
      setState(body);
      const rev = body.totals?.revenueByMonth ?? null;
      // 28 Dec 2026: when YouTube reports revenue, every one of the 12 months is
      // filled (a month with nothing reported is $0), to the cent.
      onState(body, keys.map((k) => (rev ? String(Math.round((rev[k.slice(0, 7)] ?? 0) * 100) / 100) : null)));
      if (body.connected && body.status === "error") setMsg({ ok: false, text: body.error ?? "YouTube couldn't be read. Try Refresh or reconnect." });
      else if (body.connected) setMsg(null);
    },
    [onState, monthKeysKey]
  );

  useEffect(() => {
    if (!draftId) return;
    const t = setTimeout(() => void load(draftId), 0);
    return () => clearTimeout(t);
  }, [draftId, load]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.data?.type !== YT_POPUP_MESSAGE) return;
      if (e.data.ok && draftId) void load(draftId);
      else if (!e.data.ok) setMsg({ ok: false, text: e.data.error || "YouTube wasn't connected. Please try again." });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [draftId, load]);

  async function connect() {
    setMsg(null);
    const w = window.open("about:blank", "durqo-yt", "width=520,height=700");
    setBusy(true);
    try {
      const id = draftId ?? (await ensureDraft());
      if (!id) {
        w?.close();
        return;
      }
      const url = `/api/youtube/connect?listingId=${id}&popup=1`;
      if (w) w.location.assign(url);
      else window.open(url, "durqo-yt");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!draftId) return;
    setBusy(true);
    await fetch("/api/youtube/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: draftId }) }).catch(() => null);
    setBusy(false);
    const off = { connected: false };
    setState(off);
    onState(off, monthKeys.map(() => null));
  }

  const shown = draftId ? state : { connected: false };
  const t = shown.totals;
  return (
    <div className="rounded-xl border-2 border-brand-strong bg-brand-soft/30 p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <PlayCircle size={15} aria-hidden /> Connect YouTube
        <span className="rounded-full bg-brand-strong px-2 py-0.5 text-[11px] font-bold text-white">Strongest</span>
      </p>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        Sign in with the Google account that owns the channel. Read-only: Durqo can only read the channel and its analytics, never change or post
        anything. One connection proves the channel is yours, verifies views automatically and, if the channel is monetized and you allow it, reads
        your monthly revenue.
      </p>
      {shown.connected ? (
        <>
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-paper px-3 py-2 text-[13px] font-semibold text-brand-strong">
            <Check size={15} aria-hidden /> Connected{shown.channel ? `: ${shown.channel}` : ""}
            {shown.handle ? ` (${shown.handle})` : ""}
          </p>
          {shown.matches === false && (
            <p className="mt-2 text-xs font-semibold text-danger">This channel doesn&rsquo;t match the Channel URL above. Check the URL, or connect the right channel.</p>
          )}
          {t && (
            <p className="mt-2 text-xs leading-5 text-ink-soft">
              Last 12 months: {t.views.toLocaleString("en-US")} views, {Math.round(t.minutesWatched / 60).toLocaleString("en-US")} hours watched,{" "}
              {(t.subscribersGained - t.subscribersLost).toLocaleString("en-US")} net new subscribers.{" "}
              {t.revenueByMonth
                ? "Monthly revenue was filled in under Proof of Revenue."
                : shown.monetary
                  ? `YouTube didn't report revenue for this channel${t.revenueError ? ` (YouTube said: ${t.revenueError})` : ""}. This usually means the channel isn't in the YouTube Partner Program yet. Use the other options under Proof of Revenue, or leave revenue empty if the channel earns nothing.`
                  : "Revenue wasn't shared; you can verify it with the other options under Proof of Revenue."}
              {t.topVideos?.length ? " Your 5 most-viewed videos were filled in under Top Performing Videos." : ""}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => draftId && load(draftId, true)} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              Refresh
            </button>
            <button type="button" disabled={busy} onClick={connect} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              {shown.status === "error" ? "Connect again" : "Connect another channel"}
            </button>
            <button type="button" disabled={busy} onClick={disconnect} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-danger hover:text-danger">
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={connect} className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
          <PlayCircle size={15} aria-hidden /> {busy ? "Opening Google…" : "Connect YouTube"}
        </button>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      {!shown.connected && <p className="mt-3 text-xs font-semibold text-ink-soft">Can&rsquo;t connect? The other options below still work: data and screenshots, access, a Loom or a live call.</p>}
    </div>
  );
}
