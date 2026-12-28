"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Check } from "lucide-react";
import { GA_POPUP_MESSAGE } from "@/components/listings/form/GaPopupDone";

export type GaFormTotals = { totalUsers: number; newUsers: number; pageViews: number; avgEngagementSeconds: number };

// 28 Dec 2026 (owner: "form er vitorei rakha"): Connect Google Analytics
// inside the Add New Business form. Google opens in a small window so the
// form keeps everything typed and every picked file; when it closes, the
// last-12-months numbers are filled in.
export default function GaConnectInForm({
  draftId,
  ensureDraft,
  onTotals,
  onConnectedChange,
}: {
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  onTotals: (t: GaFormTotals) => void;
  onConnectedChange: (connected: boolean) => void;
}) {
  const [state, setState] = useState<{ connected: boolean; property: string | null }>({ connected: false, property: null });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/google-analytics/form-totals?listingId=${id}`);
      const body = await res.json().catch(() => ({}));
      const connected = !!body.connected;
      setState({ connected, property: body.property ?? null });
      onConnectedChange(connected);
      if (connected && body.totals) {
        onTotals(body.totals);
        setMsg({ ok: true, text: "Connected. The numbers below were filled in from Google Analytics (last 12 months)." });
      } else if (connected) {
        setMsg({ ok: true, text: "Connected. The numbers couldn't be read just now; enter them below or try Refresh." });
      }
    },
    [onTotals, onConnectedChange]
  );

  // A resumed draft may already have Google Analytics connected.
  useEffect(() => {
    if (!draftId) return;
    const t = setTimeout(() => void load(draftId), 0);
    return () => clearTimeout(t);
  }, [draftId, load]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.data?.type !== GA_POPUP_MESSAGE) return;
      if (e.data.ok && draftId) void load(draftId);
      else if (!e.data.ok) setMsg({ ok: false, text: e.data.error || "Google Analytics wasn't connected. Please try again." });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [draftId, load]);

  async function connect() {
    setMsg(null);
    // Open the window first (inside the click) so browsers don't block it.
    const w = window.open("about:blank", "durqo-ga", "width=520,height=680");
    setBusy(true);
    try {
      const id = draftId ?? (await ensureDraft());
      if (!id) {
        w?.close();
        return;
      }
      const url = `/api/google-analytics/connect?listingId=${id}&popup=1`;
      if (w) w.location.assign(url);
      else window.open(url, "durqo-ga");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!draftId) return;
    setBusy(true);
    await fetch("/api/google-analytics/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId: draftId }),
    }).catch(() => null);
    setBusy(false);
    setState({ connected: false, property: null });
    onConnectedChange(false);
    setMsg(null);
  }

  const shown = draftId ? state : { connected: false, property: null };
  return (
    <div className="mb-5 rounded-xl border-2 border-brand-strong bg-brand-soft/30 p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <BarChart3 size={15} aria-hidden /> Connect Google Analytics
        <span className="rounded-full bg-brand-strong px-2 py-0.5 text-[11px] font-bold text-white">Strongest</span>
      </p>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        Connect right here in the form. Google opens in a small window; everything you typed and every file you picked stays. Traffic is then verified
        automatically. Read-only: Durqo can only read the numbers.
      </p>
      {shown.connected ? (
        <>
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-paper px-3 py-2 text-[13px] font-semibold text-brand-strong">
            <Check size={15} aria-hidden /> Connected{shown.property ? `: GA4 property “${shown.property}”` : ""}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => draftId && load(draftId)} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              Refresh numbers
            </button>
            <button type="button" disabled={busy} onClick={connect} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong">
              Change property
            </button>
            <button type="button" disabled={busy} onClick={disconnect} className="rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-danger hover:text-danger">
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={connect} className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
          <BarChart3 size={15} aria-hidden /> {busy ? "Opening Google…" : "Connect Google Analytics"}
        </button>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      {!shown.connected && <p className="mt-3 text-xs font-semibold text-ink-soft">Can&rsquo;t connect? Enter the numbers and upload screenshots below, as before.</p>}
    </div>
  );
}
