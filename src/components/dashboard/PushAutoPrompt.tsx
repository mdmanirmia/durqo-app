"use client";

// Dec 19, 2026 ("user der kono control charai eita on kore dile valo hoi"):
// turn push notifications on for every signed-in user, as far as browsers
// allow. Browsers never let a site enable notifications without the
// person's own "Allow" tap, so:
// - permission already granted (any earlier Allow) -> subscribe silently,
//   no UI at all;
// - permission not asked yet -> a full-screen step once per visit, on
//   the first 10 visits on this device (see below); earlier note: shown
//   again on the next visit until they allow (no off switch on our side);
// - blocked in the browser -> nothing we can do; stay quiet.

import { useEffect, useState } from "react";
import { BellRing, MessageCircle, Smartphone } from "lucide-react";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public-key";
import { savePushSubscription } from "@/lib/actions/push-subscriptions";

const SNOOZE_KEY = "durqo:push-prompt-snoozed";
// How many visits the full-screen step has been shown on this device.
const COUNT_KEY = "durqo:push-intro-count";
const MAX_SHOWS = 10;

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
  const [show, setShow] = useState<false | "intro">(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      // Already allowed: (re)subscribe silently so this device is saved.
      void subscribe().catch(() => {});
      return;
    }
    if (Notification.permission !== "default") return;
    // Dec 19 ("prothom 10 bar login korlei eita dekhabe. 10 bar par hole
    // nah"): the full-screen step shows once per visit (browser session),
    // on the first 10 visits on this device. After 10 we stop asking; the
    // Account page button still lets them turn it on.
    let count = 0;
    try {
      if (window.sessionStorage.getItem(SNOOZE_KEY) === "1") return;
      count = Number(window.localStorage.getItem(COUNT_KEY) ?? "0") || 0;
      if (count >= MAX_SHOWS) return;
    } catch {
      return;
    }
    const t = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(SNOOZE_KEY, "1");
        window.localStorage.setItem(COUNT_KEY, String(count + 1));
      } catch {
        /* ignore */
      }
      setShow("intro");
    }, 400);
    return () => window.clearTimeout(t);
  }, []);

  if (!show) return null;

  function later() {
    setShow(false);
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
    }
  }

  {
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

  return null;
}
