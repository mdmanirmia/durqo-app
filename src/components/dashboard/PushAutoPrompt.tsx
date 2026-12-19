"use client";

// Dec 19, 2026 ("user der kono control charai eita on kore dile valo hoi"):
// turn push notifications on for every signed-in user, as far as browsers
// allow. Browsers never let a site enable notifications without the
// person's own "Allow" tap, so:
// - permission already granted (any earlier Allow) -> subscribe silently,
//   no UI at all;
// - permission not asked yet -> first visit on a device: a full-screen
//   step; after that a one-tap corner prompt on dashboard pages, shown
//   again on the next visit until they allow (no off switch on our side);
// - blocked in the browser -> nothing we can do; stay quiet.

import { useEffect, useState } from "react";
import { BellRing, MessageCircle, Smartphone } from "lucide-react";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public-key";
import { savePushSubscription } from "@/lib/actions/push-subscriptions";

const SNOOZE_KEY = "durqo:push-prompt-snoozed";
// Set once the full-screen first-visit step has been shown on this device.
const INTRO_KEY = "durqo:push-intro-seen";

function key(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function subscribe() {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID_PUBLIC_KEY) }));
  await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent);
}

export default function PushAutoPrompt() {
  const [show, setShow] = useState<false | "intro" | "card">(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      // Already allowed: (re)subscribe silently so this device is saved.
      void subscribe().catch(() => {});
      return;
    }
    if (Notification.permission !== "default") return;
    let snoozed = false;
    try {
      snoozed = window.sessionStorage.getItem(SNOOZE_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (snoozed) return;
    let introSeen = true;
    try {
      introSeen = window.localStorage.getItem(INTRO_KEY) === "1";
    } catch {
      /* ignore */
    }
    // Dec 19: the first dashboard visit on a device (right after signing
    // up) gets a full-screen step; later visits get the small corner card.
    const t = window.setTimeout(() => setShow(introSeen ? "card" : "intro"), introSeen ? 1200 : 400);
    return () => window.clearTimeout(t);
  }, []);

  if (!show) return null;

  function later() {
    setShow(false);
    try {
      window.localStorage.setItem(INTRO_KEY, "1");
      window.sessionStorage.setItem(SNOOZE_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  async function allow() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") await subscribe();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
      setShow(false);
      try {
        window.localStorage.setItem(INTRO_KEY, "1");
      } catch {
        /* ignore */
      }
    }
  }

  if (show === "intro") {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="push-intro-title"
        className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0B1324]/70 backdrop-blur-sm sm:items-center sm:p-6"
      >
        <div className="relative flex max-h-full w-full flex-col overflow-y-auto bg-paper-raised sm:max-w-[440px] sm:rounded-3xl sm:shadow-[0_30px_80px_-20px_rgba(11,19,36,0.55)] max-sm:min-h-[100dvh]">
          <div className="relative overflow-hidden bg-[#0B1324] px-6 pb-10 pt-12 text-center sm:rounded-t-3xl sm:pt-10">
            <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-emerald-500/25 blur-3xl" />
            <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
              <BellRing size={30} className="text-emerald-400" />
            </span>
            {/* Illustrative example of what the notification looks like. */}
            <div className="relative mx-auto mt-7 max-w-[300px] rounded-2xl bg-white/95 p-3 text-left shadow-[0_12px_30px_-10px_rgba(0,0,0,0.5)]">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span className="grid h-5 w-5 place-items-center rounded-md bg-[#0B1324] text-[10px] font-bold text-emerald-400">d</span>
                Durqo
                <span className="ml-auto font-medium normal-case tracking-normal">now</span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">A buyer is waiting for your reply</p>
              <p className="mt-0.5 line-clamp-1 text-[13px] text-slate-600">&ldquo;Hi, is this business still available?&rdquo;</p>
            </div>
          </div>

          <div className="flex flex-1 flex-col px-6 pb-8 pt-7 sm:px-8">
            <h2 id="push-intro-title" className="text-center text-2xl font-bold tracking-tight text-ink">
              Don&rsquo;t miss a message
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-ink-soft">
              Turn on notifications so buyers and sellers never wait on you. We only notify you when a message has been
              waiting an hour for your reply.
            </p>
            <ul className="mx-auto mt-5 w-full max-w-sm space-y-2.5 text-sm text-ink-soft">
              <li className="flex items-center gap-3">
                <MessageCircle size={17} className="shrink-0 text-emerald-600" />
                Only for unanswered messages &mdash; no promotions
              </li>
              <li className="flex items-center gap-3">
                <Smartphone size={17} className="shrink-0 text-emerald-600" />
                Works on this phone or computer, even when Durqo is closed
              </li>
            </ul>
            <div className="mt-auto pt-8">
              <button
                type="button"
                onClick={allow}
                disabled={busy}
                className="w-full rounded-xl bg-brand py-3.5 text-base font-semibold text-white shadow-[0_10px_24px_-10px_rgba(16,185,129,0.8)] transition hover:bg-brand-hover disabled:opacity-60"
              >
                {busy ? "Turning on…" : "Turn on notifications"}
              </button>
              <button
                type="button"
                onClick={later}
                className="mt-3 w-full py-2 text-sm font-medium text-ink-faint hover:text-ink"
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-20 z-[70] mx-auto max-w-md rounded-2xl border border-rule bg-paper-raised p-4 shadow-[var(--shadow-lift)] md:bottom-6 md:left-auto md:right-6 md:mx-0">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <BellRing size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Don&rsquo;t miss a message</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
            Allow notifications and we&rsquo;ll alert you on this device when a buyer or seller has been waiting an hour for your reply.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={allow}
              disabled={busy}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {busy ? "Allowing…" : "Allow notifications"}
            </button>
            <button
              type="button"
              onClick={later}
              className="text-sm font-semibold text-ink-faint hover:text-ink"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
