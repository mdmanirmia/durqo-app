"use client";

// Dec 19, 2026 ("user der kono control charai eita on kore dile valo hoi"):
// turn push notifications on for every signed-in user, as far as browsers
// allow. Browsers never let a site enable notifications without the
// person's own "Allow" tap, so:
// - permission already granted (any earlier Allow) -> subscribe silently,
//   no UI at all;
// - permission not asked yet -> a one-tap prompt on dashboard pages, shown
//   again on the next visit until they allow (no off switch on our side);
// - blocked in the browser -> nothing we can do; stay quiet.

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public-key";
import { savePushSubscription } from "@/lib/actions/push-subscriptions";

const SNOOZE_KEY = "durqo:push-prompt-snoozed";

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
  const [show, setShow] = useState(false);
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
    const t = window.setTimeout(() => setShow(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  if (!show) return null;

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
              onClick={() => {
                setShow(false);
                try {
                  window.sessionStorage.setItem(SNOOZE_KEY, "1");
                } catch {
                  /* ignore */
                }
              }}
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
