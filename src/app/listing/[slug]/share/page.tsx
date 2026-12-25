import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORY_MAP } from "@/lib/categories";
import { sharePostText, shortDescription } from "@/lib/listing-share-guide-email";
import SharePostCopy from "@/components/listings/SharePostCopy";

// Dec 25, 2026: one-tap "Copy post" page for sellers, opened from the
// share-guide email (src/lib/listing-share-guide-email.ts). Shows the same
// ready-to-post text, built from the listing, with Copy, Facebook and
// WhatsApp buttons. Only public listing details; not indexed.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Share your listing | Durqo", robots: { index: false, follow: false } };

export default async function ShareListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  if (!admin) notFound();
  const { data: l } = await admin
    .from("listings")
    .select("title, slug, status, category_id, monthly_income, monthly_expenses, overview")
    .eq("slug", slug)
    .maybeSingle();
  if (!l || l.status !== "published") notFound();

  const listingUrl = `https://www.durqo.com/listing/${l.slug}`;
  const revenue = l.monthly_income != null ? Number(l.monthly_income) : null;
  const expenses = Array.isArray(l.monthly_expenses) ? (l.monthly_expenses as { amount?: unknown }[]) : [];
  const profit = revenue != null ? (expenses.length ? revenue - expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) : revenue) : null;
  const msg = {
    sellerName: "",
    title: (l.title as string) || "Your listing",
    category: CATEGORY_MAP[l.category_id as string]?.name ?? null,
    listingUrl,
    teaser: shortDescription((l.overview as string | null) ?? ""),
    revenue,
    profit,
  };
  const text = sharePostText(msg);

  return (
    <main className="bg-paper px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-xl">
        <div className="rounded-3xl border border-rule bg-paper-raised p-5 shadow-sm sm:p-8">
          <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-faint">Share your listing</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{msg.title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
            Copy your link or the whole post with one tap, then paste it in your Facebook group, page or WhatsApp. Your listing&apos;s share image appears automatically with the link.
          </p>
          <div className="mt-6">
            <SharePostCopy
              text={text}
              link={listingUrl}
              facebookUrl={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(listingUrl)}`}
              whatsappUrl={`https://wa.me/?text=${encodeURIComponent(text)}`}
            />
          </div>
          <div className="mt-6 flex gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            <Lock size={18} className="mt-0.5 shrink-0 text-amber-600" />
            <div>
              <b>Keep the deal on Durqo.</b> Send interested buyers to your listing link, never take payment directly, and don&apos;t share logins or files until the buyer has paid on Durqo.
            </div>
          </div>
          <div className="mt-5 text-center">
            <Link href={`/listing/${l.slug}`} className="text-sm font-semibold text-brand hover:underline">
              View your listing &rarr;
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
