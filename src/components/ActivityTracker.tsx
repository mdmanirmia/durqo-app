"use client";

// Dec 20, 2026 (Admin > Analytics): records which pages a signed-in user
// opens and how long they're actively on each one. Active = the tab is
// visible and the person moved, scrolled, tapped or typed in the last
// minute. Sends nothing for visitors who aren't signed in.

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const BEAT_MS = 30_000;
const IDLE_MS = 60_000;
const VISIT_KEY = "durqo:visit-id";
const VISIT_SRC_KEY = "durqo:visit-src";
const FIRST_TOUCH_KEY = "durqo:first-touch";

type Touch = { source: string; medium?: string; campaign?: string; referrer?: string; landing: string; at: string };

// Dec 20, 2026: where a visit came from, from the URL (utm_*, fbclid,
// gclid) or the referring site.
function classify(): Touch {
  const url = new URL(window.location.href);
  const p = url.searchParams;
  const ref = document.referrer;
  let refHost = "";
  try {
    refHost = ref ? new URL(ref).hostname.replace(/^www\./, "") : "";
  } catch {
    /* ignore */
  }
  const ua = navigator.userAgent;
  const utm = (p.get("utm_source") || "").toLowerCase();
  const named: Record<string, string> = { fb: "Facebook", facebook: "Facebook", ig: "Instagram", instagram: "Instagram", google: "Google", youtube: "YouTube", linkedin: "LinkedIn", whatsapp: "WhatsApp", email: "Email" };
  let source = "Direct";
  if (utm) source = named[utm] ?? utm.charAt(0).toUpperCase() + utm.slice(1);
  else if (p.get("fbclid")) source = "Facebook";
  else if (p.get("gclid")) source = "Google Ads";
  else if (refHost && !/(^|\.)durqo\.com$/.test(refHost)) {
    if (/facebook\.com$|fb\.com$|fb\.me$/.test(refHost)) source = "Facebook";
    else if (/instagram\.com$/.test(refHost)) source = "Instagram";
    else if (/(^|\.)google\./.test(refHost)) source = "Google";
    else if (/bing\.com$/.test(refHost)) source = "Bing";
    else if (/youtube\.com$|youtu\.be$/.test(refHost)) source = "YouTube";
    else if (/linkedin\.com$|lnkd\.in$/.test(refHost)) source = "LinkedIn";
    else if (/(^|\.)t\.co$|x\.com$|twitter\.com$/.test(refHost)) source = "X (Twitter)";
    else if (/chatgpt\.com$|openai\.com$|perplexity\.ai$|claude\.ai$/.test(refHost)) source = "AI assistant";
    else source = refHost;
  } else if (/FBAN|FBAV|FB_IAB|FBIOS/.test(ua)) source = "Facebook";
  else if (/Instagram/.test(ua)) source = "Instagram";
  return {
    source,
    medium: p.get("utm_medium") || (p.get("fbclid") || p.get("gclid") ? "click" : undefined) || undefined,
    campaign: p.get("utm_campaign") || undefined,
    referrer: ref ? ref.slice(0, 300) : undefined,
    landing: url.pathname,
    at: new Date().toISOString(),
  };
}

function rememberTouches() {
  try {
    if (!sessionStorage.getItem(VISIT_SRC_KEY)) sessionStorage.setItem(VISIT_SRC_KEY, JSON.stringify(classify()));
    if (!localStorage.getItem(FIRST_TOUCH_KEY)) localStorage.setItem(FIRST_TOUCH_KEY, sessionStorage.getItem(VISIT_SRC_KEY)!);
  } catch {
    /* storage blocked */
  }
}
function readJSON(store: Storage, key: string): Touch | null {
  try {
    return JSON.parse(store.getItem(key) || "null");
  } catch {
    return null;
  }
}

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
  const search = useSearchParams()?.toString() ?? "";
  const sentVisitSrc = useRef(false);
  const signedIn = useRef<boolean | null>(null);
  const viewId = useRef<string | null>(null);
  const lastInput = useRef(0);
  const activeMs = useRef(0);
  const lastTick = useRef(0);

  // Remember where this visit (and this browser's first visit) came from,
  // even before sign-in, so a signup can be credited to the right source.
  useEffect(() => {
    rememberTouches();
  }, []);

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
      const first = !sentVisitSrc.current;
      sentVisitSrc.current = true;
      send({
        t: "view",
        id: viewId.current,
        visit: visitId(),
        path: pathname,
        q: search ? search.slice(0, 300) : undefined,
        src: first ? readJSON(sessionStorage, VISIT_SRC_KEY)?.source : undefined,
        ft: first ? readJSON(localStorage, FIRST_TOUCH_KEY) : undefined,
      });
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [pathname, search]);

  return null;
}
