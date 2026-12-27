"use client";

import DisputePanel from "./DisputePanel";
import FinishCard, { type FinishData } from "./FinishCard";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Send,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pencil,
  Check,
  X,
  Loader2,
  ShieldAlert,
  Wallet,
  Package,
  LifeBuoy,
  MessagesSquare,
  History,
  ArrowRight,
  Hourglass,
  Receipt,
} from "lucide-react";
import { fmtUSD } from "@/lib/format";
import { statusLabel } from "@/components/ui/Badge";
import {
  markItemInProgress,
  submitItem,
  markItemReceived,
  approveTransfer,
  reportIssue,
  proposeAmendment,
  decideAmendment,
  sendTransferMessage,
} from "@/lib/actions/transfer";
import { createClient } from "@/lib/supabase/client";
import { playNotificationSound } from "@/lib/notification-sound";
import { markTransferMessagesRead } from "@/lib/data/transfer-messages.client";
import { trackPurchase, trackPayLaterOrderCreated, hasTrackedPurchase, markPurchaseTracked } from "@/lib/analytics";

// Phase 3 — Transfer Room UI. Renders two arrangements of the same
// sub-pieces from one dataset: a `md:hidden` mobile flow in the order the
// feasibility report's Section 9 spec calls for (status -> compact
// timeline -> Next Action -> Assets -> Post-Sale Support -> inspection
// note -> Messages -> Activity -> Order Summary, with a sticky bottom
// primary action), and a `hidden md:grid` desktop flow (a 68/32 two-column
// split: Assets / Post-Sale Support / Messages / Activity on the left,
// a sticky Next Action + Report an Issue + Order Summary rail on the
// right). Duplicating the JSX arrangement (not the logic — every piece is
// its own function reading from the same `data`/handlers) is a deliberate
// tradeoff: chasing one Tailwind `order-*` grid for two structurally
// different layouts was a lot more fragile than just arranging the same
// pieces twice.

export type ItemStatus = "not_started" | "in_progress" | "submitted" | "received" | "accepted";

export interface TransferAssetItem {
  itemId: string;
  snapshotAssetId: string;
  position: number;
  name: string;
  buyerReceives: string | null;
  transferMethod: string | null;
  note: string | null;
  status: ItemStatus;
  sellerReference: string | null;
  submittedAt: string | null;
  receivedAt: string | null;
  acceptedAt: string | null;
}

