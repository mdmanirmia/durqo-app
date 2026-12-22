"use client";

import { useEffect } from "react";
import { claimReferralFromCookie } from "@/lib/actions/referrals";
import { REF_COOKIE } from "@/lib/referral-config";

// Dec 21, 2026: Refer & Earn. When a signed-in visitor still carries a
// referral cookie (set by src/proxy.ts on a ?ref= visit), ask the server to
// link the account once; the server deletes the cookie afterwards. Does
// nothing for visitors without the cookie or without a session.
export default function ReferralClaimer() {
  useEffect(() => {
    const c = document.cookie;
    if (!c.includes(`${REF_COOKIE}=`)) return;
    if (!/sb-[^=]*-auth-token/.test(c)) return;
    void claimReferralFromCookie();
  }, []);
  return null;
}
