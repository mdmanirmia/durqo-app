"use client";

import { useState, useTransition } from "react";
import { ClipboardList } from "lucide-react";
import { StatusBadge, statusLabel } from "@/components/ui/Badge";
import { cancelReasonLabel, PAYMENT_ERROR_LABEL } from "@/lib/cancel-reasons";
import EmptyState from "@/components/ui/EmptyState";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { fmtUSD } from "@/lib/format";
import { setOrderStatus, setOrderPaymentChannel, startAssetTransfer, requestBuyerVerification, reviewBuyerVerification } from "../actions";
import OrderAmountBreakdown from "@/components/OrderAmountBreakdown";

// KYC policy (Sep 2026) — "Buyers may be asked to complete identity or
// funds verification when required by the selected payment provider,
// transaction value, or Durqo's risk review." null means no request has
// ever been made for this order (053_kyc_name_match_and_buyer_verification.sql).
export type BuyerVerificationStatus = "requested" | "submitted" | "verified" | "rejected" | null;

const VERIFICATION_LABEL: Record<Exclude<BuyerVerificationStatus, null>, string> = {
  requested: "Requested",
  submitted: "Submitted - review",
  verified: "Verified",
  rejected: "Rejected",
};

const VERIFICATION_STYLE: Record<Exclude<BuyerVerificationStatus, null>, string> = {
  requested: "border border-gold/30 bg-gold-soft text-[#92730F]",
  submitted: "border border-brand/30 bg-brand-soft text-brand-strong",
  verified: "border border-brand-strong/30 bg-brand-strong/10 text-brand-strong",
  rejected: "border border-danger/30 bg-danger-soft text-danger",
};

export interface AdminOrderRow {
  id: string;
  listingTitle: string;
  buyerName: string;
  sellerName: string;
  amount: number;
  status: string;
  paymentChannel: string;
  createdAt: string;
  // Payment breakdown (Sep 2026) — see OrderAmountBreakdown.tsx.
  onlineChargeUsd: number | undefined;
  remainderUsd: number | undefined;
  sslcommerzBdtAmount: number | undefined;
  sslcommerzRate: number | undefined;
  // Asset Transfer System v2 — whether a Transfer Room already exists for
  // this order. Drives the "Start Asset Transfer" button below: shown only
  // when payment has landed (in_escrow/in_durqo) and no room exists yet —
  // which, since 2026-09-12, is the normal state for a SSLCommerz order
  // with money still owed (remainder_usd > 0), held back on purpose until
  // the site owner has collected the rest by hand. It's also a manual
  // recovery path for any order whose webhook-triggered auto-create ever
  // failed silently.
  hasTransferRoom: boolean;
  verificationStatus: BuyerVerificationStatus;
  verificationReason: string | null;
  // 26 Dec 2026 (P0-8): why it was cancelled / last payment problem.
  cancelReason: string | null;
  lastPaymentError: string | null;
}

const STATUSES = ["requested", "awaiting_payment", "in_escrow", "in_durqo", "completed", "cancelled"] as const;

// Display labels come from statusLabel() (src/components/ui/Badge.tsx) —
// the same map StatusBadge reads right next to this <select> on every row,
// so the badge and the dropdown never disagree on wording again (they used
// to: this file kept its own separate, newer copy of these labels while
// Badge.tsx's STATUS_MAP still had the older generic ones — fixed
// 2026-09-12 by reconciling to one source of truth).

// Which rail the order was actually paid through — a manual admin-set
// label (migration 009 + 010, payment_channel column), same "tracking
// only" spirit as status above. "In Bangladesh Payment Gateway" doesn't
// mean a gateway is actually wired up yet — it's just a bucket admin can
// pick for a sale settled that way outside Stripe. "In Escrow" is for a
// payment currently held (not yet released) rather than a rail of its own.
// "Escrow.com" (Sep 10, 2026) is different from all of the above: it's set
// automatically by /api/escrow/init, not picked by hand, for an order that
// actually went through the real Escrow.com API integration — kept as a
// selectable option here too so admin can still correct it by hand if ever
// needed, same as every other channel.
const PAYMENT_CHANNELS = ["stripe", "durqo_platform", "bangladesh_gateway", "escrow", "escrow_com"] as const;

