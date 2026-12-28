"use client";

import { useState, useTransition } from "react";
import { incomeSources } from "@/lib/income-sources";
import { Plug } from "lucide-react";
import { connectStripeIncome, connectWooIncome, disconnectIncome } from "@/app/dashboard/seller/listings/income-connect-actions";

// Step 13 (26 Dec 2026): income is verified best by connecting where the
// money arrives. Recommended first; recordings, screenshots and live calls
// remain for income that can't be connected (bank, bKash, Facebook sales ...).

export type SellerIncomeConn = { provider: "stripe" | "woocommerce"; status: string; error: string | null; lastSynced: string | null; months: number; currency: string | null; label: string | null };

const field = "w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none";

function Status({ c, listingId, onChanged }: { c: SellerIncomeConn; listingId: string; onChanged?: () => void }) {
  const [pending, start] = useTransition();
  return (
    <div className="mt-2 rounded-lg border border-rule bg-paper-raised px-3 py-2 text-[13px] leading-5">
      {c.status === "active" ? (
        <span className="font-semibold text-brand-strong">Connected</span>
      ) : (
        <span className="font-semibold text-danger">Needs attention: {c.error ?? "couldn't read income"}</span>
      )}
      {c.label ? ` · ${c.label}` : ""}
      {c.months ? ` · ${c.months} months of income read${c.currency ? ` (${c.currency})` : ""}` : ""}
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => { await disconnectIncome(listingId, c.provider); onChanged?.(); })}
        className="ml-2 text-xs font-semibold text-ink-soft underline hover:text-danger"
      >
        Disconnect
      </button>
    </div>
  );
}

export default function IncomeConnectSection({
  listingId,
  conns,
  bare = false,
  onChanged,
  category = null,
}: {
  listingId: string;
  conns: SellerIncomeConn[];
  bare?: boolean;
  onChanged?: () => void;
  /** 28 Dec 2026: only the connections that fit this category are shown (income-sources.ts). */
  category?: string | null;
}) {
  const src = incomeSources(category);
  const showStripe = src.connect.includes("stripe") || conns.some((c) => c.provider === "stripe");
  const showWoo = src.connect.includes("woocommerce") || conns.some((c) => c.provider === "woocommerce");
  const stripe = conns.find((c) => c.provider === "stripe");
  const woo = conns.find((c) => c.provider === "woocommerce");
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [ck, setCk] = useState("");
  const [cs, setCs] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const done = (r: { ok: boolean; error?: string; months?: number }) => {
    onChanged?.();
    setMsg(r.ok ? { ok: true, text: `Connected. ${r.months ?? 0} months of income read. Revenue is verified automatically when the last 3 months show income.` } : { ok: false, text: r.error ?? "Couldn't connect." });
  };

  return (
    <div className={bare ? "" : "mt-4 rounded-xl border-2 border-brand/40 bg-brand-soft/20 p-4"}>
      {!bare && (
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Plug size={15} /> Income: connect where your money arrives <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">Recommended</span>
        </p>
      )}
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        Read-only: Durqo can only read your income, never move money or change anything.{bare ? "" : " Revenue is then verified automatically and kept up to date."}
      </p>

      <div className={`mt-3 grid gap-4 ${showStripe && showWoo ? "md:grid-cols-2" : ""}`}>
        {showStripe && (
        <div className="rounded-lg border border-rule bg-paper p-3">
          <p className="text-sm font-semibold text-ink">Stripe</p>
          {stripe ? (
            <Status c={stripe} listingId={listingId} onChanged={onChanged} />
          ) : (
            <>
              <p className="mt-1 text-[12.5px] leading-5 text-ink-soft">
                In Stripe: Developers → API keys → <b>Create restricted key</b>, give <b>Read</b> access to <b>Charges</b>, and paste it here
                (starts with rk_live_). Never paste your secret key.
              </p>
              <input className={`${field} mt-2`} value={key} onChange={(e) => setKey(e.target.value)} placeholder="rk_live_..." autoComplete="off" />
              <button
                type="button"
                disabled={pending}
                onClick={() => start(async () => done(await connectStripeIncome(listingId, key)))}
                className="mt-2 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {pending ? "Connecting…" : "Connect Stripe"}
              </button>
            </>
          )}
        </div>
        )}

        {showWoo && (
        <div className="rounded-lg border border-rule bg-paper p-3">
          <p className="text-sm font-semibold text-ink">WooCommerce</p>
          {woo ? (
            <Status c={woo} listingId={listingId} onChanged={onChanged} />
          ) : (
            <>
              <p className="mt-1 text-[12.5px] leading-5 text-ink-soft">
                In WordPress: WooCommerce → Settings → Advanced → REST API → <b>Add key</b> with permission <b>Read</b>. Paste the store address and both keys.
              </p>
              <input className={`${field} mt-2`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourstore.com" />
              <input className={`${field} mt-2`} value={ck} onChange={(e) => setCk(e.target.value)} placeholder="Consumer key (ck_...)" autoComplete="off" />
              <input className={`${field} mt-2`} value={cs} onChange={(e) => setCs(e.target.value)} placeholder="Consumer secret (cs_...)" autoComplete="off" />
              <button
                type="button"
                disabled={pending}
                onClick={() => start(async () => done(await connectWooIncome(listingId, url, ck, cs)))}
                className="mt-2 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {pending ? "Connecting…" : "Connect WooCommerce"}
              </button>
            </>
          )}
        </div>
        )}
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-brand-strong" : "text-danger"}`}>{msg.text}</p>}
      <p className="mt-3 text-xs text-ink-faint">
        {src.later.length ? `Coming later for this kind of business: ${src.later.join(", ")}. ` : ""}Income that can&rsquo;t be connected: give Durqo access,
        send a recording or ask for a live call, and the screenshots you uploaded are checked too.
      </p>
    </div>
  );
}
