"use client";

// Dec 20, 2026 (Admin > Analytics): records which pages a signed-in user
// opens and how long they're actively on each one. Active = the tab is
// visible and the person moved, scrolled, tapped or typed in the last
// minute. Sends nothing for visitors who aren't signed in.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const BEAT_MS = 30_000;
const IDLE_MS = 60_000;
const VISIT_KEY = "durqo:visit-id";

function send(payload: object) {
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon && navigator.sendBeacon("/api/track", new Blob([body], { type: "text/plain" }))) return;
  } catch {
    /* fall through */
  }
  fetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
}

function visitId() {
  try {
    let v = sessionStorage.getItem(VISIT_KEY);
    if (!v) {
      v = crypto.randomUUID();
      sessionStorage.setItem(VISIT_KEY, v);
    }
    return v;
  } catch {
    return crypto.randomUUID();
  }
}

export default function ActivityTracker() {
  const pathname = usePathname();
  const signedIn = useRef<boolean | null>(null);
  const viewId = useRef<string | null>(null);
  const lastInput = useRef(0);
  const activeMs = useRef(0);
  const lastTick = useRef(0);

  // Who's signed in (read from the local session, no network call).
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const update = (has: boolean) => {
      signedIn.current = has;
    };
    supabase.auth.getSession().then(({ data }) => update(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => update(Boolean(session)));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Activity signals.
  useEffect(() => {
    const mark = () => {
      lastInput.current = Date.now();
    };
    const opts = { passive: true } as const;
    for (const ev of ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"]) window.addEventListener(ev, mark, opts);
    return () => {
      for (const ev of ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"]) window.removeEventListener(ev, mark);
    };
  }, []);

  // Count active time in 1-second ticks; send every 30 seconds.
  useEffect(() => {
    lastTick.current = Date.now();
    lastInput.current = Date.now();
    const tick = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min(now - lastTick.current, 2000);
      lastTick.current = now;
      if (document.visibilityState === "visible" && now - lastInput.current < IDLE_MS) activeMs.current += dt;
    }, 1000);
    const flush = () => {
      const add = Math.round(activeMs.current / 1000);
      if (add > 0 && viewId.current && signedIn.current) send({ t: "beat", id: viewId.current, add });
      activeMs.current = 0;
    };
    const beat = window.setInterval(flush, BEAT_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(beat);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  // A new page view on every route change.
  useEffect(() => {
    if (!pathname) return;
    let cancelled = false;
    // Give the session check a moment on the very first page.
    const t = window.setTimeout(() => {
      if (cancelled) return;
      // Close out the previous page's active time first.
      const add = Math.round(activeMs.current / 1000);
      if (add > 0 && viewId.current && signedIn.current) send({ t: "beat", id: viewId.current, add });
      activeMs.current = 0;
      if (!signedIn.current) {
        viewId.current = null;
        return;
      }
      viewId.current = crypto.randomUUID();
      lastInput.current = Date.now();
      send({ t: "view", id: viewId.current, visit: visitId(), path: pathname });
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [pathname]);

  return null;
}
