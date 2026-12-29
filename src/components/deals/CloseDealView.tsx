"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Award, BadgeCheck, Check, Copy, FileSignature, Handshake, Link2, Lock, Send, ShieldCheck, Truck } from "lucide-react";
import { createDealInvite, cancelDealInvite } from "@/lib/actions/deal-invites";
import { INVITE_DAYS, inviteAmountError, inviteStatus } from "@/lib/deal-invite";
import { computeSuccessFee } from "@/lib/fees";

export type SellerListingOption = { id: string; title: string; price: number };
export type SellerInvite = { id: string; token: string; listingTitle: string; amount: number; buyer_email: string | null; status: string; expires_at: string; created_at: string; offer_id: string | null };

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const FLOW = [
  { icon: Send, title: "Send a private link", text: "To a buyer you met anywhere: Facebook, WhatsApp, LinkedIn." },
  { icon: ShieldCheck, title: "Both verify ID", text: "Real, checked names on every document." },
  { icon: FileSignature, title: "Sign online", text: "Confidentiality terms and a purchase agreement, signed by both." },
  { icon: Lock, title: "Durqo holds the money", text: "The buyer pays Durqo. Nothing moves until the handover is approved." },
  { icon: Truck, title: "Hand over", text: "Each asset in the Transfer Room; the buyer checks it for 7 days." },
  { icon: Award, title: "Get paid + certificate", text: "You're paid and both get a Certificate of Transfer." },
];

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "Waiting for the buyer", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  accepted: { label: "Accepted · deal started", cls: "bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]" },
  cancelled: { label: "Cancelled", cls: "bg-paper-sunk text-ink-soft ring-rule" },
  expired: { label: "Expired", cls: "bg-paper-sunk text-ink-soft ring-rule" },
};