const PAYMENT_CHANNEL_LABEL: Record<string, string> = {
  stripe: "In Stripe",
  durqo_platform: "In Durqo Platform",
  bangladesh_gateway: "In Bangladesh Payment Gateway",
  escrow: "In Escrow",
  escrow_com: "Escrow.com",
};

// Status here is a manual admin override of the tracking label only — it
// does not touch Stripe or move any money. A real refund for a cancelled
// order still has to be issued separately from the Stripe dashboard; see
// setOrderStatus() in ../actions.ts.
export default function AdminOrdersTable({ rows }: { rows: AdminOrderRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [pendingChannelId, setPendingChannelId] = useState<string | null>(null);
  const [errorChannelId, setErrorChannelId] = useState<string | null>(null);
  const [isChannelPending, startChannelTransition] = useTransition();

  const [pendingTransferId, setPendingTransferId] = useState<string | null>(null);
  const [errorTransferId, setErrorTransferId] = useState<string | null>(null);
  const [startedTransferIds, setStartedTransferIds] = useState<string[]>([]);
  const [isTransferPending, startTransferTransition] = useTransition();

  // Buyer identity/funds verification (KYC policy, Sep 2026).
  const [verificationOverrides, setVerificationOverrides] = useState<Record<string, BuyerVerificationStatus>>({});
  const [pendingVerificationId, setPendingVerificationId] = useState<string | null>(null);
  const [errorVerificationId, setErrorVerificationId] = useState<string | null>(null);
  const [isVerificationPending, startVerificationTransition] = useTransition();
  const [requestDialogTarget, setRequestDialogTarget] = useState<{ id: string; listingTitle: string } | null>(null);
  const [requestReason, setRequestReason] = useState("");
  const [rejectDialogTarget, setRejectDialogTarget] = useState<{ id: string; listingTitle: string } | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  // 2026-09-23 bugfix (real incident: admin flagged an order for buyer
  // verification, buyer never got an email): requestBuyerVerification()
  // throws server-side when the reason is blank ("A reason is required so
  // the buyer knows what's being asked"), *before* it ever writes the
  // order_verifications row or attempts sendEmail(). This function's old
  // `finally` block closed the dialog unconditionally, so that thrown error
  // looked to the admin exactly like a successful send — the dialog just
  // closed, with only a small, easy-to-miss red line appearing under the
  // row afterward. Now the confirm button itself is disabled until a
  // reason is typed (see the ConfirmDialog below), and the dialog only
  // closes on an actual successful request, so any other failure (network,
  // DB) keeps the dialog open with the error visible right there instead of
  // silently vanishing.
  function submitVerificationRequest() {
    if (!requestDialogTarget) return;
    const target = requestDialogTarget;
    setPendingVerificationId(target.id);
    setErrorVerificationId(null);
    startVerificationTransition(async () => {
      try {
        await requestBuyerVerification(target.id, requestReason);
        setVerificationOverrides((prev) => ({ ...prev, [target.id]: "requested" }));
        setRequestDialogTarget(null);
      } catch {
        setErrorVerificationId(target.id);
      } finally {
        setPendingVerificationId(null);
      }
    });
  }

  function approveVerification(id: string) {
    setPendingVerificationId(id);
    setErrorVerificationId(null);
    startVerificationTransition(async () => {
      try {
        await reviewBuyerVerification(id, "verified");
        setVerificationOverrides((prev) => ({ ...prev, [id]: "verified" }));
      } catch {
        setErrorVerificationId(id);
      } finally {
        setPendingVerificationId(null);
      }
    });
  }

  function submitVerificationRejection() {
    if (!rejectDialogTarget) return;
    const target = rejectDialogTarget;
    setPendingVerificationId(target.id);
    setErrorVerificationId(null);
    startVerificationTransition(async () => {
      try {
        await reviewBuyerVerification(target.id, "rejected", rejectNote);
        setVerificationOverrides((prev) => ({ ...prev, [target.id]: "rejected" }));
      } catch {
        setErrorVerificationId(target.id);
      } finally {
        setPendingVerificationId(null);
        setRejectDialogTarget(null);
      }
    });
  }

  function startTransfer(id: string) {
    setPendingTransferId(id);
    setErrorTransferId(null);
    startTransferTransition(async () => {
      try {
        await startAssetTransfer(id);
        setStartedTransferIds((prev) => [...prev, id]);
      } catch {
        setErrorTransferId(id);
      } finally {
        setPendingTransferId(null);
      }
    });
  }

  function changeStatus(id: string, status: string) {
    setPendingId(id);
    setErrorId(null);
    startTransition(async () => {
      try {
        await setOrderStatus(id, status as never);
      } catch {
        setErrorId(id);
      } finally {
        setPendingId(null);
      }
    });
  }

  function changeChannel(id: string, channel: string) {
    setPendingChannelId(id);
    setErrorChannelId(null);
    startChannelTransition(async () => {
      try {
        await setOrderPaymentChannel(id, channel as never);
      } catch {
        setErrorChannelId(id);
      } finally {
        setPendingChannelId(null);
      }
    });
  }

  if (rows.length === 0) {
    return <EmptyState icon={ClipboardList} title="No orders yet" body="Orders will show up here as soon as a buyer checks out on the marketplace." />;
  }

  function renderVerification(o: AdminOrderRow) {
    const status = verificationOverrides[o.id] ?? o.verificationStatus;
    const busy = isVerificationPending && pendingVerificationId === o.id;
    return (
      <div>
        {status ? (
          <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${VERIFICATION_STYLE[status]}`}>{VERIFICATION_LABEL[status]}</span>
        ) : (
          <span className="text-xs text-ink-faint">Not required</span>
        )}
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {(status === null || status === "verified" || status === "rejected") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRequestReason("");
                setRequestDialogTarget({ id: o.id, listingTitle: o.listingTitle });
              }}
              className="rounded-md border border-rule-strong px-2 py-1 text-xs font-medium text-ink-soft hover:border-brand-strong disabled:opacity-60"
            >
              Request verification
            </button>
          )}
          {status === "submitted" && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => approveVerification(o.id)}
                className="rounded-md bg-brand px-2 py-1 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                Verify
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRejectNote("");
                  setRejectDialogTarget({ id: o.id, listingTitle: o.listingTitle });
                }}
                className="rounded-md border border-rule-strong px-2 py-1 text-xs font-medium text-ink-soft hover:border-danger/40 hover:text-danger disabled:opacity-60"
              >
                Reject
              </button>
            </>
          )}
        </div>
        {errorVerificationId === o.id && <div className="mt-1 text-xs text-danger">Couldn&rsquo;t update - try again.</div>}
      </div>
    );
  }

  return (
    <>
      {/* Desktop table. 2026-09-12 fix: this used to be 8 columns with two
          unconstrained <select>s (each sized to its longest option text,
          e.g. "In Bangladesh Payment Gateway") — together they pushed the
          table wider than even a 1500px+ viewport with no visual hint that
          "Asset Transfer"/"Date" were cut off past the fold. Buyer+Seller
          are now one "Parties" column, both selects have a fixed max width
          with their own text truncated via a title attribute for the rare
          long option, and the wrapper below adds a right-edge fade so a
          screen that still needs the horizontal scrollbar shows one. */}
      <div className="hidden md:block">
        <div className="scroll-shadow-x overflow-x-auto rounded-xl border border-rule">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule bg-paper-raised text-left text-ink-faint">
                <th className="px-3 py-3 font-medium">Listing</th>
                <th className="px-3 py-3 font-medium">Parties</th>
                <th className="px-3 py-3 font-medium">Amount</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Payment Channel</th>
                <th className="px-3 py-3 font-medium">Buyer Verification</th>
                <th className="px-3 py-3 font-medium">Asset Transfer</th>
                <th className="px-3 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const busy = isPending && pendingId === o.id;
                const channelBusy = isChannelPending && pendingChannelId === o.id;
                const transferBusy = isTransferPending && pendingTransferId === o.id;
                const hasRoom = o.hasTransferRoom || startedTransferIds.includes(o.id);
                const paymentLanded = o.status === "in_escrow" || o.status === "in_durqo";
                return (
                  <tr key={o.id} className="border-b border-rule align-top last:border-b-0">
                    <td className="max-w-[200px] px-3 py-3 font-medium text-ink">
                      <span className="line-clamp-2">{o.listingTitle}</span>
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-soft">
                      <div className="truncate" title={`Buyer: ${o.buyerName}`}>
                        <span className="text-ink-faint">Buyer</span> {o.buyerName}
                      </div>
                      <div className="truncate" title={`Seller: ${o.sellerName}`}>
                        <span className="text-ink-faint">Seller</span> {o.sellerName}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="mono">{fmtUSD(o.amount)}</span>
                      <OrderAmountBreakdown
                        paymentChannel={o.paymentChannel}
                        onlineChargeUsd={o.onlineChargeUsd}
                        remainderUsd={o.remainderUsd}
                        sslcommerzBdtAmount={o.sslcommerzBdtAmount}
                        sslcommerzRate={o.sslcommerzRate}
                        orderStatus={o.status}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={o.status} className="mb-1" />
                      <OrderReasonNote o={o} />
                      <select
                        value={o.status}
                        disabled={busy}
                        onChange={(e) => changeStatus(o.id, e.target.value)}
                        title={statusLabel(o.status)}
                        className="mono block w-36 truncate rounded-md border border-rule-strong bg-paper px-2 py-1 text-xs disabled:opacity-60"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{statusLabel(s)}</option>
                        ))}
                      </select>
                      {errorId === o.id && <div className="mt-1 text-xs text-danger">Couldn&rsquo;t update - try again.</div>}
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={o.paymentChannel}
                        disabled={channelBusy}
                        onChange={(e) => changeChannel(o.id, e.target.value)}
                        title={PAYMENT_CHANNEL_LABEL[o.paymentChannel]}
                        className="mono block w-36 truncate rounded-md border border-rule-strong bg-paper px-2 py-1 text-xs disabled:opacity-60"
                      >
                        {PAYMENT_CHANNELS.map((c) => (
                          <option key={c} value={c}>{PAYMENT_CHANNEL_LABEL[c]}</option>
                        ))}
                      </select>
                      {errorChannelId === o.id && <div className="mt-1 text-xs text-danger">Couldn&rsquo;t update - try again.</div>}
                    </td>
                    <td className="px-3 py-3">{renderVerification(o)}</td>
                    <td className="px-3 py-3">
                      {hasRoom ? (
                        <span className="text-xs text-ink-faint">Room open</span>
                      ) : paymentLanded ? (
                        <>
                          <button
                            type="button"
                            disabled={transferBusy}
                            onClick={() => startTransfer(o.id)}
                            className="rounded-md border border-rule-strong bg-transparent px-2 py-1 text-xs font-medium text-ink hover:bg-paper-raised disabled:opacity-60"
                          >
                            {transferBusy ? "Starting…" : "Start Asset Transfer"}
                          </button>
                          {errorTransferId === o.id && <div className="mt-1 text-xs text-danger">Couldn&rsquo;t start - try again.</div>}
                        </>
                      ) : (
                        <span className="text-xs text-ink-faint">-</span>
                      )}
                    </td>
                    <td className="mono px-3 py-3 text-xs text-ink-faint">{o.createdAt}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile: same data as a stacked card list. */}
      <div className="grid gap-3 md:hidden">
        {rows.map((o) => {
          const busy = isPending && pendingId === o.id;
          const channelBusy = isChannelPending && pendingChannelId === o.id;
          const transferBusy = isTransferPending && pendingTransferId === o.id;
          const hasRoom = o.hasTransferRoom || startedTransferIds.includes(o.id);
          const paymentLanded = o.status === "in_escrow" || o.status === "in_durqo";
          return (
            <div key={o.id} className="min-w-0 rounded-xl border border-rule bg-paper-raised p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink">{o.listingTitle}</div>
                  <div className="text-xs text-ink-faint">
                    Buyer: {o.buyerName} &middot; Seller: {o.sellerName}
                  </div>
                </div>
                <span className="mono shrink-0 text-xs text-ink-faint">{o.createdAt}</span>
              </div>
              <div className="mb-3">
                <span className="mono text-sm font-semibold">{fmtUSD(o.amount)}</span>
                <OrderAmountBreakdown
                  paymentChannel={o.paymentChannel}
                  onlineChargeUsd={o.onlineChargeUsd}
                  remainderUsd={o.remainderUsd}
                  sslcommerzBdtAmount={o.sslcommerzBdtAmount}
                  sslcommerzRate={o.sslcommerzRate}
                  orderStatus={o.status}
                />
              </div>
              <div className="mb-3">
                <label className="mb-1 block text-xs text-ink-faint">Status</label>
                <StatusBadge status={o.status} className="mb-1.5" />
                <OrderReasonNote o={o} />
                <select
                  value={o.status}
                  disabled={busy}
                  onChange={(e) => changeStatus(o.id, e.target.value)}
                  className="mono block w-full rounded-md border border-rule-strong bg-paper px-2 py-1.5 text-xs disabled:opacity-60"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{statusLabel(s)}</option>
                  ))}
                </select>
                {errorId === o.id && <div className="mt-1 text-xs text-red-600">Couldn&rsquo;t update - try again.</div>}
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-faint">Payment Channel</label>
                <select
                  value={o.paymentChannel}
                  disabled={channelBusy}
                  onChange={(e) => changeChannel(o.id, e.target.value)}
                  className="mono block w-full rounded-md border border-rule-strong bg-paper px-2 py-1.5 text-xs disabled:opacity-60"
                >
                  {PAYMENT_CHANNELS.map((c) => (
                    <option key={c} value={c}>{PAYMENT_CHANNEL_LABEL[c]}</option>
                  ))}
                </select>
                {errorChannelId === o.id && <div className="mt-1 text-xs text-red-600">Couldn&rsquo;t update - try again.</div>}
              </div>
              <div className="mt-3">
                <label className="mb-1 block text-xs text-ink-faint">Buyer Verification</label>
                {renderVerification(o)}
              </div>
              {(hasRoom || paymentLanded) && (
                <div className="mt-3">
                  <label className="mb-1 block text-xs text-ink-faint">Asset Transfer</label>
                  {hasRoom ? (
                    <span className="text-xs text-ink-faint">Room open</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={transferBusy}
                        onClick={() => startTransfer(o.id)}
                        className="mono block w-full rounded-md border border-rule-strong bg-transparent px-2 py-1.5 text-xs font-medium text-ink disabled:opacity-60"
                      >
                        {transferBusy ? "Starting…" : "Start Asset Transfer"}
                      </button>
                      {errorTransferId === o.id && <div className="mt-1 text-xs text-red-600">Couldn&rsquo;t start - try again.</div>}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={requestDialogTarget !== null}
        title={`Request verification for "${requestDialogTarget?.listingTitle}"?`}
        body={
          <>
            <p className="mb-2">The buyer will get an email and a prompt on their Orders page asking them to upload identity or funds documents. Their payout to the seller is held until this is resolved.</p>
            <textarea
              rows={3}
              autoFocus
              placeholder="e.g. Order value over $50,000, identity verification required"
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              className="w-full rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm text-ink focus:border-brand-strong focus:outline-none"
            />
            <p className="mt-1 text-xs text-ink-faint">A reason is required. It&rsquo;s shown to the buyer so they know why they&rsquo;re being asked.</p>
            {errorVerificationId === requestDialogTarget?.id && (
              <p className="mt-1 text-xs text-danger">Couldn&rsquo;t send the request. Try again.</p>
            )}
          </>
        }
        confirmLabel="Request verification"
        confirmDisabled={requestReason.trim().length === 0}
        busy={isVerificationPending && pendingVerificationId === requestDialogTarget?.id}
        onConfirm={submitVerificationRequest}
        onCancel={() => setRequestDialogTarget(null)}
      />

      <ConfirmDialog
        open={rejectDialogTarget !== null}
        title={`Reject verification for "${rejectDialogTarget?.listingTitle}"?`}
        body={
          <>
            <p className="mb-2">The buyer will get an email with this note and can resubmit once you request verification again.</p>
            <textarea
              rows={3}
              autoFocus
              placeholder="e.g. Document photo is unreadable"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              className="w-full rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm text-ink focus:border-brand-strong focus:outline-none"
            />
          </>
        }
        confirmLabel="Reject"
        danger
        busy={isVerificationPending && pendingVerificationId === rejectDialogTarget?.id}
        onConfirm={submitVerificationRejection}
        onCancel={() => setRejectDialogTarget(null)}
      />
    </>
  );
}

// 26 Dec 2026 (P0-8): shows why an order was cancelled, or the last payment
// problem on an order that is still unpaid.
function OrderReasonNote({ o }: { o: AdminOrderRow }) {
  const text =
    o.status === "cancelled"
      ? cancelReasonLabel(o.cancelReason)
      : o.status === "awaiting_payment" && o.lastPaymentError
        ? PAYMENT_ERROR_LABEL[o.lastPaymentError] ?? o.lastPaymentError
        : null;
  if (!text) return null;
  return <p className="mb-1 max-w-[220px] text-[11px] leading-snug text-ink-soft">{text}</p>;
}
