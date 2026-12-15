"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { ArrowLeft, Check, CheckCheck, MessagesSquare, Send } from "lucide-react";
import DashboardShell, { DashboardNavItem } from "./DashboardShell";
import { createClient } from "@/lib/supabase/client";
import {
  getConversations,
  getThread,
  sendMessage,
  markThreadRead,
  getNewConversationInfo,
  type ConversationSummary,
  type MessageRow,
  type ThreadTarget,
} from "@/lib/data/messages.client";

function timeLabel(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Nov 28, 2026 ("ekhon message er o thik koro ei rokom sundor vabe"): same
// look as the redesigned Transfer Room. Presentation only; loading,
// realtime delivery, read receipts and sending are unchanged.
function clockLabel(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span
      className={clsx(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#14213D] to-[#0B1324] font-semibold text-white ring-2 ring-paper-raised",
        size === "sm" ? "h-8 w-8 text-[0.66rem]" : "h-10 w-10 text-[0.75rem]"
      )}
    >
      {initials(name)}
    </span>
  );
}

function Linkified({ text, mine }: { text: string; mine: boolean }) {
  const parts = text.split(/(https?:\/\/[^\s|]+)/g);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={clsx("break-all font-medium underline underline-offset-2", mine ? "text-emerald-300" : "text-brand-hover")}
          >
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export default function MessagesPanel({
  title,
  nav,
  switchHref,
  switchLabel,
}: {
  title: string;
  nav: DashboardNavItem[];
  switchHref: string;
  switchLabel: string;
}) {
  const params = useSearchParams();
  const [myId, setMyId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [selected, setSelected] = useState<ThreadTarget | null>(null);
  // 2026-09-12 dashboard audit fix: below `sm` this panel used to just stack
  // the conversation list and the open thread in one unbounded column — no
  // height limit, no back button, so reaching the thread meant scrolling
  // past the entire list first, and there was no way back to the list short
  // of scrolling back up. Below `sm` now shows exactly one of the two
  // panes, toggled by this flag, inside a viewport-relative bounded height
  // (see the container className below) — a normal single-pane chat view.
  // Left false on the initial "just open the first conversation" default so
  // a plain visit to Messages still lands on the list first, same as a
  // buyer opening WhatsApp; true is only set here for the ?with= deep-link
  // case below (arriving specifically "to message this seller"), and
  // whenever a conversation is actually tapped.
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [thread, setThread] = useState<MessageRow[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Auto-scroll to the newest message — without this, a message delivered
  // live (see the realtime subscription below) could land below the fold
  // of this scroll area instead of where the reader is looking.
  const threadEndRef = useRef<HTMLDivElement>(null);

  const refreshConversations = useCallback(async () => {
    const convos = await getConversations();
    setConversations(convos);
    return convos;
  }, []);

  // Initial load: who am I, my conversation list, and — if we arrived via a
  // "Chat with Seller" deep link (?with=<userId>&listing=<listingId>) —
  // select or create that thread.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      let currentUserId: string | null = null;
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        currentUserId = data.user?.id ?? null;
        if (!cancelled) setMyId(currentUserId);
      }

      const convos = await refreshConversations();
      if (cancelled) return;

      // 2026-12-15: never open a thread with yourself (e.g. a seller's own
      // "Chat with Seller" link); fall back to the normal inbox view.
      const rawWithId = params.get("with");
      const withId = rawWithId && rawWithId !== currentUserId ? rawWithId : null;
      const listingId = params.get("listing") ?? "";
      if (withId) {
        const existing = convos.find((c) => c.otherUserId === withId && c.listingId === listingId);
        if (existing) {
          setSelected(existing);
          setMobileShowThread(true);
        } else {
          const info = await getNewConversationInfo(withId, listingId);
          if (!cancelled && info) {
            setSelected(info);
            setMobileShowThread(true);
          }
        }
      } else if (convos.length > 0) {
        setSelected(convos[0]);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  // Real-time delivery (2026-09-12 request): without this, the OTHER
  // party in a conversation only ever saw a new message after manually
  // reloading the page — sendMessage()'s own re-fetch above only updates
  // the sender's own view. Requires `messages` to be in the
  // `supabase_realtime` publication (migration 040); RLS's own
  // messages_select_involved policy is what keeps this scoped to rows this
  // user is actually allowed to see, same as everywhere else Realtime is
  // used in this app. Deliberately never plays a notification sound here —
  // DashboardShell (which wraps this whole panel, see the render below)
  // already owns that for the general Messages inbox so it can be heard
  // from any dashboard page, not just this one; doing it here too would
  // double it up whenever this page happens to be open.
  useEffect(() => {
    if (!myId) return;
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel(`messages-inbox-${myId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${myId}` },
        (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            recipient_id: string;
            body: string;
            created_at: string;
            read_at: string | null;
            listing_id: string | null;
          };
          const matchesOpenThread =
            selected && selected.otherUserId === row.sender_id && (selected.listingId || "") === (row.listing_id || "");
          if (matchesOpenThread) {
            setThread((prev) => {
              if (prev && prev.some((m) => m.id === row.id)) return prev;
              const incoming: MessageRow = {
                id: row.id,
                senderId: row.sender_id,
                recipientId: row.recipient_id,
                body: row.body,
                createdAt: row.created_at,
                readAt: row.read_at,
              };
              return [...(prev ?? []), incoming];
            });
            // Already visible on screen — mark it read right away rather
            // than leaving it unread until the thread is reselected.
            markThreadRead(row.sender_id, row.listing_id ?? "").then(refreshConversations);
          } else {
            refreshConversations();
          }
        }
      )
      .on(
        // Read receipts (2026-09-12 request): when the OTHER person opens
        // this thread, their markThreadRead() call fires an UPDATE on the
        // messages I sent them (setting read_at) — this is what lets the
        // "Seen" label under my own last message appear live, without me
        // needing to reload. Requires the messages_update_recipient policy
        // to actually exist (migration 041 — see that file for the bug
        // this fixes: it was written back in migration 004 but never
        // actually applied, so read_at was never getting set at all).
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `sender_id=eq.${myId}` },
        (payload) => {
          const row = payload.new as { id: string; read_at: string | null };
          setThread((prev) => (prev ? prev.map((m) => (m.id === row.id ? { ...m, readAt: row.read_at } : m)) : prev));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [myId, selected, refreshConversations]);

  // Load the selected thread's messages and mark it read. When nothing is
  // selected there's nothing to fetch — `thread` just keeps its last value,
  // which is fine since it's never rendered while `selected` is null (the
  // "select a conversation" placeholder shows instead).
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    getThread(selected.otherUserId, selected.listingId).then((data) => {
      if (cancelled) return;
      setThread(data);
      markThreadRead(selected.otherUserId, selected.listingId).then(() => {
        if (!cancelled) refreshConversations();
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selected, refreshConversations]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "end" });
  }, [thread]);

  async function handleSend() {
    const body = draft.trim();
    if (!body || !selected || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await sendMessage({ recipientId: selected.otherUserId, listingId: selected.listingId, body });
      setDraft("");
      const [freshThread] = await Promise.all([getThread(selected.otherUserId, selected.listingId), refreshConversations()]);
      setThread(freshThread);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Couldn't send that - please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <DashboardShell title={title} nav={nav} switchHref={switchHref} switchLabel={switchLabel}>
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.015em] text-ink md:text-2xl">Messages</h2>
          {conversations && conversations.length > 0 && (
            <p className="mt-1 text-sm text-ink-faint">
              {conversations.length} conversation{conversations.length === 1 ? "" : "s"}
              {conversations.some((c) => c.unreadCount > 0) && (
                <>
                  {" · "}
                  <span className="font-semibold text-brand-hover">
                    {conversations.reduce((n, c) => n + c.unreadCount, 0)} unread
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      </div>

      {/* Nov 4, 2026 ("message send option dekha jassena, screen e niche jete
          hosse"): the panel height follows the window so the reply box stays
          on screen on shorter laptop displays (was a fixed 520px). */}
      {conversations === null ? (
        <div className="grid h-[50vh] place-items-center rounded-2xl border border-rule bg-paper-raised text-sm text-ink-faint">Loading&hellip;</div>
      ) : conversations.length === 0 && !selected ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-rule-strong bg-paper-raised px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#0B1324] text-white">
            <MessagesSquare size={20} />
          </span>
          <p className="max-w-sm text-sm leading-relaxed text-ink-soft">No conversations yet - message a seller from any listing page to start one.</p>
        </div>
      ) : (
        <div className="grid h-[calc(100dvh-210px)] min-h-[440px] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_12px_32px_-18px_rgba(11,19,36,0.22)] sm:h-[clamp(440px,calc(100dvh-280px),700px)] sm:grid-cols-[300px_1fr] sm:grid-rows-[minmax(0,1fr)] lg:grid-cols-[340px_1fr]">
          {/* Conversation list — below sm, hidden once a thread is open
              (mobileShowThread); always visible at sm+ regardless. */}
          <div className={clsx("min-h-0 flex-col border-rule bg-paper-raised sm:flex sm:border-r", mobileShowThread ? "hidden" : "flex")}>
            <div className="flex items-center justify-between border-b border-rule px-4 py-3.5">
              <span className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-ink-faint">Conversations</span>
              <span className="rounded-full bg-paper-sunk px-2 py-0.5 text-[0.72rem] font-semibold tabular-nums text-ink-soft ring-1 ring-inset ring-rule">
                {conversations.length}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {conversations.map((c) => {
                const active = selected?.otherUserId === c.otherUserId && selected?.listingId === c.listingId;
                const unread = c.unreadCount > 0;
                return (
                  <button
                    key={`${c.listingId}:${c.otherUserId}`}
                    type="button"
                    onClick={() => {
                      setSelected(c);
                      setMobileShowThread(true);
                    }}
                    className={clsx(
                      "relative mb-1 flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors last:mb-0",
                      active ? "bg-brand-soft/70 ring-1 ring-inset ring-brand/20" : "hover:bg-paper-sunk"
                    )}
                  >
                    {active && <span aria-hidden className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-brand" />}
                    <Avatar name={c.otherUserName} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={clsx("truncate text-[0.92rem] text-ink", unread ? "font-bold" : "font-semibold")}>{c.otherUserName}</span>
                        <span className={clsx("shrink-0 text-[0.7rem] tabular-nums", unread ? "font-semibold text-brand-hover" : "text-ink-faint")}>
                          {timeLabel(c.lastMessageAt)}
                        </span>
                      </div>
                      <span className="mt-0.5 block truncate text-[0.75rem] font-medium text-brand-hover">{c.listingTitle}</span>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className={clsx("line-clamp-1 text-[0.82rem]", unread ? "font-medium text-ink" : "text-ink-faint")}>{c.lastMessage}</span>
                        {unread && (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[0.68rem] font-bold leading-none text-white">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Thread — below sm, hidden until a conversation is tapped; the
              back button here (sm:hidden) is the only way to return to the
              list on a phone. Always visible at sm+ alongside the list. */}
          {/* Nov 28, 2026: on phones an open conversation fills the screen,
              like a chat app, so the reply box is always visible above the
              keyboard and the dashboard's bottom menu. */}
          <div
            className={clsx(
              "min-h-0 flex-col sm:static sm:z-auto sm:flex sm:bg-transparent",
              mobileShowThread ? "fixed inset-0 z-[70] flex bg-paper-raised" : "hidden"
            )}
          >
            {!selected ? (
              <div className="flex flex-grow flex-col items-center justify-center gap-3 bg-paper-sunk/40 p-6 text-sm text-ink-faint">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-paper-raised text-ink-soft ring-1 ring-rule">
                  <MessagesSquare size={20} />
                </span>
                Select a conversation
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 border-b border-rule bg-paper-raised px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    className="-ml-1 shrink-0 rounded-lg p-1.5 text-ink-soft hover:bg-paper-sunk sm:hidden"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <Avatar name={selected.otherUserName} />
                  <div className="min-w-0">
                    <p className="truncate text-[0.98rem] font-semibold tracking-[-0.01em] text-ink">{selected.otherUserName}</p>
                    <p className="truncate text-[0.78rem] font-medium text-brand-hover">{selected.listingTitle}</p>
                  </div>
                </div>

                <div className="flex min-h-0 flex-grow flex-col gap-1 overflow-y-auto bg-[linear-gradient(180deg,var(--paper-sunk),var(--paper))] px-3 py-4 sm:px-6 sm:py-5">
                  {thread === null ? (
                    <p className="m-auto text-sm text-ink-faint">Loading&hellip;</p>
                  ) : thread.length === 0 ? (
                    <div className="m-auto flex flex-col items-center gap-2 text-center text-sm text-ink-faint">
                      <Avatar name={selected.otherUserName} />
                      No messages yet - say hello.
                    </div>
                  ) : (
                    thread.map((m, i) => {
                      const mine = m.senderId === myId;
                      // Read receipt (2026-09-12 request): only the very
                      // last message I sent shows a "Seen" label, once its
                      // read_at is set — matching the common chat-app
                      // convention of marking just the latest bubble in a
                      // run rather than every single message.
                      const isLastMineMessage = mine && i === thread.length - 1;
                      const prev = thread[i - 1];
                      const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                      const grouped = !newDay && prev && prev.senderId === m.senderId;
                      return (
                        <div key={m.id}>
                          {newDay && (
                            <div className="my-3 flex items-center gap-3 first:mt-0">
                              <span className="h-px flex-1 bg-rule" />
                              <span className="rounded-full bg-paper-raised px-3 py-1 text-[0.7rem] font-semibold text-ink-faint ring-1 ring-inset ring-rule">
                                {dayLabel(m.createdAt)}
                              </span>
                              <span className="h-px flex-1 bg-rule" />
                            </div>
                          )}
                          <div className={clsx("flex items-end gap-2", mine ? "flex-row-reverse" : "", grouped ? "mt-0.5" : "mt-2.5")}>
                            {!mine && (grouped ? <span className="w-8 shrink-0" /> : <Avatar name={selected.otherUserName} size="sm" />)}
                            <div className={clsx("flex max-w-[78%] flex-col", mine ? "items-end" : "items-start")}>
                              <div
                                className={clsx(
                                  "whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[0.92rem] leading-[1.55] shadow-[0_1px_2px_rgba(11,19,36,0.06)]",
                                  mine ? "rounded-br-md bg-[#0B1324] text-white" : "rounded-bl-md border border-rule bg-paper-raised text-ink"
                                )}
                              >
                                <Linkified text={m.body} mine={mine} />
                              </div>
                              {/* Nov 15, 2026 ("message send korar por seen na howa
                                  porjonto Unseen dekhabe status and seen korle Seen
                                  dekhabe... grammar or word thik kore"): the latest
                                  message I sent always shows its status: "Sent"
                                  (one tick) until the other person opens the
                                  conversation, then "Seen" (two green ticks). It
                                  flips live via the read_at realtime update above. */}
                              <span className="mt-1 flex items-center gap-1 px-1 text-[0.7rem] tabular-nums text-ink-faint" title={timeLabel(m.createdAt)}>
                                {clockLabel(m.createdAt)}
                                {isLastMineMessage && (
                                  <>
                                    <span aria-hidden>·</span>
                                    {m.readAt ? (
                                      <span className="flex items-center gap-0.5 font-semibold text-brand-hover" title={`Seen ${timeLabel(m.readAt)}`}>
                                        <CheckCheck size={12} strokeWidth={2.5} />
                                        Seen
                                      </span>
                                    ) : (
                                      <span className="flex items-center gap-0.5" title="Sent, not seen yet">
                                        <Check size={12} strokeWidth={2.5} />
                                        Sent
                                      </span>
                                    )}
                                  </>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={threadEndRef} />
                </div>

                <div className="border-t border-rule bg-paper-raised p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4">
                  {sendError && <p className="mb-2 text-xs text-danger">{sendError}</p>}
                  <div className="flex gap-2">
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="Write a message…"
                      className="min-w-0 flex-grow rounded-xl border border-rule-strong bg-paper px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint focus:border-brand focus:ring-4 focus:ring-brand/10 sm:py-2.5 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={sending || !draft.trim()}
                      aria-label="Send"
                      className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-[0_6px_16px_-8px_rgba(16,185,129,0.8)] transition-colors hover:bg-brand-hover disabled:opacity-50 disabled:shadow-none"
                    >
                      <Send size={16} />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
