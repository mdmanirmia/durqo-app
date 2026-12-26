import { withSignedProofUrls } from "@/lib/storage/proof-urls";
import { createAdminClient } from "@/lib/supabase/admin";
import { notFound, redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import ListingEditForm from "@/components/listings/ListingEditForm";
import ActionRequestCard from "@/components/dashboard/ActionRequestCard";
import GetVerifiedCard, { type SellerVideoRow, type SellerProofRequest } from "@/components/dashboard/GetVerifiedCard";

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
      <GetVerifiedCard listingId={id} gaStatus={(gaConn?.status as string | undefined) ?? null} videos={(videos ?? []) as SellerVideoRow[]} requests={(proofRequests ?? []) as SellerProofRequest[]} />
      <ListingEditForm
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
