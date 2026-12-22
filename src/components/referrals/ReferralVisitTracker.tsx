"use client";

import { useEffect } from "react";

// Dec 21, 2026: Refer & Earn link visits. When a page is opened with
// ?ref=CODE, tell the server once (see /api/referrals/visit). A random
// visitor id in localStorage lets the server count each browser once.
export default function ReferralVisitTracker() {
  useEffect(() => {
    let code: string | null = null;
    try {
      code = new URLSearchParams(window.location.search).get("ref")?.toLowerCase() ?? null;
    } catch {
      return;
    }
    if (!code || !/^[a-z0-9]{4,24}$/.test(code)) return;
    let vid = "";
    try {
      vid = localStorage.getItem("durqo_vid") ?? "";
      if (!vid) {
        vid = crypto.randomUUID();
        localStorage.setItem("durqo_vid", vid);
      }
    } catch {
      return; // storage blocked: skip rather than count the same person many times
    }
    const body = JSON.stringify({ code, vid, path: window.location.pathname });
    if (navigator.sendBeacon && navigator.sendBeacon("/api/referrals/visit", new Blob([body], { type: "text/plain" }))) return;
    fetch("/api/referrals/visit", { method: "POST", body, keepalive: true }).catch(() => {});
  }, []);
  return null;
}
