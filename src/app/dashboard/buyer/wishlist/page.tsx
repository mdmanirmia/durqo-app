"use client";

import { useEffect, useState } from "react";
import { BellRing, Heart } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { BUYER_NAV } from "@/lib/dashboard-nav";
import { getWishlistedListings } from "@/lib/data/wishlist.client";
import ListingCard from "@/components/ListingCard";
import EmptyState from "@/components/ui/EmptyState";
import type { Listing } from "@/lib/types";

export default function WishlistPage() {
  const [wishlisted, setWishlisted] = useState<Listing[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getWishlistedListings().then((data) => {
      if (!cancelled) setWishlisted(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardShell title="Buyer Dashboard" nav={BUYER_NAV} switchHref="/dashboard/seller" switchLabel="Go to Seller Dashboard">
      <h2 className="mb-3 text-xl text-ink">Wishlist</h2>
      {/* Step 19 (Dec 26, 2026): saved-listing emails (src/lib/come-back.server.ts). */}
      <p className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm leading-6 text-[#064E3B]">
        <BellRing size={17} className="mt-0.5 shrink-0 text-[#047857]" />
        <span>
          We&rsquo;ll email you if a business you saved drops in price or is sold, so you never miss a deal. You can turn Durqo emails off any time in{" "}
          <a href="/dashboard/buyer/account" className="font-semibold underline">Account details</a>.
        </span>
      </p>
      {wishlisted === null ? (
        <p className="text-sm text-ink-faint">Loading&hellip;</p>
      ) : wishlisted.length ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {wishlisted.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      ) : (
        <EmptyState icon={Heart} title="Nothing saved yet" body="Tap the heart on any listing to save it here." />
      )}
    </DashboardShell>
  );
}