export interface TransferMessage {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface TransferIssue {
  id: string;
  itemId: string | null;
  itemName: string | null;
  reporterName: string;
  category: string;
  explanation: string;
  status: string;
  sellerResponse: string | null;
  resolution: string | null;
  resolutionType: string | null;
  createdAt: string;
}

export interface TransferAmendment {
  id: string;
  itemId: string | null;
  itemName: string | null;
  field: string;
  originalValue: string | null;
  proposedValue: string;
  proposedByName: string;
  proposedBySelf: boolean;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
}

export interface TransferEvent {
  id: string;
  actorName: string;
  eventType: string;
  reason: string | null;
  createdAt: string;
}

export interface TransferRoomSupport {
  terms: string | null;
  status: string;
  startDate: string | null;
}

export interface TransferRoomState {
  id: string;
  stage: string;
  unlockedAt: string | null;
  inspectionStartedAt: string | null;
  inspectionDeadlineAt: string | null;
  payoutEligibleAt: string | null;
  items: TransferAssetItem[];
  messages: TransferMessage[];
  issues: TransferIssue[];
  amendments: TransferAmendment[];
  events: TransferEvent[];
  support: TransferRoomSupport | null;
}

export interface TransferRoomData {
  // Step 18 (Dec 26, 2026): set once the order is completed.
  finish?: FinishData | null;
  orderId: string;
  viewerSide: "buyer" | "seller";
  listingTitle: string;
  buyerName: string;
  sellerName: string;
  amount: number;
  paymentChannel: string;
  orderStatus: string;
  orderDate: string;
  room: TransferRoomState | null;
}

const CLOSED_STAGES = new Set(["payout_eligible", "resolved_refund", "resolved_settlement", "cancelled"]);

const STAGE_LABEL: Record<string, { label: string; tone: "neutral" | "brand" | "gold" | "danger" | "dark" }> = {
  order_created: { label: "Order Created", tone: "neutral" },
  room_locked_awaiting_payment: { label: "Awaiting Payment", tone: "gold" },
  room_unlocked: { label: "Transfer Unlocked", tone: "brand" },
  seller_transferring: { label: "Seller Transferring", tone: "brand" },
  awaiting_buyer_receipt: { label: "Awaiting Buyer Receipt", tone: "gold" },
  inspection_active: { label: "Inspection Window Open", tone: "gold" },
  admin_review: { label: "Under Admin Review", tone: "danger" },
  payout_eligible: { label: "Transfer Approved", tone: "dark" },
  resolved_refund: { label: "Resolved - Refunded", tone: "dark" },
  resolved_settlement: { label: "Resolved - Settlement", tone: "dark" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

const ITEM_STATUS_LABEL: Record<ItemStatus, { label: string; tone: "neutral" | "brand" | "gold" | "danger" | "dark" }> = {
  not_started: { label: "Not Started", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "gold" },
  submitted: { label: "Submitted", tone: "brand" },
  received: { label: "Received", tone: "gold" },
  accepted: { label: "Accepted", tone: "dark" },
};

const ISSUE_CATEGORIES: { value: string; label: string }[] = [
  { value: "not_received", label: "Never received this asset" },
  { value: "not_working", label: "Doesn't work as described" },
  { value: "incomplete", label: "Incomplete transfer" },
  { value: "misrepresented", label: "Misrepresented on the listing" },
  { value: "credentials_invalid", label: "Login/credentials don't work" },
  { value: "other", label: "Other" },
];

const AMENDMENT_FIELD_OPTIONS: { value: "buyer_receives" | "transfer_method" | "note"; label: string }[] = [
  { value: "buyer_receives", label: "What the buyer receives" },
  { value: "transfer_method", label: "Transfer method" },
  { value: "note", label: "Note" },
];

const AMENDMENT_FIELD_LABEL: Record<string, string> = {
  buyer_receives: "What the buyer receives",
  transfer_method: "Transfer method",
  note: "Note",
  agreed_terms: "Post-sale support terms",
};

const EVENT_LABEL: Record<string, string> = {
  room_unlocked: "Transfer room unlocked - payment confirmed",
  item_in_progress: "marked an asset in progress",
  item_submitted: "submitted an asset",
  item_received: "confirmed receipt of an asset",
  buyer_approved: "approved the transfer",
  issue_reported: "reported an issue",
  amendment_proposed: "proposed a change",
  amendment_accepted: "accepted a proposed change",
  amendment_rejected: "declined a proposed change",
  inspection_expired: "Inspection window expired without a decision",
};

function formatEventType(type: string): string {
  return EVENT_LABEL[type] ?? type.replace(/_/g, " ");
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

const inputCls =
  "rounded-xl border border-rule-strong bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10";

export default function TransferRoomView({ data }: { data: TransferRoomData }) {
  const { room } = data;
  const backHref = data.viewerSide === "buyer" ? "/dashboard/buyer/orders" : "/dashboard/seller/orders";

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [messageBody, setMessageBody] = useState("");
  const [sellerRefDraft, setSellerRefDraft] = useState<Record<string, string>>({});
  const [openAmendItem, setOpenAmendItem] = useState<string | "support" | null>(null);
  const [amendField, setAmendField] = useState<string>("buyer_receives");
  const [amendValue, setAmendValue] = useState("");
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueItemId, setIssueItemId] = useState<string>("");
  const [issueCategory, setIssueCategory] = useState(ISSUE_CATEGORIES[0].value);
  const [issueExplanation, setIssueExplanation] = useState("");

  // Sep 16, 2026: GA4 purchase tracking. This page is reached by the buyer
  // exactly once per order across all 4 checkout rails (see the comment on
  // `paymentChannel` in page.tsx), and — unlike checkout/success — is also
  // revisited many times afterward as the transfer progresses, so this
  // fires the event once (via hasTrackedPurchase/markPurchaseTracked's
  // localStorage guard) rather than on every render. Seller-side visits to
  // this same room never fire it — the buyer's visit is the one that
  // represents the actual conversion. A room only exists once payment (or,
  // for Pay Later, order creation) has already succeeded, so `room` being
  // non-null is itself the "this really happened" signal — no need to also
  // check orderStatus here.
  useEffect(() => {
    if (data.viewerSide !== "buyer" || !room) return;
    if (hasTrackedPurchase(data.orderId)) return;
    const items = [{ item_id: data.orderId, item_name: data.listingTitle, price: data.amount }];
    if (data.paymentChannel === "durqo_platform") {
      trackPayLaterOrderCreated({ orderId: data.orderId, value: data.amount, items });
    } else {
      const channel =
        data.paymentChannel === "stripe" || data.paymentChannel === "sslcommerz" || data.paymentChannel === "escrow_com"
          ? data.paymentChannel
          : "stripe"; // unrecognized/legacy channel value — still real money, default to a real-channel label rather than dropping the event
      trackPurchase({ orderId: data.orderId, value: data.amount, paymentChannel: channel, items });
    }
    markPurchaseTracked(data.orderId);
    // Only re-run if the identity of the thing being tracked changes —
    // `room` going from null to non-null (or any other data field
    // changing) shouldn't refire this once it's already tracked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.orderId, data.viewerSide, !!room]);

  function run(key: string, fn: () => Promise<unknown>) {
    setActionError(null);
    setBusyKey(key);
    fn()
      .catch((e) => setActionError(e instanceof Error ? e.message : "Something went wrong. Please try again."))
      .finally(() => setBusyKey(null));
  }

  const handlers = room
    ? {
        markInProgress: (itemId: string) => run(`progress:${itemId}`, () => markItemInProgress(data.orderId, itemId)),
        submit: (itemId: string) =>
          run(`submit:${itemId}`, () => submitItem(data.orderId, itemId, sellerRefDraft[itemId]?.trim() || null)),
        markReceived: (itemId: string) => run(`received:${itemId}`, () => markItemReceived(data.orderId, itemId)),
        approve: () => run("approve", () => approveTransfer(data.orderId, room.id)),
        proposeItemAmendment: (itemId: string) =>
          run(`amend:${itemId}`, async () => {
            await proposeAmendment(data.orderId, room.id, itemId, amendField, amendValue.trim());
            setOpenAmendItem(null);
            setAmendValue("");
          }),
        proposeSupportAmendment: () =>
          run("amend:support", async () => {
            await proposeAmendment(data.orderId, room.id, null, "agreed_terms", amendValue.trim());
            setOpenAmendItem(null);
            setAmendValue("");
          }),
        decide: (amendmentId: string, accept: boolean) =>
          run(`decide:${amendmentId}`, () => decideAmendment(data.orderId, amendmentId, accept)),
        sendMessage: () =>
          run("message", async () => {
            const body = messageBody.trim();
            if (!body) return;
            await sendTransferMessage(data.orderId, room.id, body);
            setMessageBody("");
          }),
        submitIssue: () =>
          run("issue", async () => {
            if (!issueExplanation.trim()) {
              setActionError("Please describe the issue before submitting.");
              return;
            }
            await reportIssue(data.orderId, room.id, issueItemId || null, issueCategory, issueExplanation.trim());
            setIssueModalOpen(false);
            setIssueExplanation("");
          }),
      }
    : null;

  // Computed in an effect (not during render) since it reads Date.now() —
  // an impure call render itself must never depend on. Re-runs once a
  // minute so the countdown actually counts down while the page is left
  // open, without needing a live subscription.
  const [inspectionLabel, setInspectionLabel] = useState<string | null>(null);
  // 2026-09-12: whether the inspection window has visibly lapsed on THIS
  // client, independent of whether the room's `stage` has actually flipped
  // to admin_review server-side yet (that only happens once a day, via the
  // sweep_expired_inspections() cron — see migration 043's comment for the
  // full story). transfer_approve() now also enforces this deadline itself,
  // so approving here would fail either way — but the "no release action
  // available" requirement means the button must actually disappear the
  // moment the countdown hits zero, not just get rejected after the click.
  const [inspectionExpired, setInspectionExpired] = useState(false);
  useEffect(() => {
    function recompute() {
      if (!room || room.stage !== "inspection_active" || !room.inspectionDeadlineAt) {
        setInspectionLabel(null);
        setInspectionExpired(false);
        return;
      }
      const msLeft = new Date(room.inspectionDeadlineAt).getTime() - Date.now();
      if (msLeft <= 0) {
        setInspectionLabel("Inspection window has ended - this transfer now needs admin review.");
        setInspectionExpired(true);
        return;
      }
      setInspectionExpired(false);
      const days = Math.floor(msLeft / 86_400_000);
      const hours = Math.floor((msLeft % 86_400_000) / 3_600_000);
      if (days > 0) {
        setInspectionLabel(`${days} day${days === 1 ? "" : "s"} ${hours}h remaining to inspect`);
        return;
      }
      const minutes = Math.floor((msLeft % 3_600_000) / 60_000);
      setInspectionLabel(`${hours}h ${minutes}m remaining to inspect`);
    }
    recompute();
    const id = setInterval(recompute, 60_000);
    return () => clearInterval(id);
  }, [room]);

  // Who's signed in — needed below to tell "my own message" apart from an
  // incoming one (no sound/senderName for my own), and to mark the other
  // party's messages read.
  const [myUserId, setMyUserId] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setMyUserId(data.user?.id ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time Deal Messages (2026-09-12 request): without this, the other
  // participant never saw a new message until they reloaded the whole page
  // — sendTransferMessage()'s revalidatePath only refreshes the sender's
  // own view. New rows land here as a local overlay (`liveMessages`) merged
  // with the server-fetched `room.messages` prop below, rather than waiting
  // for that prop to eventually catch up. Requires `asset_transfer_messages`
  // to be in the `supabase_realtime` publication (migration 040) —
  // asset_transfer_messages_select's RLS is what actually restricts this to
  // the room's own two participants.
  const [liveMessages, setLiveMessages] = useState<TransferMessage[]>([]);
  // Read-receipt overlay (2026-09-12 request): a message id -> read_at map
  // for read-state changes that arrive live, applied over BOTH
  // room.messages (the server-fetched prop) and liveMessages below — a
  // message that was already on screen when the other party reads it needs
  // its "Seen" label to appear without a page reload, same as it does for
  // the general Messages inbox.
  const [readUpdates, setReadUpdates] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!room || !myUserId) return;
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel(`transfer-room-messages-${room.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "asset_transfer_messages", filter: `room_id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as { id: string; sender_id: string; body: string; created_at: string; read_at: string | null };
          const isMine = row.sender_id === myUserId;
          const senderName = isMine
            ? data.viewerSide === "buyer"
              ? data.buyerName
              : data.sellerName
            : data.viewerSide === "buyer"
              ? data.sellerName
              : data.buyerName;
          setLiveMessages((prev) =>
            prev.some((m) => m.id === row.id)
              ? prev
              : [
                  ...prev,
                  { id: row.id, senderId: row.sender_id, senderName, body: row.body, createdAt: row.created_at, readAt: row.read_at },
                ]
          );
          if (!isMine) {
            playNotificationSound();
            markTransferMessagesRead(room.id);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "asset_transfer_messages", filter: `room_id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as { id: string; read_at: string | null };
          if (row.read_at) setReadUpdates((prev) => ({ ...prev, [row.id]: row.read_at as string }));
        }
      )
      .subscribe();
    // Mark anything already sitting unread as soon as the room is open —
    // matches markThreadRead()'s "viewing it = read" behavior in the
    // general Messages inbox.
    markTransferMessagesRead(room.id);
    return () => {
      supabase.removeChannel(channel);
    };
  }, [room, myUserId, data.viewerSide, data.buyerName, data.sellerName]);

  // De-duped, chronological union of the messages this page was rendered
  // with and whatever's arrived live since — a message that reaches both
  // (the sender's own tab, once revalidatePath's refresh catches up) only
  // renders once. The read-receipt overlay is applied last so it always
  // wins over a possibly-stale readAt from either source.
  const allMessages = useMemo(() => {
    if (!room) return [];
    const byId = new Map<string, TransferMessage>();
    for (const m of room.messages) byId.set(m.id, m);
    for (const m of liveMessages) byId.set(m.id, m);
    for (const [id, readAt] of Object.entries(readUpdates)) {
      const existing = byId.get(id);
      if (existing) byId.set(id, { ...existing, readAt });
    }
    return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }, [room, liveMessages, readUpdates]);

  return (
    <main className="dash-bg min-h-screen text-ink antialiased [font-feature-settings:'cv11','calt']">
      <div className="mx-auto max-w-6xl px-4 py-6 pb-28 md:py-10 md:pb-16">
        <Link
          href={backHref}
          className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper-raised px-3.5 py-1.5 text-xs font-semibold text-ink-soft shadow-[var(--shadow-card)] transition-colors hover:border-brand hover:text-ink"
        >
          <ArrowLeft size={14} /> Back to Orders
        </Link>

        <RoomHero data={data} />

        {actionError && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft p-3.5 text-sm text-danger">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="mt-6">
          {!room ? (
            <NoRoomState data={data} />
          ) : (
            <>
              {/* ---------- Mobile flow ---------- */}
              <div className="flex flex-col gap-4 md:hidden">
                <NextActionCard data={data} room={room} inspectionLabel={inspectionLabel} inspectionExpired={inspectionExpired} busyKey={busyKey} handlers={handlers!} />
                {data.finish && <FinishCard orderId={data.orderId} side={data.viewerSide} finish={data.finish} />}
                <DisputePanel issues={room.issues} viewerSide={data.viewerSide} />
                <AssetsSection
                  data={data}
                  room={room}
                  busyKey={busyKey}
                  handlers={handlers!}
                  sellerRefDraft={sellerRefDraft}
                  setSellerRefDraft={setSellerRefDraft}
                  openAmendItem={openAmendItem}
                  setOpenAmendItem={setOpenAmendItem}
                  amendField={amendField}
                  setAmendField={setAmendField}
                  amendValue={amendValue}
                  setAmendValue={setAmendValue}
                />
                <MessagesSection
                  composerId="mobile-composer"
                  messages={allMessages}
                  myUserId={myUserId}
                  messageBody={messageBody}
                  setMessageBody={setMessageBody}
                  busyKey={busyKey}
                  handlers={handlers!}
                />
                <PostSaleSupportSection
                  data={data}
                  room={room}
                  busyKey={busyKey}
                  handlers={handlers!}
                  openAmendItem={openAmendItem}
                  setOpenAmendItem={setOpenAmendItem}
                  amendValue={amendValue}
                  setAmendValue={setAmendValue}
                />
                {inspectionLabel && (
                  <div className="flex items-center gap-2 rounded-xl border border-gold/40 bg-gold-soft px-3.5 py-3 text-sm font-medium text-[#92730F]">
                    <Clock size={15} className="shrink-0" /> {inspectionLabel}
                  </div>
                )}
                <ReportIssueButton data={data} room={room} onOpen={() => setIssueModalOpen(true)} />
                <ActivityHistorySection room={room} />
                <OrderSummaryCard data={data} />
              </div>

              {/* ---------- Desktop flow ---------- */}
              <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-6">
                <div className="flex min-w-0 flex-col gap-6">
                  {data.finish && <FinishCard orderId={data.orderId} side={data.viewerSide} finish={data.finish} />}
                  <DisputePanel issues={room.issues} viewerSide={data.viewerSide} />
                  <AssetsSection
                    data={data}
                    room={room}
                    busyKey={busyKey}
                    handlers={handlers!}
                    sellerRefDraft={sellerRefDraft}
                    setSellerRefDraft={setSellerRefDraft}
                    openAmendItem={openAmendItem}
                    setOpenAmendItem={setOpenAmendItem}
                    amendField={amendField}
                    setAmendField={setAmendField}
                    amendValue={amendValue}
                    setAmendValue={setAmendValue}
                  />
                  <PostSaleSupportSection
                    data={data}
                    room={room}
                    busyKey={busyKey}
                    handlers={handlers!}
                    openAmendItem={openAmendItem}
                    setOpenAmendItem={setOpenAmendItem}
                    amendValue={amendValue}
                    setAmendValue={setAmendValue}
                  />
                  <MessagesSection messages={allMessages} myUserId={myUserId} messageBody={messageBody} setMessageBody={setMessageBody} busyKey={busyKey} handlers={handlers!} />
                  <ActivityHistorySection room={room} />
                </div>

                <div className="sticky top-6 flex flex-col gap-4">
                  <NextActionCard data={data} room={room} inspectionLabel={inspectionLabel} inspectionExpired={inspectionExpired} busyKey={busyKey} handlers={handlers!} />
                  <ReportIssueButton data={data} room={room} onOpen={() => setIssueModalOpen(true)} />
                  <OrderSummaryCard data={data} />
                </div>
              </div>

              {/* ---------- Mobile: floating shortcut to the message box ---------- */}
              <MobileMessageFab
                otherName={data.viewerSide === "buyer" ? data.sellerName : data.buyerName}
                raised={data.viewerSide === "buyer" && room.stage === "inspection_active" && !inspectionExpired}
              />

              {/* ---------- Mobile sticky primary action ---------- */}
              <MobileStickyAction data={data} room={room} inspectionExpired={inspectionExpired} busyKey={busyKey} handlers={handlers!} />

              {issueModalOpen && (
                <ReportIssueModal
                  items={room.items}
                  category={issueCategory}
                  setCategory={setIssueCategory}
                  itemId={issueItemId}
                  setItemId={setIssueItemId}
                  explanation={issueExplanation}
                  setExplanation={setIssueExplanation}
                  busy={busyKey === "issue"}
                  onCancel={() => setIssueModalOpen(false)}
                  onSubmit={handlers!.submitIssue}
                />
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

// Nov 28, 2026 ("Transfer room er vitore er layout and color, text style
// etc khub e basic, sundor kore design koro jeno dekhte khub e professional
// and premium lage"): presentation only. A navy hero with the progress
// stepper, card sections with icon headers, chat-style messages and a
// timeline for activity. Every action, rule and data source is unchanged.

const HERO_TONE: Record<string, string> = {
  neutral: "bg-white/10 text-white/80 ring-white/15",
  brand: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/25",
  gold: "bg-amber-400/15 text-amber-200 ring-amber-200/25",
  danger: "bg-red-400/15 text-red-200 ring-red-300/25",
  dark: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/25",
};

type PillTone = "neutral" | "brand" | "gold" | "danger" | "info";
const PILL_TONE: Record<PillTone, string> = {
  neutral: "bg-paper-sunk text-ink-soft ring-rule",
  brand: "bg-brand-soft text-brand-hover ring-brand/25",
  gold: "bg-gold-soft text-[#8A6A0C] ring-gold/30",
  danger: "bg-danger-soft text-danger ring-danger/25",
  info: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:ring-sky-800",
};

function Pill({ tone, done, children }: { tone: PillTone; done?: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.75rem] font-semibold ring-1 ring-inset ${PILL_TONE[tone]}`}>
      {done ? <CheckCircle2 size={12} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const ORDER_STATUS_TONE: Record<string, PillTone> = {
  requested: "neutral",
  awaiting_payment: "gold",
  in_escrow: "brand",
  in_durqo: "brand",
  completed: "brand",
  cancelled: "danger",
};

function fmtOrderDate(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

function StageChip({ stage }: { stage: string }) {
  const entry = STAGE_LABEL[stage] ?? { label: stage.replace(/_/g, " "), tone: "neutral" as const };
  const done = stage === "payout_eligible" || stage === "resolved_settlement" || stage === "resolved_refund";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${HERO_TONE[entry.tone]}`}
    >
      {done ? <CheckCircle2 size={13} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {entry.label}
    </span>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Avatar({ name, tone = "light" }: { name: string; tone?: "light" | "dark" | "brand" }) {
  const cls =
    tone === "dark"
      ? "bg-white/10 text-white ring-white/15"
      : tone === "brand"
        ? "bg-brand-soft text-brand-hover ring-brand/20"
        : "bg-paper-sunk text-ink-soft ring-rule";
  return (
    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[0.68rem] font-semibold ring-1 ring-inset ${cls}`}>
      {initials(name)}
    </span>
  );
}

// Plain text with any http(s) links made clickable (seller notes often hold
// a Drive or download link the buyer needs to open).
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s|]+)/g);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-brand-hover underline decoration-brand/40 underline-offset-2 hover:decoration-brand">
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function SectionCard({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-16px_rgba(11,19,36,0.18)]">
      <header className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3.5 md:px-6 md:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1324] text-white">
            <Icon size={16} />
          </span>
          <h2 className="truncate text-[1.02rem] font-semibold tracking-[-0.01em] text-ink md:text-[1.1rem]">{title}</h2>
        </div>
        {aside}
      </header>
      <div className="p-4 md:p-6">{children}</div>
    </section>
  );
}

function RoomHero({ data }: { data: TransferRoomData }) {
  const stage = data.room?.stage ?? null;
  return (
    <section className="relative overflow-hidden rounded-3xl bg-[#0B1324] px-5 py-6 text-white shadow-[0_20px_50px_-24px_rgba(11,19,36,0.6)] md:px-8 md:py-8">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.78rem] font-medium tracking-wide text-white/60">
            <span className="font-semibold text-emerald-300">Transfer Room</span>
            <span className="mx-2 text-white/25">•</span>
            Order <span className="tabular-nums text-white/80">#{data.orderId.slice(0, 8).toUpperCase()}</span>
          </p>
          {stage && <StageChip stage={stage} />}
        </div>
        <h1 className="mt-3 max-w-4xl text-[1.7rem] font-bold leading-[1.15] tracking-[-0.025em] text-white md:text-[2.4rem]">{data.listingTitle}</h1>

        <div className="mt-5 flex flex-wrap items-center gap-2.5 text-sm">
          <span className="inline-flex items-center rounded-full bg-emerald-400/15 px-3.5 py-1.5 text-[0.95rem] font-bold tabular-nums text-emerald-200 ring-1 ring-inset ring-emerald-300/25">
            {fmtUSD(data.amount)}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3 ring-1 ring-inset ring-white/10">
            <Avatar name={data.buyerName} tone="dark" />
            <span className="text-white/60">Buyer</span>
            <span className="font-medium text-white">{data.buyerName}</span>
          </span>
          <ArrowRight size={14} className="hidden text-white/40 sm:block" />
          <span className="inline-flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3 ring-1 ring-inset ring-white/10">
            <Avatar name={data.sellerName} tone="dark" />
            <span className="text-white/60">Seller</span>
            <span className="font-medium text-white">{data.sellerName}</span>
          </span>
        </div>

        {stage && <ProgressStepper stage={stage} />}
      </div>
    </section>
  );
}

function NoRoomState({ data }: { data: TransferRoomData }) {
  const router = useRouter();
  // A buyer just redirected here straight from checkout (Stripe/SSLCommerz/
  // Pay Later all send them here immediately on payment) can easily land a
  // beat before the payment webhook has finished creating the room — the
  // "please check back shortly" line below used to require a manual
  // refresh to actually resolve. For an order that's already paid, poll a
  // few times a few seconds apart instead: harmless once the room shows up
  // (this component just unmounts), and gives up after ~30s rather than
  // refreshing forever if something's actually gone wrong.
  const paymentConfirmed = data.orderStatus === "in_durqo" || data.orderStatus === "in_escrow";
  useEffect(() => {
    if (!paymentConfirmed) return;
    let attempts = 0;
    const id = setInterval(() => {
      attempts += 1;
      router.refresh();
      if (attempts >= 8) clearInterval(id);
    }, 4000);
    return () => clearInterval(id);
  }, [paymentConfirmed, router]);

  let message =
    "Your Transfer Room for this order hasn't been set up yet. This usually only takes a moment after payment - please check back shortly, or contact support if it's been a while.";
  if (data.orderStatus === "requested" || data.orderStatus === "awaiting_payment") {
    message = "This order hasn't been paid for yet. The Transfer Room unlocks automatically once payment is confirmed.";
  } else if (data.orderStatus === "cancelled") {
    message = "This order was cancelled - there's no Transfer Room for it.";
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl border border-rule bg-paper-raised p-5 text-sm leading-relaxed text-ink-soft shadow-[var(--shadow-card)] md:p-6">
        <div className="mb-2 flex items-center gap-2 font-semibold text-ink">
          <Hourglass size={16} className="text-brand-hover" /> Transfer Room
        </div>
        {message}
        {paymentConfirmed && (
          <span className="mt-2 flex items-center gap-1.5 text-xs text-ink-faint">
            <Loader2 size={13} className="animate-spin" /> Checking again automatically&hellip;
          </span>
        )}
      </div>
      <OrderSummaryCard data={data} />
    </div>
  );
}

const TIMELINE_STEPS = [
  { stage: "room_unlocked", label: "Payment confirmed" },
  { stage: "seller_transferring", label: "Seller transferring" },
  { stage: "awaiting_buyer_receipt", label: "Buyer receipt" },
  { stage: "inspection_active", label: "Inspection" },
  { stage: "payout_eligible", label: "Approved" },
] as const;

function ProgressStepper({ stage }: { stage: string }) {
  if (stage === "admin_review" || (CLOSED_STAGES.has(stage) && stage !== "payout_eligible")) {
    return (
      <div className="mt-6 flex items-center gap-2 rounded-xl bg-white/5 px-4 py-3 text-sm text-white/80 ring-1 ring-inset ring-white/10">
        <ShieldAlert size={16} className="shrink-0 text-amber-200" />
        {stage === "admin_review" ? "This transfer is under review by a Durqo admin." : STAGE_LABEL[stage]?.label ?? stage}
      </div>
    );
  }
  const currentIndex = TIMELINE_STEPS.findIndex((s) => s.stage === stage);
  const allDone = stage === "payout_eligible";
  return (
    <ol className="mt-7 grid grid-cols-5 gap-1.5">
      {TIMELINE_STEPS.map((step, i) => {
        const done = allDone || (currentIndex >= 0 && i < currentIndex);
        const current = !allDone && i === currentIndex;
        return (
          <li key={step.stage} className="min-w-0">
            <div className={`h-1.5 rounded-full ${done ? "bg-emerald-400" : current ? "bg-gradient-to-r from-emerald-400 to-emerald-400/30" : "bg-white/10"}`} />
            <div className="mt-2.5 flex items-center gap-1.5">
              <span
                className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.6rem] font-bold ${
                  done ? "bg-emerald-400 text-[#0B1324]" : current ? "bg-white text-[#0B1324]" : "bg-white/10 text-white/50"
                }`}
              >
                {done ? <Check size={11} strokeWidth={3} /> : i + 1}
              </span>
              <span className={`hidden truncate text-xs sm:block ${current ? "font-semibold text-white" : done ? "text-white/80" : "text-white/45"}`}>{step.label}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface Handlers {
  markInProgress: (itemId: string) => void;
  submit: (itemId: string) => void;
  markReceived: (itemId: string) => void;
  approve: () => void;
  proposeItemAmendment: (itemId: string) => void;
  proposeSupportAmendment: () => void;
  decide: (amendmentId: string, accept: boolean) => void;
  sendMessage: () => void;
  submitIssue: () => void;
}

function NextActionCard({
  data,
  room,
  inspectionLabel,
  inspectionExpired,
  busyKey,
  handlers,
}: {
  data: TransferRoomData;
  room: TransferRoomState;
  inspectionLabel: string | null;
  inspectionExpired: boolean;
  busyKey: string | null;
  handlers: Handlers;
}) {
  const isBuyer = data.viewerSide === "buyer";
  const title = "Next Action";
  let body: React.ReactNode = null;
  let action: React.ReactNode = null;

  switch (room.stage) {
    case "room_unlocked":
    case "seller_transferring":
      body = isBuyer
        ? "Waiting for the seller to start transferring the assets below."
        : "Start transferring each asset below, then mark it Submitted.";
      break;
    case "awaiting_buyer_receipt":
      body = isBuyer
        ? "All assets have been submitted. Check them below and mark each one Received."
        : "Waiting for the buyer to confirm receipt of each asset.";
      break;
    case "inspection_active":
      // 2026-09-12: once the window has visibly lapsed on this client, treat
      // it exactly like admin_review — no Approve action, no "click to
      // release" path — even though the room's own `stage` here still says
      // inspection_active until the next sweep_expired_inspections() run
      // flips it server-side. transfer_approve() (migration 043) now
      // rejects an approval past the deadline regardless, so this is about
      // never showing a release control that would just fail anyway.
      if (inspectionExpired) {
        body = "Your inspection window has ended. This transfer now needs admin review before it can proceed - funds are never released automatically.";
        break;
      }
      body = isBuyer
        ? "You've received everything. Review it, then approve the transfer or report an issue before the window closes."
        : "The buyer is inspecting what you transferred.";
      if (inspectionLabel) {
        body = (
          <>
            {body}
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#92730F]">
              <Clock size={13} /> {inspectionLabel}
            </div>
          </>
        );
      }
      if (isBuyer) {
        action = (
          <button
            type="button"
            onClick={handlers.approve}
            disabled={busyKey === "approve"}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_-8px_rgba(16,185,129,0.8)] transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {busyKey === "approve" ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
            Approve Transfer
          </button>
        );
      }
      break;
    case "admin_review":
      body = "This transfer is under review by a Durqo admin. Funds are never released automatically - you'll hear back once it's resolved.";
      break;
    case "payout_eligible":
      if (isBuyer) {
        // 2026-09-12 fix: this used to say the same thing regardless of
        // payment channel, but for an Escrow.com order orderStatus never
        // actually flips to "completed" (migration 039 excludes it on
        // purpose — release happens on Escrow.com's own platform, not
        // through Durqo) so telling that buyer "the seller can now withdraw
        // the payout" was simply untrue. Mirrors the same orderStatus
        // check the seller branch below already uses.
        body =
          data.orderStatus === "completed"
            ? "You approved the transfer. The seller has been notified and can now withdraw the payout for this order."
            : "You approved the transfer. Funds for this order are released to the seller on Escrow.com's platform.";
      } else if (data.orderStatus === "completed") {
        // orderStatus flips to "completed" only for non-escrow_com orders
        // (migration 039) — exactly the condition that also makes the order
        // withdrawable, so this doubles as the seller-side payout-ready check
        // without needing a separate payment-channel field on this data shape.
        body = "The buyer has approved the transfer. You're now eligible to withdraw your money for this order.";
        action = (
          <Link
            href="/dashboard/seller/earnings"
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_-8px_rgba(16,185,129,0.8)] transition-colors hover:bg-brand-hover"
          >
            <Wallet size={15} /> Withdraw Now
          </Link>
        );
      } else {
        body = "The buyer has approved the transfer. Funds for this order are released on Escrow.com's platform.";
      }
      break;
    case "resolved_settlement":
      body = "This transfer was resolved with a settlement recorded by a Durqo admin.";
      break;
    case "resolved_refund":
      body = "This order was resolved with a refund to the buyer.";
      break;
    case "cancelled":
      body = "This transfer was cancelled.";
      break;
    default:
      body = "Waiting for payment to be confirmed.";
  }

  const done = room.stage === "payout_eligible" || room.stage === "resolved_settlement" || room.stage === "resolved_refund";
  const alert = room.stage === "admin_review" || room.stage === "cancelled" || (room.stage === "inspection_active" && inspectionExpired);
  const waiting = room.stage === "inspection_active";
  const Icon = done ? CheckCircle2 : alert ? ShieldAlert : waiting ? Clock : Hourglass;
  const accent = done
    ? { bar: "from-emerald-400 to-emerald-600", tile: "bg-brand-soft text-brand-hover" }
    : alert
      ? { bar: "from-red-400 to-red-600", tile: "bg-danger-soft text-danger" }
      : waiting
        ? { bar: "from-amber-300 to-amber-500", tile: "bg-gold-soft text-[#92730F]" }
        : { bar: "from-sky-400 to-indigo-500", tile: "bg-paper-sunk text-ink" };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-rule bg-paper-raised p-5 shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-16px_rgba(11,19,36,0.18)]">
      <div aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accent.bar}`} />
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accent.tile}`}>
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-ink-faint">{title}</h3>
          <div className="mt-1.5 text-[0.95rem] leading-[1.6] text-ink">{body}</div>
        </div>
      </div>
      {action}
    </div>
  );
}

function MobileStickyAction({
  data,
  room,
  inspectionExpired,
  busyKey,
  handlers,
}: {
  data: TransferRoomData;
  room: TransferRoomState;
  inspectionExpired: boolean;
  busyKey: string | null;
  handlers: Handlers;
}) {
  if (data.viewerSide !== "buyer" || room.stage !== "inspection_active" || inspectionExpired) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper/95 p-3 backdrop-blur md:hidden" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
      <button
        type="button"
        onClick={handlers.approve}
        disabled={busyKey === "approve"}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
      >
        {busyKey === "approve" ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
        Approve Transfer
      </button>
    </div>
  );
}

// Nov 21, 2026 ("24 hour er majhe asset transfer start na korle report
// issue ta kora jabe"): besides the inspection window, the buyer can report
// once payment has been confirmed for 24 hours and the seller still hasn't
// started the transfer (stage still "room_unlocked"). Mirrors the check in
// transfer_report_issue (migration 064). Re-evaluated every minute so the
// button unlocks on its own at the 24-hour mark.
const NO_START_WINDOW_MS = 24 * 60 * 60 * 1000;

function ReportIssueButton({ data, room, onOpen }: { data: TransferRoomData; room: TransferRoomState; onOpen: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (data.viewerSide !== "buyer") return null;

  const unlockedMs = room.unlockedAt ? new Date(room.unlockedAt).getTime() : null;
  const waitingForSeller = room.stage === "room_unlocked" && unlockedMs !== null;
  const opensAt = waitingForSeller ? unlockedMs + NO_START_WINDOW_MS : null;
  const enabled = room.stage === "inspection_active" || (opensAt !== null && now >= opensAt);

  let hint: string | null = null;
  if (!enabled && opensAt !== null) {
    const mins = Math.max(1, Math.ceil((opensAt - now) / 60_000));
    const left = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    hint = `If the seller hasn't started the transfer, you can report an issue in ${left}.`;
  } else if (enabled && room.stage === "room_unlocked") {
    hint = "The seller hasn't started the transfer within 24 hours of your payment. You can report it to Durqo now.";
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onOpen}
        disabled={!enabled}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-danger/30 bg-paper-raised px-4 py-3 text-sm font-semibold text-danger shadow-[var(--shadow-card)] transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:bg-paper-raised disabled:text-danger/50"
        title={
          enabled
            ? undefined
            : "Issues can be reported during the inspection window, or if the seller hasn't started the transfer within 24 hours of payment."
        }
      >
        <AlertTriangle size={15} /> Report an Issue
      </button>
      {hint && <p className="text-center text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}

function AssetsSection({
  data,
  room,
  busyKey,
  handlers,
  sellerRefDraft,
  setSellerRefDraft,
  openAmendItem,
  setOpenAmendItem,
  amendField,
  setAmendField,
  amendValue,
  setAmendValue,
}: {
  data: TransferRoomData;
  room: TransferRoomState;
  busyKey: string | null;
  handlers: Handlers;
  sellerRefDraft: Record<string, string>;
  setSellerRefDraft: (v: Record<string, string>) => void;
  openAmendItem: string | "support" | null;
  setOpenAmendItem: (v: string | "support" | null) => void;
  amendField: string;
  setAmendField: (v: string) => void;
  amendValue: string;
  setAmendValue: (v: string) => void;
}) {
  const isSeller = data.viewerSide === "seller";
  const isBuyer = data.viewerSide === "buyer";
  const canAmend = !CLOSED_STAGES.has(room.stage);

  const acceptedCount = room.items.filter((i) => i.status === "accepted" || i.status === "received").length;
  return (
    <SectionCard
      icon={Package}
      title="Assets to Transfer"
      aside={
        room.items.length > 0 ? (
          <span className="shrink-0 rounded-full bg-paper-sunk px-2.5 py-1 text-[0.75rem] font-semibold tabular-nums text-ink-soft ring-1 ring-inset ring-rule">
            {acceptedCount} of {room.items.length} done
          </span>
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        {room.items.map((item, idx) => {
          const itemAmendments = room.amendments.filter((a) => a.itemId === item.itemId);
          return (
            <div key={item.itemId} className="rounded-xl border border-rule bg-paper p-3.5 md:p-5">
              <div className="flex items-start gap-3.5">
                <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-paper-sunk to-paper text-[0.8rem] font-bold tabular-nums text-ink-soft ring-1 ring-inset ring-rule sm:grid">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[1.02rem] font-semibold leading-snug tracking-[-0.01em] text-ink">{item.name}</p>
                    <ItemStatusPill status={item.status} />
                  </div>
                  {item.buyerReceives && <p className="mt-1.5 text-[0.92rem] leading-relaxed text-ink-soft">{item.buyerReceives}</p>}
                  {(item.transferMethod || item.note) && (
                    <dl className="mt-3.5 grid gap-2.5 rounded-xl border border-rule bg-paper-sunk/50 px-4 py-3.5 text-[0.85rem]">
                      {item.transferMethod && (
                        <div className="grid gap-0.5 sm:grid-cols-[140px_1fr] sm:gap-3">
                          <dt className="font-medium text-ink-faint">Transfer method</dt>
                          <dd className="leading-relaxed text-ink">{item.transferMethod}</dd>
                        </div>
                      )}
                      {item.note && (
                        <div className="grid gap-0.5 sm:grid-cols-[140px_1fr] sm:gap-3">
                          <dt className="font-medium text-ink-faint">Note</dt>
                          <dd className="leading-relaxed text-ink">{item.note}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {item.sellerReference && (
                    <div className="mt-3 rounded-xl border border-brand/25 bg-gradient-to-br from-brand-soft/70 to-brand-soft/20 px-4 py-3.5 text-[0.9rem]">
                      <p className="mb-1 text-[0.78rem] font-semibold text-brand-hover">Seller note</p>
                      <p className="whitespace-pre-wrap break-words leading-relaxed text-ink-soft">
                        <Linkified text={item.sellerReference} />
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {isSeller && (item.status === "not_started" || item.status === "in_progress") && (
                <div className="mt-4 flex flex-col gap-2 border-t border-rule pt-4 sm:flex-row sm:items-center">
                  {item.status === "not_started" && (
                    <button
                      type="button"
                      onClick={() => handlers.markInProgress(item.itemId)}
                      disabled={busyKey === `progress:${item.itemId}`}
                      className="rounded-xl border border-rule-strong px-4 py-2.5 text-xs font-semibold text-ink-soft hover:border-brand-strong disabled:opacity-60"
                    >
                      Mark In Progress
                    </button>
                  )}
                  <input
                    placeholder="Reference/note for the buyer (optional)"
                    value={sellerRefDraft[item.itemId] ?? ""}
                    onChange={(e) => setSellerRefDraft({ ...sellerRefDraft, [item.itemId]: e.target.value })}
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => handlers.submit(item.itemId)}
                    disabled={busyKey === `submit:${item.itemId}`}
                    className="rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {busyKey === `submit:${item.itemId}` ? "Submitting…" : "Mark Submitted"}
                  </button>
                </div>
              )}

              {isBuyer && item.status === "submitted" && (
                <div className="mt-3 border-t border-rule pt-3">
                  <button
                    type="button"
                    onClick={() => handlers.markReceived(item.itemId)}
                    disabled={busyKey === `received:${item.itemId}`}
                    className="rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {busyKey === `received:${item.itemId}` ? "Confirming…" : "Mark Received"}
                  </button>
                </div>
              )}

              {itemAmendments.length > 0 && (
                <div className="mt-3 flex flex-col gap-2 border-t border-rule pt-3">
                  {itemAmendments.map((a) => (
                    <AmendmentRow key={a.id} amendment={a} viewerSide={data.viewerSide} busyKey={busyKey} onDecide={handlers.decide} />
                  ))}
                </div>
              )}

              {isSeller && canAmend && (
                <div className="mt-3 border-t border-rule pt-3">
                  {openAmendItem === item.itemId ? (
                    <div className="flex flex-col gap-2">
                      <select value={amendField} onChange={(e) => setAmendField(e.target.value)} className={inputCls}>
                        {AMENDMENT_FIELD_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={2}
                        placeholder="Proposed new value"
                        value={amendValue}
                        onChange={(e) => setAmendValue(e.target.value)}
                        className={`${inputCls} w-full`}
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handlers.proposeItemAmendment(item.itemId)}
                          disabled={!amendValue.trim() || busyKey === `amend:${item.itemId}`}
                          className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                        >
                          Propose Change
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenAmendItem(null);
                            setAmendValue("");
                          }}
                          className="rounded-md border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink-soft"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAmendItem(item.itemId);
                        setAmendField("buyer_receives");
                        setAmendValue("");
                      }}
                      className="flex items-center gap-1 text-xs font-semibold text-ink-soft hover:text-brand-strong"
                    >
                      <Pencil size={12} /> Propose a change
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}

const ITEM_PILL_TONE: Record<ItemStatus, PillTone> = {
  not_started: "neutral",
  in_progress: "gold",
  submitted: "info",
  received: "brand",
  accepted: "brand",
};

function ItemStatusPill({ status }: { status: ItemStatus }) {
  return (
    <Pill tone={ITEM_PILL_TONE[status]} done={status === "accepted" || status === "received"}>
      {ITEM_STATUS_LABEL[status].label}
    </Pill>
  );
}

function AmendmentRow({
  amendment,
  viewerSide,
  busyKey,
  onDecide,
}: {
  amendment: TransferAmendment;
  viewerSide: "buyer" | "seller";
  busyKey: string | null;
  onDecide: (id: string, accept: boolean) => void;
}) {
  const fieldLabel = AMENDMENT_FIELD_LABEL[amendment.field] ?? amendment.field;
  return (
    <div className="rounded-xl border border-rule bg-paper-raised p-3 text-[0.82rem]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink-soft">
          {fieldLabel} - {amendment.proposedByName} proposed
        </span>
        {amendment.status !== "pending" && (
          <Pill tone={amendment.status === "accepted" ? "brand" : "danger"} done={amendment.status === "accepted"}>{amendment.status === "accepted" ? "Accepted" : "Declined"}</Pill>
        )}
      </div>
      <p className="mt-1 text-ink-faint">
        {amendment.originalValue ? <span className="line-through">{amendment.originalValue}</span> : null} <span className="text-ink">→ {amendment.proposedValue}</span>
      </p>
      {viewerSide === "buyer" && amendment.status === "pending" && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => onDecide(amendment.id, true)}
            disabled={busyKey === `decide:${amendment.id}`}
            className="flex items-center gap-1 rounded-md bg-brand px-2.5 py-1 font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            <Check size={11} /> Accept
          </button>
          <button
            type="button"
            onClick={() => onDecide(amendment.id, false)}
            disabled={busyKey === `decide:${amendment.id}`}
            className="flex items-center gap-1 rounded-md border border-rule-strong px-2.5 py-1 font-semibold text-ink-soft"
          >
            <X size={11} /> Decline
          </button>
        </div>
      )}
    </div>
  );
}

function PostSaleSupportSection({
  data,
  room,
  busyKey,
  handlers,
  openAmendItem,
  setOpenAmendItem,
  amendValue,
  setAmendValue,
}: {
  data: TransferRoomData;
  room: TransferRoomState;
  busyKey: string | null;
  handlers: Handlers;
  openAmendItem: string | "support" | null;
  setOpenAmendItem: (v: string | "support" | null) => void;
  amendValue: string;
  setAmendValue: (v: string) => void;
}) {
  if (!room.support) return null;
  const isSeller = data.viewerSide === "seller";
  const canAmend = !CLOSED_STAGES.has(room.stage);
  const supportAmendments = room.amendments.filter((a) => a.itemId === null);
  const statusLabel = room.support.status === "active" ? "Active" : room.support.status === "completed" ? "Completed" : "Not Started";
  const statusTone: PillTone = room.support.status === "active" ? "brand" : room.support.status === "completed" ? "brand" : "neutral";

  return (
    <SectionCard icon={LifeBuoy} title="Post-Sale Support" aside={<Pill tone={statusTone} done={room.support.status === "completed"}>{statusLabel}</Pill>}>
      <p className="text-[0.95rem] leading-[1.7] text-ink-soft">{room.support.terms || "No post-sale support terms were listed for this order."}</p>
      {room.support.startDate && <p className="mt-2 text-xs text-ink-faint">Started {formatDate(room.support.startDate)}</p>}

      {supportAmendments.length > 0 && (
        <div className="mt-3 flex flex-col gap-2 border-t border-rule pt-3">
          {supportAmendments.map((a) => (
            <AmendmentRow key={a.id} amendment={a} viewerSide={data.viewerSide} busyKey={busyKey} onDecide={handlers.decide} />
          ))}
        </div>
      )}

      {isSeller && canAmend && (
        <div className="mt-3 border-t border-rule pt-3">
          {openAmendItem === "support" ? (
            <div className="flex flex-col gap-2">
              <textarea
                rows={2}
                placeholder="Proposed new support terms"
                value={amendValue}
                onChange={(e) => setAmendValue(e.target.value)}
                className={`${inputCls} w-full`}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handlers.proposeSupportAmendment}
                  disabled={!amendValue.trim() || busyKey === "amend:support"}
                  className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  Propose Change
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenAmendItem(null);
                    setAmendValue("");
                  }}
                  className="rounded-md border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink-soft"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpenAmendItem("support");
                setAmendValue("");
              }}
              className="flex items-center gap-1 text-xs font-semibold text-ink-soft hover:text-brand-strong"
            >
              <Pencil size={12} /> Propose a change
            </button>
          )}
        </div>
      )}
    </SectionCard>
  );
}

// Nov 28, 2026 ("phone version e message send korar option sohoje khuje
// pawa jaina"): on phones the message box sat near the bottom of a long
// page. It now comes right after the assets, and a floating "Message"
// button jumps to it and focuses the input. The button hides itself while
// the message box is already on screen.
function MobileMessageFab({ otherName, raised }: { otherName: string; raised: boolean }) {
  const [composerVisible, setComposerVisible] = useState(false);
  useEffect(() => {
    const el = document.getElementById("mobile-composer");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setComposerVisible(entry.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (composerVisible) return null;
  const first = otherName.trim().split(/\s+/)[0] || "them";
  return (
    <button
      type="button"
      onClick={() => {
        const box = document.getElementById("mobile-composer");
        box?.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(() => box?.querySelector("input")?.focus({ preventScroll: true }), 450);
      }}
      className={`fixed right-4 z-30 flex items-center gap-2 rounded-full bg-[#0B1324] py-3 pl-4 pr-5 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(11,19,36,0.7)] ring-1 ring-white/10 active:scale-[0.98] md:hidden ${
        raised ? "bottom-24" : "bottom-5"
      }`}
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <MessagesSquare size={17} className="text-emerald-300" />
      Message {first}
    </button>
  );
}

function MessagesSection({
  composerId,
  messages,
  myUserId,
  messageBody,
  setMessageBody,
  busyKey,
  handlers,
}: {
  composerId?: string;
  messages: TransferMessage[];
  myUserId: string | null;
  messageBody: string;
  setMessageBody: (v: string) => void;
  busyKey: string | null;
  handlers: Handlers;
}) {
  // Auto-scroll to the newest message — without this, a message that
  // arrives live (see the realtime subscription in TransferRoomView above)
  // would render below the fold of this section's own scroll area rather
  // than where the reader is actually looking.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  // Read receipt (2026-09-12 request): only the last message I sent shows
  // a "Seen" label once its read_at is set, matching the same convention
  // used in the general Messages inbox (MessagesPanel.tsx).
  const lastMineId = [...messages].reverse().find((m) => m.senderId === myUserId)?.id;

  return (
    <SectionCard
      icon={MessagesSquare}
      title="Deal Messages"
      aside={messages.length > 0 ? <span className="shrink-0 rounded-full bg-paper-sunk px-2.5 py-1 text-[0.75rem] font-semibold tabular-nums text-ink-soft ring-1 ring-inset ring-rule">{messages.length}</span> : null}
    >
      {messages.length === 0 ? (
        <div className="mb-4 rounded-xl border border-dashed border-rule bg-paper px-4 py-8 text-center text-sm text-ink-faint">
          No messages yet. Questions about the transfer go here.
        </div>
      ) : (
        <div ref={listRef} className="mb-4 flex max-h-[28rem] flex-col gap-3 overflow-y-auto rounded-xl bg-paper-sunk/60 p-3 md:p-4">
          {messages.map((m) => {
            const mine = m.senderId === myUserId;
            return (
              <div key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                <Avatar name={m.senderName} tone={mine ? "brand" : "light"} />
                <div className={`flex max-w-[82%] flex-col ${mine ? "items-end" : "items-start"}`}>
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-[0.92rem] leading-[1.6] shadow-[0_1px_2px_rgba(11,19,36,0.06)] ${
                      mine ? "rounded-br-md bg-[#0B1324] text-white" : "rounded-bl-md border border-rule bg-paper-raised text-ink"
                    }`}
                  >
                    {!mine && <p className="mb-0.5 text-[0.78rem] font-semibold text-brand-hover">{m.senderName}</p>}
                    <p className="whitespace-pre-wrap break-words">
                      <Linkified text={m.body} />
                    </p>
                  </div>
                  <span className="mt-1 px-1 text-[0.72rem] tabular-nums text-ink-faint">
                    {formatDateTime(m.createdAt)}
                    {m.id === lastMineId && m.readAt && " · Seen"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div id={composerId} className="flex scroll-mt-24 gap-2">
        <input
          placeholder="Write a message…"
          value={messageBody}
          onChange={(e) => setMessageBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && messageBody.trim()) handlers.sendMessage();
          }}
          className="min-w-0 flex-1 rounded-xl border border-rule-strong bg-paper px-3.5 py-3 text-base text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 md:py-2.5 md:text-sm"
        />
        <button
          type="button"
          onClick={handlers.sendMessage}
          disabled={!messageBody.trim() || busyKey === "message"}
          aria-label="Send message"
          className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
        >
          <Send size={16} />
          <span>Send</span>
        </button>
      </div>
    </SectionCard>
  );
}

function ActivityHistorySection({ room }: { room: TransferRoomState }) {
  return (
    <SectionCard icon={History} title="Activity History">
      {room.events.length === 0 ? (
        <p className="text-sm text-ink-faint">No activity yet.</p>
      ) : (
        <ol className="relative">
          {room.events.map((e, i) => (
            <li key={e.id} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < room.events.length - 1 && <span aria-hidden className="absolute left-[7px] top-4 h-full w-px bg-rule" />}
              <span
                className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-[3px] ${
                  i === 0 ? "border-brand bg-paper-raised" : "border-rule-strong bg-paper-raised"
                }`}
              />
              <div className="min-w-0">
                <p className="text-[0.92rem] leading-snug text-ink-soft">
                  <span className="font-semibold text-ink">{e.actorName}</span> {formatEventType(e.eventType)}
                  {e.reason ? ` - ${e.reason}` : ""}
                </p>
                <p className="mt-1 text-[0.75rem] tabular-nums text-ink-faint">{formatDateTime(e.createdAt)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}

function OrderSummaryCard({ data }: { data: TransferRoomData }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-16px_rgba(11,19,36,0.18)]">
      <div className="border-b border-rule bg-paper-sunk/60 px-5 py-4">
        <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-ink-faint">Order Summary</h3>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-[1.9rem] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink">{fmtUSD(data.amount)}</span>
          <Pill tone={ORDER_STATUS_TONE[data.orderStatus] ?? "neutral"} done={data.orderStatus === "completed"}>
            {statusLabel(data.orderStatus)}
          </Pill>
        </div>
      </div>
      <dl className="flex flex-col gap-3.5 px-5 py-4 text-[0.9rem]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-faint">Buyer</dt>
          <dd className="flex min-w-0 items-center gap-2 text-right font-medium text-ink">
            <span className="truncate">{data.buyerName}</span>
            <Avatar name={data.buyerName} />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-faint">Seller</dt>
          <dd className="flex min-w-0 items-center gap-2 text-right font-medium text-ink">
            <span className="truncate">{data.sellerName}</span>
            <Avatar name={data.sellerName} />
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-faint">Order date</dt>
          <dd className="text-right font-medium tabular-nums text-ink">{fmtOrderDate(data.orderDate)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-faint">Order ID</dt>
          <dd className="text-right font-medium tabular-nums text-ink">#{data.orderId.slice(0, 8).toUpperCase()}</dd>
        </div>
      </dl>
      <div className="px-5 pb-5">
        <Link
          href={`/dashboard/receipt/${data.orderId}`}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rule-strong px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-brand hover:bg-brand-soft/40"
        >
          <Receipt size={15} /> View Receipt
        </Link>
      </div>
    </div>
  );
}

function ReportIssueModal({
  items,
  category,
  setCategory,
  itemId,
  setItemId,
  explanation,
  setExplanation,
  busy,
  onCancel,
  onSubmit,
}: {
  items: TransferAssetItem[];
  category: string;
  setCategory: (v: string) => void;
  itemId: string;
  setItemId: (v: string) => void;
  explanation: string;
  setExplanation: (v: string) => void;
  busy: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-[#0B1324]/50 backdrop-blur-[2px]" onClick={busy ? undefined : onCancel} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-issue-heading"
        className="absolute left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-rule bg-paper-raised p-6 shadow-[0_24px_60px_-20px_rgba(15,23,41,0.45)]"
      >
        <h3 id="report-issue-heading" className="text-lg font-semibold text-ink">
          Report an Issue
        </h3>
        <p className="mt-1 text-xs text-ink-faint">This goes to a Durqo admin for review - funds stay held until it&apos;s resolved.</p>

        <div className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink-soft">Which asset (optional)</span>
            <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={inputCls}>
              <option value="">General issue with this order</option>
              {items.map((i) => (
                <option key={i.itemId} value={i.itemId}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink-soft">Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {ISSUE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink-soft">Explain what happened</span>
            <textarea rows={4} value={explanation} onChange={(e) => setExplanation(e.target.value)} className={`${inputCls} w-full`} />
          </label>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-rule-strong px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-paper-sunk disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={busy || !explanation.trim()}
            className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Submitting…" : "Submit Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