export default function CloseDealView({ listings, invites, origin }: { listings: SellerListingOption[]; invites: SellerInvite[]; origin: string }) {
  const router = useRouter();
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [now] = useState(() => Date.now());

  const n = Number(amount);
  const fee = useMemo(() => (n >= 10 ? computeSuccessFee(n) : null), [n]);
  const live = amount ? inviteAmountError(n) : null;
  const link = (t: string) => `${origin}/deal/${t}`;
  const copy = async (t: string) => {
    await navigator.clipboard.writeText(link(t));
    setCopied(t);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-[radial-gradient(70%_90%_at_20%_0%,rgba(16,185,129,0.28),transparent_60%),linear-gradient(160deg,#0B1324,#0E1A30)] px-6 py-10 text-white sm:px-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/20 blur-3xl" />
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200 ring-1 ring-white/15">
          <Handshake size={14} /> Close a Deal
        </p>
        <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">Found a buyer somewhere else? Finish the sale safely on Durqo.</h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-white/75">
          Send the buyer a private link with the price you agreed. Durqo checks both IDs, prepares the agreement, holds the payment and
          only pays you once the buyer approves the handover. The fee is the same as any Durqo sale.
        </p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FLOW.map((f, i) => (
            <li key={f.title} className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/20 text-emerald-300 ring-1 ring-emerald-300/20">
                  <f.icon size={17} />
                </span>
                <span className="text-xs font-semibold text-white/50">Step {i + 1}</span>
              </div>
              <p className="mt-3 font-semibold">{f.title}</p>
              <p className="mt-1 text-[13px] leading-5 text-white/65">{f.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Form */}
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
          <h3 className="text-lg font-semibold text-ink">Create a private invite</h3>
          {!listings.length ? (
            <p className="mt-3 rounded-xl bg-paper p-4 text-sm text-ink-soft">
              You need a live listing first. Add your business; once Durqo has reviewed it, you can invite a buyer here.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-ink">Which business?</span>
                <select value={listingId} onChange={(e) => setListingId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-rule bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand focus:outline-none">
                  {listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title} (listed at {usd(l.price)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink">Price you agreed with the buyer (US$)</span>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint">$</span>
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder="5,000"
                    className="w-full rounded-xl border border-rule bg-paper py-3 pl-7 pr-3.5 text-lg font-semibold text-ink focus:border-brand focus:outline-none"
                  />
                </div>
                {live && <span className="mt-1 block text-xs text-danger">{live}</span>}
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-ink">Buyer&rsquo;s email (optional)</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="We'll email them the link"
                    className="mt-1.5 w-full rounded-xl border border-rule bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-ink">Note to the buyer (optional)</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={500}
                    placeholder="e.g. As we discussed on WhatsApp"
                    className="mt-1.5 w-full rounded-xl border border-rule bg-paper px-3.5 py-3 text-sm text-ink focus:border-brand focus:outline-none"
                  />
                </label>
              </div>
              {error && <p className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}
              <button
                type="button"
                disabled={pending || !amount || !!live}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const r = await createDealInvite(listingId, n, email, note);
                    if (!r.ok) return setError(r.error);
                    setCreated(r.token);
                    setAmount("");
                    setEmail("");
                    setNote("");
                    router.refresh();
                  })
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.6)] transition hover:bg-brand-hover disabled:opacity-50 sm:w-auto"
              >
                <Link2 size={16} /> {pending ? "Creating…" : "Create private link"}
              </button>
              {created && (
                <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#047857]">
                    <BadgeCheck size={16} /> Link ready. Send it to your buyer (valid {INVITE_DAYS} days):
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 text-xs text-ink ring-1 ring-[#A7F3D0]">{link(created)}</code>
                    <button type="button" onClick={() => copy(created)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-2 text-xs font-semibold text-white">
                      {copied === created ? <Check size={14} /> : <Copy size={14} />} {copied === created ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Payout preview */}
        <aside className="h-fit rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">What you receive</p>
          {fee ? (
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink-soft">Agreed price</dt><dd className="font-semibold tabular-nums text-ink">{usd(fee.priceCents / 100)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-soft">Durqo fee ({Math.round(fee.rate * 100)}%)</dt><dd className="tabular-nums text-ink-soft">−{usd(fee.feeCents / 100)}</dd></div>
              <div className="flex justify-between border-t border-rule pt-2.5"><dt className="font-semibold text-ink">You receive</dt><dd className="text-xl font-semibold tabular-nums text-ink">{usd(fee.netCents / 100)}</dd></div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-ink-soft">Enter the agreed price to see your payout.</p>
          )}
          <p className="mt-4 text-xs leading-5 text-ink-soft">The buyer pays no Durqo fee. You&rsquo;re paid after the buyer approves the handover in the Transfer Room.</p>
        </aside>
      </section>

      {/* Invites */}
      {invites.length > 0 && (
        <section className="rounded-3xl border border-rule bg-paper-raised p-6 shadow-[var(--shadow-card)]">
          <h3 className="text-lg font-semibold text-ink">Your invites</h3>
          <ul className="mt-4 divide-y divide-rule">
            {invites.map((i) => {
              const st = inviteStatus(i, now);
              return (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{i.listingTitle}</p>
                    <p className="text-xs text-ink-soft">
                      {usd(i.amount)} · sent {day(i.created_at)}
                      {i.buyer_email ? ` to ${i.buyer_email}` : ""}
                      {st === "open" ? ` · until ${day(i.expires_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS[st]?.cls}`}>{STATUS[st]?.label}</span>
                    {st === "open" && (
                      <>
                        <button type="button" onClick={() => copy(i.token)} className="inline-flex items-center gap-1 rounded-lg border border-rule px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-brand">
                          {copied === i.token ? <Check size={13} /> : <Copy size={13} />} {copied === i.token ? "Copied" : "Copy link"}
                        </button>
                        <button type="button" disabled={pending} onClick={() => start(async () => { await cancelDealInvite(i.id); router.refresh(); })} className="rounded-lg px-2 py-1.5 text-xs text-ink-soft hover:text-danger">
                          Cancel
                        </button>
                      </>
                    )}
                    {st === "accepted" && i.offer_id && (
                      <a href={`/dashboard/deals/offer/${i.offer_id}`} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover">
                        Open deal room
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
