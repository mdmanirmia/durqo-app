import type { SellerEvidence } from "@/components/admin/SellerEvidencePanel";
import { gscSiteMatches } from "@/lib/google-extra-connect";
import { channelMatchesUrl } from "@/lib/youtube-connect";
import { withSignedProofUrls } from "@/lib/storage/proof-urls";
import { notFound } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadListingConnections } from "@/lib/data/listing-connections.server";
import ListingEditForm from "@/components/listings/ListingEditForm";
import AdminVerificationCard, { type AdminCheckRow, type AdminEventRow, type AdminVideoRow, type AdminProofImage, type AdminProofRequest, type AdminOwnershipDoc } from "@/components/admin/AdminVerificationCard";
import { loadListingVerification } from "@/lib/data/verification.server";
import AdminPassportVisibility from "@/components/admin/AdminPassportVisibility";

// Admin-side listing edit — shares the same full field set (and the same
// save path, see src/lib/actions/listing-edit.ts) as the seller's own edit
// form, so an admin correction never has fewer fields available than what
// the seller who submitted this listing could edit themselves.
export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;

  const admin = createAdminClient();
  if (!admin) {
    return (
      <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
        <p className="text-sm text-danger">Admin data source unavailable.</p>
      </DashboardShell>
    );
  }

  const { data: listing } = await admin.from("listings").select("*").eq("id", id).single();
  if (!listing) notFound();

  const [{ data: seo }, { data: monthlyStats }, { data: images }, { data: socialStats }, { data: copyrightNotes }, { data: topVideos }, { data: channelOverview }, { data: listingAssets }, { data: faqs }] = await Promise.all([
    admin.from("listing_seo_data").select("*").eq("listing_id", id).maybeSingle(),
    admin.from("listing_monthly_stats").select("*").eq("listing_id", id),
    admin.from("listing_images").select("*").eq("listing_id", id),
    admin.from("listing_social_stats").select("*").eq("listing_id", id),
    // YouTube Channels category only (Design & Development New.pdf, Sep 4
    // 2026) — missing rows just mean neither section is pre-filled.
    admin.from("listing_copyright_notes").select("*").eq("listing_id", id).maybeSingle(),
    admin.from("listing_top_videos").select("*").eq("listing_id", id),
    admin.from("listing_youtube_channel_overview").select("*").eq("listing_id", id).maybeSingle(),
    // Asset Transfer System v2's structured asset list (migration 036).
    admin.from("listing_assets").select("*").eq("listing_id", id).order("position", { ascending: true }),
    // Seller-authored Questions & Answers (2026-09-13) — shown on the
    // published listing above the live comment feed.
    admin.from("listing_faqs").select("*").eq("listing_id", id).order("sort_order", { ascending: true }),
  ]);
  // 26 Dec 2026 (Step 1, P0-1): proof screenshots shown through short-lived signed links.
  const proofImages = await withSignedProofUrls(admin, images ?? []);


  // Verification framework (Dec 26, 2026): full check history with
  // internal notes (admins only) and the audit trail.
  const [verification, { data: checkRows }, { data: eventRows }] = await Promise.all([
    loadListingVerification(id),
    admin
      .from("listing_verifications")
      .select("id, check_type, status, source_kind, method, period_start, period_end, public_summary, internal_notes, verified_at, expires_at, ended_reason, verifier:profiles!listing_verifications_verified_by_fkey(full_name)")
      .eq("listing_id", id)
      .order("verified_at", { ascending: false }),
    admin.from("listing_verification_events").select("id, check_type, event, reason, created_at").eq("listing_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  const rows: AdminCheckRow[] = (checkRows ?? []).map((r) => {
    const v = r.verifier as { full_name?: string | null } | { full_name?: string | null }[] | null;
    const name = Array.isArray(v) ? v[0]?.full_name : v?.full_name;
    return { ...(r as unknown as AdminCheckRow), verifier_name: name ?? null };
  });

  const { data: gaConn } = await admin
    .from("listing_ga_connections")
    .select("status, ga_property_display_name, ga_account_display_name, error_message")
    .eq("listing_id", id)
    .maybeSingle();
  // 26 Dec 2026: the seller's Loom screen recordings for manual checks.
  const { data: videoRows } = await admin
    .from("listing_verification_videos")
    .select("id, video_url, checks, note, status, review_note, created_at")
    .eq("listing_id", id)
    .order("created_at", { ascending: false })
    .limit(20);
  const { data: proofRequests } = await admin
    .from("listing_verification_requests")
    .select("id, checks, options, note, created_at, resolved_at")
    .eq("listing_id", id)
    .order("created_at", { ascending: false })
    .limit(10);
  // 26 Dec 2026 (owner): ownership documents and the seller's verified legal name to compare.
  const [{ data: ownershipDocs }, { data: sellerProfile }] = await Promise.all([
    admin.from("listing_ownership_docs").select("id, name, doc_type, note, status, review_note, created_at").eq("listing_id", id).neq("status", "removed").order("created_at", { ascending: false }).limit(30),
    admin.from("profiles").select("is_verified, legal_name").eq("id", listing.seller_id).maybeSingle(),
  ]);
  const { data: ytConn } = await admin
    .from("listing_youtube_connections")
    .select("status, channel_id, channel_title, channel_handle, channel_url_matches, monetary_access, totals")
    .eq("listing_id", id)
    .maybeSingle();
  // 28 Dec 2026: does the connected channel match the listing's channel URL
  // now (the seller may have typed the URL after connecting)?
  const ytMatches = ytConn?.channel_id
    ? channelMatchesUrl(listing.business_url as string | null, { id: ytConn.channel_id as string, title: "", handle: (ytConn.channel_handle as string | null) ?? null })
    : false;
  // 28 Dec 2026 (owner): everything the seller sent, for the admin's "What the seller sent" panel.
  const [{ data: callEvents }, { data: incomeConns }, { data: incomeMonths }] = await Promise.all([
    admin.from("durqo_events").select("data, occurred_at").eq("listing_id", id).eq("event", "live_call_requested").order("occurred_at", { ascending: false }).limit(10),
    admin.from("listing_income_connections").select("provider, status").eq("listing_id", id),
    admin.from("listing_connected_income").select("provider").eq("listing_id", id),
  ]);
  // 28 Dec 2026: Search Console connected by the seller.
  const { data: gscConn } = await admin
    .from("listing_gsc_connections")
    .select("status, site_url, permission_level, site_matches, totals, error_message")
    .eq("listing_id", id)
    .maybeSingle();
  const gscTotals = (gscConn?.totals ?? null) as { clicks?: number; impressions?: number } | null;
  const ytTotals = (ytConn?.totals ?? null) as { views?: number; revenueByMonth?: Record<string, number> | null } | null;
  const evidence: SellerEvidence = {
    docs: (ownershipDocs ?? []) as SellerEvidence["docs"],
    videos: ((videoRows ?? []) as SellerEvidence["videos"]),
    liveCalls: (callEvents ?? []).map((ev) => {
      const d = (ev.data ?? {}) as { checks?: string[]; when?: string };
      return { checks: d.checks ?? [], when: d.when ?? "", at: ev.occurred_at as string };
    }),
    ga: gaConn ? { status: gaConn.status as string, property: (gaConn.ga_property_display_name as string | null) ?? null, error: (gaConn.error_message as string | null) ?? null } : null,
    trafficVia: ((checkRows ?? []).find((r) => r.check_type === "traffic" && r.status === "verified")?.method as string | undefined) ?? null,
    yt: ytConn
      ? {
          status: ytConn.status as string,
          channel: (ytConn.channel_title as string | null) ?? null,
          handle: (ytConn.channel_handle as string | null) ?? null,
          matches: ytMatches,
          views: typeof ytTotals?.views === "number" ? ytTotals.views : null,
          revenueMonths: Object.values(ytTotals?.revenueByMonth ?? {}).filter((v) => v > 0).length,
          monetary: !!ytConn.monetary_access,
        }
      : null,
    gsc: gscConn
      ? {
          status: gscConn.status as string,
          site: (gscConn.site_url as string | null) ?? null,
          owner: gscConn.permission_level === "siteOwner",
          matches: gscConn.site_url ? gscSiteMatches(gscConn.site_url as string, listing.business_url as string | null) : false,
          clicks: typeof gscTotals?.clicks === "number" ? gscTotals.clicks : null,
          impressions: typeof gscTotals?.impressions === "number" ? gscTotals.impressions : null,
          error: (gscConn.error_message as string | null) ?? null,
        }
      : null,
    income: (incomeConns ?? []).map((c) => ({
      provider: c.provider as string,
      status: c.status as string,
      months: (incomeMonths ?? []).filter((m) => m.provider === c.provider).length,
    })),
    gaAccessTicked: !!listing.ga_access_confirmed,
    gscAccessTicked: !!listing.gsc_access_confirmed,
    proofCounts: {
      revenue: proofImages.filter((p) => p.kind === "proof_of_income").length,
      revenueWithMonth: proofImages.filter((p) => p.kind === "proof_of_income" && (p as { month?: string | null }).month).length,
      ga: proofImages.filter((p) => p.kind === "google_analytics").length,
      gsc: proofImages.filter((p) => p.kind === "search_console").length,
    },
    loomWalkthrough: (listing.loom_video_url as string | null) ?? null,
  };
  const ytForCard = ytConn
    ? {
        status: ytConn.status as string,
        channel: (ytConn.channel_title as string | null) ?? null,
        handle: (ytConn.channel_handle as string | null) ?? null,
        matches: ytMatches,
        website: (listing.business_url as string | null) ?? null,
        views: typeof (ytConn.totals as { views?: number } | null)?.views === "number" ? (ytConn.totals as { views: number }).views : null,
        revenue: !!ytConn.monetary_access,
      }
    : null;
  const gaForCard = gaConn
    ? {
        status: gaConn.status as string,
        propertyName: (gaConn.ga_property_display_name as string | null) ?? null,
        accountName: (gaConn.ga_account_display_name as string | null) ?? null,
        website: (listing.business_url as string | null) ?? null,
      }
    : null;

  // 28 Dec 2026 (owner): Passports are public; only an admin can hide one.
  const { data: passportRow } = await admin.from("listing_passports").select("visibility, hidden_reason").eq("listing_id", id).maybeSingle();

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      {["published", "sold"].includes(listing.status as string) && (
        <AdminPassportVisibility
          listingId={id}
          slug={(listing.slug as string | null) ?? null}
          hidden={passportRow?.visibility === "private"}
          reason={(passportRow?.hidden_reason as string | null) ?? null}
        />
      )}
      {verification && (
        <div id="verification" className="mb-6">
          <AdminVerificationCard category={(listing.category_id as string | null) ?? null} listingId={id} verification={verification} rows={rows} events={(eventRows ?? []) as AdminEventRow[]} ga={gaForCard} yt={ytForCard} evidence={evidence} videos={(videoRows ?? []) as AdminVideoRow[]} proofs={proofImages.map((p) => ({ id: String(p.id), url: String(p.url), kind: String(p.kind) })) as AdminProofImage[]} requests={(proofRequests ?? []) as AdminProofRequest[]} ownershipDocs={(ownershipDocs ?? []) as AdminOwnershipDoc[]} sellerId={{ idVerified: !!sellerProfile?.is_verified, legalName: (sellerProfile?.legal_name as string | null) ?? null }} />
        </div>
      )}
      <ListingEditForm
        connections={await loadListingConnections(id)}
        mode="admin"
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
