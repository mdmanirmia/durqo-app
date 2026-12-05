"use client";

// Dec 5, 2026 ("buyer ta seller profile e message korte parben oi option ta
// add korte hobe"): "Message seller" on the public seller profile. Opens the
// buyer's Messages inbox with a general (not listing-specific) thread with
// this seller, via MessagesPanel's ?with= deep link, the same way
// ChatWithSellerButton does for a listing. Logged-out visitors go to log in
// and come back to this profile.
// Dec 5, 2026 ("seller tar profile e login kore dekhabena message er option
// only other seller and buyer ra dekhben"): hidden when the signed-in viewer
// is this seller. Everyone else, including logged-out visitors, sees it.

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function MessageSellerButton({ sellerId }: { sellerId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled && data.user?.id === sellerId) setIsOwnProfile(true);
    });
    return () => {
      cancelled = true;
    };
  }, [sellerId]);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const loginHref = `/login?next=${encodeURIComponent(pathname || `/seller/${sellerId}`)}`;
      const supabase = createClient();
      if (!supabase) {
        router.push(loginHref);
        return;
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        router.push(loginHref);
        return;
      }
      router.push(`/dashboard/buyer/messages?with=${sellerId}`);
    } finally {
      setBusy(false);
    }
  }

  if (isOwnProfile) return null;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-[#0B1324] shadow-[0_10px_24px_-12px_rgba(16,185,129,0.8)] transition hover:brightness-105 disabled:opacity-60"
    >
      <MessageCircle size={16} /> {busy ? "Opening…" : "Message seller"}
    </button>
  );
}
