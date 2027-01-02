import { CATEGORY_MAP } from "@/lib/categories";
import { withSignedProofUrls } from "@/lib/storage/proof-urls";
import { createAdminClient } from "@/lib/supabase/admin";
import { notFound, redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { loadListingConnections } from "@/lib/data/listing-connections.server";
import ListingEditForm from "@/components/listings/ListingEditForm";
import ActionRequestCard from "@/components/dashboard/ActionRequestCard";
import GetVerifiedCard, { type SellerVideoRow, type SellerProofRequest } from "@/components/dashboard/GetVerifiedCard";
import type { SellerIncomeConn } from "@/components/dashboard/IncomeConnectSection";
import PassportSettings from "@/components/dashboard/PassportSettings";
import type { SellerOwnershipDoc } from "@/components/dashboard/OwnershipDocsSection";
import type { PassportVisibility } from "@/lib/passport";
import { loadListingVerification } from "@/lib/data/verification.server";
import { checksThatApply } from "@/lib/verification";

// Sellers can edit a listing at any time after submission — not just while
// it's still pending review. This isn't gated to any particular status
// (draft / pending_review / published / sold / archived): the seller
// dashboard's "My Listings" table links here for every one of their
// listings. Ownership (not admin) is what authorizes reading the row here;
// listings_select_published's RLS policy already lets a seller select
// their own row regardless of status. The actual save goes through
// updateListingFull() (src/lib/actions/listing-edit.ts), which re-checks
// ownership itself rather than trusting this page's check alone.
export default async function SellerEditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const supabase = await createClient();
  if (!supabase) {
    return (
      <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
        <p className="text-sm text-danger">Backend isn&rsquo;t connected yet.</p>
      </DashboardShell>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: listing } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
  if (!listing) notFound();
  if (listing.seller_id !== user.id) notFound();
  // 28 Dec 2026: a private draft of the Add New Business form is continued there.
  if (listing.is_form_draft) redirect(`/dashboard/seller/listings/new?draft=${listing.id}`);

  const { data: cat } = listing.category_id ? await supabase.from("categories").select("name").eq("id", listing.category_id).maybeSingle() : { data: null };
  const categoryName = (cat?.name as string | undefined) ?? null;

  const [{ data: seo }, { data: monthlyStats }, { data: images }, { data: socialStats }, { data: copyrightNotes }, { data: topVideos }, { data: channelOverview }, { data: listingAssets }, { data: faqs }] = await Promise.all([
    supabase.from("listing_seo_data").select("*").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_monthly_stats").select("*").eq("listing_id", id),
    supabase.from("listing_images").select("*").eq("listing_id", id),
    supabase.from("listing_social_stats").select("*").eq("listing_id", id),
    // YouTube Channels category only (Design & Development New.pdf, Sep 4
    // 2026) — missing rows just mean neither section is pre-filled.
    supabase.from("listing_copyright_notes").select("*").eq("listing_id", id).maybeSingle(),
    supabase.from("listing_top_videos").select("*").eq("listing_id", id),
    supabase.from("listing_youtube_channel_overview").select("*").eq("listing_id", id).maybeSingle(),
    // Asset Transfer System v2's structured asset list (migration 036).
    supabase.from("listing_assets").select("*").eq("listing_id", id).order("position", { ascending: true }),
    // Seller-authored Questions & Answers (2026-09-13) — shown on the
    // published listing above the live comment feed.
    supabase.from("listing_faqs").select("*").eq("listing_id", id).order("sort_order", { ascending: true }),
  ]);
  // 26 Dec 2026 (Step 1, P0-1): proof screenshots shown through short-lived signed links.
  const proofSigner = createAdminClient();
  const proofImages = proofSigner ? await withSignedProofUrls(proofSigner, images ?? []) : [];


  // Dec 13, 2026: open admin "Action required" request on this listing.
  const { data: openAction } = await supabase
    .from("listing_action_requests")
    .select("id, items, message, created_at, follow_ups, seller_responded_at, previous_status")
    .eq("listing_id", id)
    .is("resolved_at", null)
    .maybeSingle();

  // 26 Dec 2026: "Get verified" card (Google Analytics connection, Loom recordings).
  const [{ data: gaConn }, { data: videos }, { data: proofRequests }] = await Promise.all([
    proofSigner
      ? proofSigner.from("listing_ga_connections").select("status").eq("listing_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("listing_verification_videos")
      .select("id, video_url, checks, status, review_note, created_at")
      .eq("listing_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("listing_verification_requests")
      .select("id, checks, options, note, created_at")
      .eq("listing_id", id)
      .is("resolved_at", null)
      .order("created_at", { ascending: false }),
  ]);

  // Step 13: income connections (server-only tables; keys never leave the server).
  let incomeConns: SellerIncomeConn[] = [];
  if (proofSigner) {
    const [{ data: ic }, { data: im }] = await Promise.all([
      proofSigner.from("listing_income_connections").select("provider, status, error_message, last_synced_at, currency, account_label").eq("listing_id", id),
      proofSigner.from("listing_connected_income").select("provider").eq("listing_id", id),
    ]);
    incomeConns = (ic ?? []).map((c) => ({
      provider: c.provider as SellerIncomeConn["provider"],
      status: c.status as string,
      error: (c.error_message as string | null) ?? null,
      lastSynced: (c.last_synced_at as string | null) ?? null,
      months: (im ?? []).filter((m) => m.provider === c.provider).length,
      currency: (c.currency as string | null) ?? null,
      label: (c.account_label as string | null) ?? null,
    }));
  }

  // 26 Dec 2026 (owner): ownership documents the seller uploaded (server-only table).
  const { data: ownDocs } = proofSigner
    ? await proofSigner.from("listing_ownership_docs").select("id, name, doc_type, status, review_note, created_at").eq("listing_id", id).neq("status", "removed").order("created_at", { ascending: false })
    : { data: [] };

  // 28 Dec 2026: what's read from working connections (no screenshots/Loom needed for it).
  const conns = await loadListingConnections(id);

  // 26 Dec 2026 (owner): ask only for checks that exist for this business.
  const ver = await loadListingVerification(id);
  const applies = ver ? checksThatApply(ver) : undefined;

  // 29 Dec 2026 (owner): Traffic opens Google Analytics when it has GA data,
  // otherwise Search Console when that has data; GA first when both do.
  // Categories without those sections keep the Traffic Verification section.
  const hasSeoSections = !!(listing.category_id && CATEGORY_MAP[listing.category_id as string]?.hasSeoData);
  const imgKinds = new Set((images ?? []).map((im) => im.kind as string));
  const gaHasData = conns.ga || imgKinds.has("google_analytics") || [seo?.ga_total_users, seo?.ga_new_users, seo?.ga_total_page_views].some((v) => v !== null && v !== undefined);
  const gscHasData = conns.gsc || imgKinds.has("search_console") || [seo?.gsc_total_clicks, seo?.gsc_total_impressions].some((v) => v !== null && v !== undefined);
  const trafficJump = hasSeoSections ? (gaHasData || !gscHasData ? "verify-traffic-ga" : "verify-traffic-gsc") : "verify-traffic";

  // Step 8 (Dec 26, 2026): Business Passport. 28 Dec 2026: always public unless Durqo hides it.
  const { data: passport } = await supabase.from("listing_passports").select("visibility").eq("listing_id", id).maybeSingle();
  // Step 21: once sold on Durqo, the new owner controls the Passport, not this seller.
  const { data: newOwner } = proofSigner
    ? await proofSigner.from("passport_owners").select("owner_no").eq("listing_id", id).is("until", null).gt("owner_no", 1).limit(1).maybeSingle()
    : { data: null };

  return (
    <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      {openAction && (
        <div className="mb-6">
          <ActionRequestCard
            showEditLink={false}
            request={{
              id: openAction.id,
              listingId: id,
              listingTitle: listing.title,
              listingStatus: listing.status,
              items: (openAction.items as string[] | null) ?? [],
              message: (openAction.message as string | null) ?? "",
              createdAt: openAction.created_at,
              followUps: Array.isArray(openAction.follow_ups) ? (openAction.follow_ups as { at: string; note: string }[]) : [],
              sellerRespondedAt: (openAction.seller_responded_at as string | null) ?? null,
              previousStatus: (openAction.previous_status as string | null) ?? null,
            }}
          />
        </div>
      )}
      {(listing.status === "published" || listing.status === "sold") && (newOwner ? (
          <p className="rounded-2xl border border-rule bg-paper-raised px-4 py-3 text-sm text-ink-soft">
            This business was sold on Durqo. Its Business Passport now belongs to the new owner.
          </p>
        ) : (
          <PassportSettings listingId={id} slug={(listing.slug as string | null) ?? null} initial={((passport?.visibility as PassportVisibility) ?? "public")} />
        ))}
      <GetVerifiedCard view="summary" details={ver?.checks ?? {}} jumpTo={{ revenue: "verify-revenue", traffic: trafficJump }}
        connected={{
          revenue: conns.income,
          traffic: [conns.ga ? "Google Analytics" : null, conns.gsc ? "Google Search Console" : null, conns.youtube ? "YouTube Analytics" : null].filter(Boolean).join(" + ") || null,
        }}
        category={(listing.category_id as string | null) ?? null} categoryName={categoryName} listingId={id} gaStatus={(gaConn?.status as string | undefined) ?? null} videos={(videos ?? []) as SellerVideoRow[]} requests={(proofRequests ?? []) as SellerProofRequest[]} incomeConns={incomeConns} applies={applies} ownershipDocs={(ownDocs ?? []) as SellerOwnershipDoc[]} states={ver ? { ownership: ver.checks.ownership.state, revenue: ver.checks.revenue.state, traffic: ver.checks.traffic.state } : {}} />
      <ListingEditForm
        connections={conns}
        incomeConns={incomeConns}
        verify={Object.fromEntries(
          (["ownership", "traffic"] as const)
            .filter((t) => ((applies ?? ["ownership", "revenue", "traffic"]) as readonly string[]).includes(t))
            .filter((t) => !(t === "traffic" && hasSeoSections))
            .map((t) => [t, <GetVerifiedCard key={t} view="panel" check={t}
        connected={{
          revenue: conns.income,
          traffic: [conns.ga ? "Google Analytics" : null, conns.gsc ? "Google Search Console" : null, conns.youtube ? "YouTube Analytics" : null].filter(Boolean).join(" + ") || null,
        }}
        category={(listing.category_id as string | null) ?? null} categoryName={categoryName} listingId={id} gaStatus={(gaConn?.status as string | undefined) ?? null} videos={(videos ?? []) as SellerVideoRow[]} requests={(proofRequests ?? []) as SellerProofRequest[]} incomeConns={incomeConns} applies={applies} ownershipDocs={(ownDocs ?? []) as SellerOwnershipDoc[]} states={ver ? { ownership: ver.checks.ownership.state, revenue: ver.checks.revenue.state, traffic: ver.checks.traffic.state } : {}} />])
        )}
        mode="seller"
        listing={listing}
        seo={seo ?? null}
        monthlyStats={monthlyStats ?? []}
        images={proofImages}
        socialStats={socialStats ?? []}
        copyrightNotes={copyrightNotes ?? null}
        topVideos={topVideos ?? []}
        channelOverview={channelOverview ?? null}
        listingAssets={listingAssets ?? []}
        faqs={faqs ?? []}
      />
    </DashboardShell>
  );
}
