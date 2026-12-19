"use client";

// Dec 19, 2026 ("push notification on koro apatoto"): lets a user turn on
// phone/browser notifications for message reminders. Shown on the Account
// page; the automatic prompt is PushAutoPrompt (in DashboardShell).

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public-key";
import { savePushSubscription, sendTestPush } from "@/lib/actions/push-subscriptions";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

async function detectState(): Promise<State> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub && Notification.permission === "granted" ? "on" : "off";
}

export default function PushNotificationsCard() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    detectState().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await savePushSubscription(json, navigator.userAgent);
      setState("on");
      setNote("Notifications are on for this device.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't turn on notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setNote(null);
    try {
      await sendTestPush();
      setNote("Test notification sent. It should appear in a few seconds.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't send the test.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 max-w-xl rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <BellRing size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Phone notifications</p>
          <p className="mt-0.5 text-sm text-ink-soft">
            Get a notification on this phone or computer when a message has been waiting for your reply for an hour. Turn it on in each device you use.
          </p>
          <p className="mt-3 text-sm">
            Status on this device:{" "}
            <span className="font-semibold text-ink">
              {state === "loading"
                ? "checking…"
                : state === "on"
                  ? "On"
                  : state === "off"
                    ? "Off"
                    : state === "denied"
                      ? "Blocked in browser settings"
                      : state === "ios-install"
                        ? "Needs Durqo on your Home Screen"
                        : "Not supported in this browser"}
            </span>
          </p>
          {state === "ios-install" && (
            <p className="mt-2 text-sm text-ink-soft">On iPhone: tap Share → Add to Home Screen, open Durqo from the Home Screen icon, and turn notifications on here.</p>
          )}
          {state === "denied" && (
            <p className="mt-2 text-sm text-ink-soft">You blocked notifications for durqo.com. Allow them in your browser&rsquo;s site settings, then come back here.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {state === "off" && (
              <button type="button" onClick={turnOn} disabled={busy} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
                {busy ? "Turning on…" : "Turn on notifications"}
              </button>
            )}
            {state === "on" && (
              <>
                <button type="button" onClick={test} disabled={busy} className="rounded-lg border border-rule-strong px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-sunk disabled:opacity-60">
                  Send a test
                </button>
              </>
            )}
          </div>
          {note && <p className="mt-3 text-sm text-ink-soft">{note}</p>}
        </div>
      </div>
    </div>
  );
}
