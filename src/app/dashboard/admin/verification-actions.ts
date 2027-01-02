"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { ActionError } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";
import { sendEmail } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { syncYouTubeConnection } from "@/lib/data/youtube-sync.server";
import {
  CHECK_LABELS,
  METHODS_AVAILABLE_NOW,
  PROOF_KINDS,
  REVENUE_STATUS_LABELS,
  methodLabel,
  type CheckType,
  type RevenueStatus,
} from "@/lib/verification";
import { notifyCheckVerified } from "@/lib/verification-notify.server";

// Listing verification framework: admin-only actions (Dec 26, 2026).
// Every decision is a new history row (listing_verifications) plus an
// audit event written by the database, and an Activity History entry.
// Only admins (requireAdmin, checked against the database on each call)
// can record or end a check; users have no access to these tables.

// Profit was removed as a check (owner, 26 Dec 2026); older rows still read.
const TYPES: CheckType[] = ["ownership", "revenue", "traffic"];

async function context(listingId: string) {
  const actor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin data source unavailable.");
  const { data: listing } = await admin.from("listings").select("id, title, slug, seller_id").eq("id", listingId).maybeSingle();
  if (!listing) throw new Error("Listing not found.");
  return { actor, admin, listing };
}

function refresh(slug: string | null, listingId: string) {
  revalidatePath(`/dashboard/admin/listings/${listingId}/edit`);
  revalidatePath("/dashboard/admin/listings");
  if (slug) revalidatePath(`/listing/${slug}`);
  revalidatePath("/buy");
  revalidatePath("/");
}

export type RecordCheckInput = {
  listingId: string;
  type: CheckType;
  method: string;
  assetControl?: boolean;
  rightToSell?: boolean;
  periodStart?: string;
  periodEnd?: string;
  publicSummary?: string;
  internalNotes?: string;
  validDays?: number;
  // Ownership: the admin confirmed the connected Analytics property belongs to this website.
  gaPropertyMatches?: boolean;
  // Screen recording (video_walkthrough): the seller's submission being accepted.
  videoId?: string;
  // Live call (live_call): the date of the call and the admin's confirmation.
  callDate?: string;
  sawLive?: boolean;
  // Seller's screenshots and records (proof_screenshots): the admin's confirmation.
  proofMatches?: boolean;
  // Access given to support@durqo.com (durqo_access): which account the admin opened.
  accessAccount?: string;
  // Ownership documents (ownership_documents): which documents, and the admin's confirmations.
  docIds?: string[];
  nameMatchesId?: boolean;
  docMatchesBusiness?: boolean;
};

/** The last 12 full months, "YYYY-MM" (28 Dec 2026 -> 2025-12 .. 2026-11). */
function defaultCheckPeriod(now: Date): { from: string; to: string } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return { from: f(start), to: f(end) };
}

async function recordListingCheckImpl(input: RecordCheckInput) {
  const { actor, admin, listing } = await context(input.listingId);
  if (!TYPES.includes(input.type)) throw new Error("Unknown check.");

  // 26 Dec 2026 (owner decision): every check comes from a connected source.
  // Only the methods that exist today can be recorded (no documents or screenshots).
  if (!METHODS_AVAILABLE_NOW[input.type].includes(input.method)) {
    throw new Error(
      input.type === "revenue"
        ? "Income is verified only from a connected income source (Stripe arrives with Step 13). Until then it shows as reported by the seller."
        : input.type === "profit"
          ? "Profit is shown as reported by the seller; expenses cannot be connected."
          : "Choose how this was checked."
    );
  }

  let ownershipSummary: string | null = null;
  let acceptedVideoId: string | null = null;
  let acceptedDocIds: string[] = [];
  if (input.method === "durqo_access") {
    // Owner decision 26 Dec 2026: the seller added support@durqo.com to the
    // account (Google Analytics, Search Console, AdSense ...); an admin opened
    // it and checked the figures there.
    const acct = (input.accessAccount ?? "").trim();
    if (acct.length < 3) throw new Error("Write which account you opened (e.g. Google Search Console for example.com).");
    if (!input.sawLive) throw new Error("Confirm you opened the account with Durqo's access and checked it yourself.");
    if (input.type === "ownership" && !input.rightToSell) {
      throw new Error("Confirm nothing suggests another owner or a rule that blocks the sale.");
    }
    ownershipSummary = `Checked by Durqo in the seller's ${acct.slice(0, 80)}, with access the seller gave to support@durqo.com.`;
  } else if (input.method === "ownership_documents") {
    // 26 Dec 2026 (owner): ownership from the seller's documents, when the
    // name on them matches the seller's verified ID and they are for this business.
    if (input.type !== "ownership") throw new Error("Documents verify ownership only.");
    const ids = [...new Set(input.docIds ?? [])];
    if (!ids.length) throw new Error("Choose the document(s) you checked.");
    const { data: docs } = await admin.from("listing_ownership_docs").select("id, listing_id, status").in("id", ids);
    if (!docs || docs.length !== ids.length || docs.some((d) => d.listing_id !== listing.id || d.status === "rejected" || d.status === "removed")) {
      throw new Error("Those documents don't belong to this listing.");
    }
    const { data: seller } = await admin.from("profiles").select("is_verified, legal_name").eq("id", listing.seller_id).maybeSingle();
    if (!seller?.is_verified) throw new Error("The seller's ID must be verified first, so the name on the document can be compared with it.");
    if (!input.nameMatchesId) throw new Error("Confirm the name on the document matches the seller's verified ID.");
    if (!input.docMatchesBusiness) throw new Error("Confirm the document is for this listing's business (same domain, app or company).");
    if (!input.rightToSell) throw new Error("Confirm nothing suggests another owner or a rule that blocks the sale.");
    acceptedDocIds = ids;
    ownershipSummary = "Ownership documents in the seller's verified name, checked by Durqo.";
  } else if (input.method === "proof_screenshots") {
    // Owner decision 26 Dec 2026: income, profit or traffic checked against the
    // screenshots and figures the seller submitted with the listing.
    const kinds = PROOF_KINDS[input.type] ?? [];
    const { count } = await admin
      .from("listing_images")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", listing.id)
      .in("kind", kinds);
    if (!count) throw new Error("This listing has no uploaded screenshots for this check. Ask the seller to add them, or use a recording.");
    if (!input.proofMatches) {
      throw new Error("Confirm the screenshots match the months and figures the seller entered, and nothing looks edited.");
    }
    ownershipSummary =
      input.type === "traffic"
        ? "Checked against the seller's analytics screenshots by Durqo."
        : input.type === "profit"
          ? "Checked against the seller's income screenshots and expense figures by Durqo."
          : "Checked against the seller's income screenshots by Durqo.";
  } else if (input.method === "live_call") {
    // Owner decision 26 Dec 2026: an admin may approve any check after a live
    // video call with the seller, with the date and what was seen recorded.
    // 28 Dec 2026: today unless the admin picked another day.
    const d = (input.callDate || new Date().toISOString()).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Enter the date of the call.");
    const callAt = new Date(`${d}T12:00:00Z`).getTime();
    if (callAt > Date.now() + 86400000) throw new Error("The call date can't be in the future.");
    if (callAt < Date.now() - 30 * 86400000) throw new Error("Record the call within 30 days of it.");
    if (!input.sawLive) throw new Error("Confirm you saw the seller log in live and checked it yourself.");
    if (input.type === "ownership" && !input.rightToSell) {
      throw new Error("Confirm nothing suggests another owner or a rule that blocks the sale.");
    }
    const nice = new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    ownershipSummary = `Checked on a live video call with Durqo on ${nice}.`;
  } else if (input.method === "video_walkthrough") {
    // 26 Dec 2026: manual check from the seller's Loom recording.
    if (!input.videoId) throw new Error("Choose the seller's recording.");
    const { data: vid } = await admin
      .from("listing_verification_videos")
      .select("id, listing_id, checks, status")
      .eq("id", input.videoId)
      .maybeSingle();
    if (!vid || vid.listing_id !== listing.id || vid.status === "rejected" || !(vid.checks as string[]).includes(input.type)) {
      throw new Error("That recording doesn't cover this check.");
    }
    if (input.type === "ownership" && !input.rightToSell) {
      throw new Error("Confirm the seller logged in to the account that controls the business.");
    }
    acceptedVideoId = vid.id as string;
    ownershipSummary = "The seller showed this live in a screen recording reviewed by Durqo.";
  } else if (input.method === "youtube_connected") {
    // 28 Dec 2026: the seller signed in with Google and connected the channel
    // (listing_youtube_connections). Traffic and revenue are verified automatically;
    // ownership needs the admin to confirm it is the listing's channel.
    if (input.type !== "ownership") throw new Error("Traffic and revenue from YouTube are verified automatically.");
    const { data: yt } = await admin
      .from("listing_youtube_connections")
      .select("status, channel_id")
      .eq("listing_id", listing.id)
      .maybeSingle();
    if (!yt || yt.status !== "active" || !yt.channel_id) {
      throw new Error("This needs an active YouTube connection on this listing. Ask the seller to connect or reconnect it.");
    }
    if (!input.gaPropertyMatches) throw new Error("Confirm that the connected channel is this listing's channel.");
    if (!input.rightToSell) throw new Error("Confirm that nothing suggests another owner, licence or platform rule blocks the sale.");
    ownershipSummary = "The seller connected this YouTube channel (signed in with Google), showing they control it.";
  } else if (input.method === "gsc_connected") {
    // 28 Dec 2026: the seller connected the website's Search Console (listing_gsc_connections).
    // Traffic is verified automatically when the site matches; an admin can also
    // record it here (30 Dec 2026, owner). Ownership needs a verified site owner.
    if (input.type !== "ownership" && input.type !== "traffic") throw new Error("Search Console can verify ownership or traffic only.");
    const { data: gsc } = await admin
      .from("listing_gsc_connections")
      .select("status, site_url, permission_level")
      .eq("listing_id", listing.id)
      .maybeSingle();
    if (!gsc || gsc.status !== "active" || !gsc.site_url) {
      throw new Error("This needs an active Search Console connection on this listing. Ask the seller to connect or reconnect it.");
    }
    if (input.type === "ownership" && gsc.permission_level !== "siteOwner") throw new Error("The seller is not an owner of this site in Search Console, so it can't prove ownership.");
    if (!input.gaPropertyMatches) throw new Error("Confirm that the connected Search Console site is this listing's website.");
    if (input.type === "ownership" && !input.rightToSell) throw new Error("Confirm that nothing suggests another owner, licence or platform rule blocks the sale.");
    ownershipSummary =
      input.type === "ownership"
        ? "The seller connected this website's Google Search Console as its verified owner."
        : "Clicks and impressions read from the website's Google Search Console, connected by the seller.";
  } else if (input.type === "ownership" || input.type === "traffic") {
    // The seller signed in with Google and connected the property (listing_ga_connections).
    const { data: conn } = await admin
      .from("listing_ga_connections")
      .select("status, ga_property_id")
      .eq("listing_id", listing.id)
      .maybeSingle();
    if (!conn || conn.status !== "active" || !conn.ga_property_id) {
      throw new Error("This check needs an active Google Analytics connection on this listing. Ask the seller to connect or reconnect it.");
    }
    if (!input.gaPropertyMatches) {
      throw new Error("Confirm that the connected Analytics property belongs to this listing's website.");
    }
    if (input.type === "ownership" && !input.rightToSell) {
      throw new Error("Confirm that nothing suggests another owner, licence or platform rule blocks the sale.");
    }
    ownershipSummary =
      input.type === "ownership"
        ? "The seller connected this website's Google Analytics, showing they control the site."
        : "Visitors read from the website's Google Analytics, connected by the seller.";
  }
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  if (input.type !== "ownership") {
    // 28 Dec 2026 (owner): the months are filled in automatically unless the
    // admin changed them: revenue = the months the seller reported income in
    // the last 12 full months, traffic = the last 12 full months.
    let fromMonth = input.periodStart?.slice(0, 7) || "";
    let toMonth = input.periodEnd?.slice(0, 7) || "";
    if (!fromMonth || !toMonth) {
      const d = defaultCheckPeriod(new Date());
      if (input.type === "revenue" || input.type === "profit") {
        const { data: ms } = await admin
          .from("listing_monthly_stats")
          .select("month, income")
          .eq("listing_id", listing.id)
          .gte("month", `${d.from}-01`)
          .lte("month", `${d.to}-01`);
        const withIncome = (ms ?? []).filter((r) => Number(r.income ?? 0) > 0).map((r) => String(r.month).slice(0, 7)).sort();
        fromMonth = fromMonth || withIncome[0] || d.from;
        toMonth = toMonth || withIncome[withIncome.length - 1] || d.to;
      } else {
        fromMonth = fromMonth || d.from;
        toMonth = toMonth || d.to;
      }
    }
    periodStart = `${fromMonth}-01`;
    const [y, m] = toMonth.split("-").map(Number);
    periodEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // last day of that month
    if (periodEnd < periodStart) throw new Error("The last month is before the first month.");
  }

  // 28 Dec 2026 (owner): checks no longer expire. Buyers see the date checked
  // (and "data up to"), and a quiet note once it is over 6 months old.
  const expiresAt = null;

  const { error } = await admin.from("listing_verifications").insert({
    listing_id: listing.id,
    check_type: input.type,
    status: "verified",
    source_kind: ["ga4_connected", "stripe_connected", "youtube_connected", "gsc_connected"].includes(input.method) ? "connected_source" : "manual_review",
    provider:
      input.method === "ga4_connected"
        ? "ga4"
        : input.method === "stripe_connected"
          ? "stripe"
          : input.method === "youtube_connected"
            ? "youtube"
            : input.method === "gsc_connected"
              ? "gsc"
              : null,
    method: input.method,
    asset_control: input.type === "ownership" ? true : null,
    right_to_sell: input.type === "ownership" ? true : null,
    period_start: periodStart,
    period_end: periodEnd,
    public_summary: input.publicSummary?.trim().slice(0, 240) || ownershipSummary,
    internal_notes: input.internalNotes?.trim().slice(0, 2000) || null,
    verified_by: actor.id,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);
  await notifyCheckVerified(listing.id, input.type, input.method, false);
  await resolveDoneRequests(admin, listing.id);
  if (acceptedDocIds.length) {
    await admin
      .from("listing_ownership_docs")
      .update({ status: "accepted", reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
      .in("id", acceptedDocIds);
  }
  if (acceptedVideoId) {
    await admin
      .from("listing_verification_videos")
      .update({ status: "accepted", reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
      .eq("id", acceptedVideoId);
  }

  await logActivity(admin, {
    kind: "listing_check_verified",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `${CHECK_LABELS[input.type]} verified`,
    details: [methodLabel(input.method), periodStart && periodEnd ? `${periodStart} to ${periodEnd}` : ""]
      .filter(Boolean)
      .join(" · "),
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}

// 2 Jan 2027 (owner: "admin verify korbe oi gulo jonno seller er kache
// notification o jabe"): a rejected ownership document and a revoked check
// now email the seller too, like a verified check (verification-notify).
async function emailSeller(admin: NonNullable<ReturnType<typeof createAdminClient>>, sellerId: string | null, subject: string, html: string) {
  if (!sellerId) return;
  try {
    const { data } = await admin.auth.admin.getUserById(sellerId);
    const to = data?.user?.email;
    if (to) await sendEmail(to, subject, html);
  } catch (e) {
    console.warn("[verification] seller email failed:", e);
  }
}

async function endListingCheckImpl(listingId: string, verificationId: string, reason: string) {
  const { actor, admin, listing } = await context(listingId);
  const why = reason.trim();
  if (why.length < 5) throw new Error("Write a short reason.");
  const { data: row, error } = await admin
    .from("listing_verifications")
    .update({ status: "revoked", ended_reason: `${why} (by ${actor.full_name ?? "admin"})`.slice(0, 500) })
    .eq("id", verificationId)
    .eq("listing_id", listingId)
    .eq("status", "verified")
    .select("check_type")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("This check is no longer active.");

  await logActivity(admin, {
    kind: "listing_check_ended",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `${CHECK_LABELS[row.check_type as CheckType]} check revoked`,
    details: why,
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  const label = CHECK_LABELS[row.check_type as CheckType];
  await emailSeller(
    admin,
    listing.seller_id as string | null,
    `${label} is no longer verified: ${listing.title}`,
    `<p>Durqo's team ended the <b>${esc(label)}</b> check on <b>${esc(String(listing.title))}</b>, so it now shows as not verified.</p>
     <p>Reason: ${esc(why)}</p>
     <p>You can verify it again from your listing's <b>Get your listing verified</b> card.</p>
     <p><a href="https://www.durqo.com/dashboard/seller/listings/${listing.id}/edit">Open your listing</a></p><p>- Durqo</p>`
  );
  refresh(listing.slug, listing.id);
}

async function setRevenueStatusImpl(listingId: string, status: RevenueStatus | null) {
  const { actor, admin, listing } = await context(listingId);
  if (status !== null && !["revenue", "pre_revenue", "not_disclosed"].includes(status)) throw new Error("Unknown status.");
  const { error } = await admin
    .from("listings")
    .update({ revenue_status: status, revenue_status_set_at: new Date().toISOString(), revenue_status_set_by: actor.id })
    .eq("id", listingId);
  if (error) throw new Error(error.message);
  await logActivity(admin, {
    kind: "listing_revenue_status_set",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `Revenue status: ${status ? REVENUE_STATUS_LABELS[status] : "not set"}`,
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}

// 26 Dec 2026: a screen recording that can't be accepted goes back to the
// seller with the reason (shown on their listing and emailed).
async function rejectVerificationVideoImpl(listingId: string, videoId: string, reason: string) {
  const { actor, admin, listing } = await context(listingId);
  const why = reason.trim();
  if (why.length < 5) throw new Error("Write a short reason for the seller.");
  const { data: vid } = await admin.from("listing_verification_videos").select("id, listing_id, seller_id, status").eq("id", videoId).maybeSingle();
  if (!vid || vid.listing_id !== listing.id) throw new Error("Recording not found.");
  if (vid.status !== "pending") throw new Error("This recording was already reviewed.");
  const { error } = await admin
    .from("listing_verification_videos")
    .update({ status: "rejected", review_note: why.slice(0, 500), reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
    .eq("id", vid.id);
  if (error) throw new Error(error.message);
  const { data: u } = await admin.auth.admin.getUserById(vid.seller_id as string);
  if (u?.user?.email) {
    await sendEmail(
      u.user.email,
      `Your verification video for ${listing.title}`,
      `<p>Thanks for sending a screen recording for <b>${esc(listing.title)}</b>. Durqo couldn't accept it yet:</p>
       <p><i>${esc(why)}</i></p>
       <p>You can record a new one and send it from your listing: <a href="https://www.durqo.com/dashboard/seller/listings/${listing.id}/edit#get-verified">Get verified</a>.</p><p>- Durqo</p>`
    );
  }
  refresh(listing.slug, listing.id);
}

// 26 Dec 2026: ask the seller for stronger proof (connect an account, send a
// Loom recording or join a live call) when their screenshots don't look
// authentic. Emailed and shown on the seller's "Get verified" card; never
// unpublishes the listing.
const ASK_LABEL: Record<string, string> = {
  connect: "connect the business's account (for example Google Analytics)",
  access: "give Durqo access to the account that controls the business (the steps for your category are on your listing's Get verified card)",
  video: "send a short Loom screen recording",
  live_call: "join a short live video call with Durqo",
};
async function requestStrongerProofImpl(listingId: string, input: { checks: CheckType[]; options: string[]; note?: string }) {
  const { actor, admin, listing } = await context(listingId);
  const checks = [...new Set(input.checks)].filter((c) => TYPES.includes(c));
  const options = [...new Set(input.options)].filter((o) => o in ASK_LABEL);
  if (!checks.length) throw new Error("Choose which checks need stronger proof.");
  if (!options.length) throw new Error("Choose at least one way for the seller to prove it.");
  const note = input.note?.trim().slice(0, 1000) || null;
  const { error } = await admin
    .from("listing_verification_requests")
    .insert({ listing_id: listing.id, checks, options, note, created_by: actor.id });
  if (error) throw new Error(error.message);

  const { data: row } = await admin.from("listings").select("seller_id").eq("id", listing.id).maybeSingle();
  const { data: u } = row ? await admin.auth.admin.getUserById(row.seller_id as string) : { data: null };
  if (u?.user?.email) {
    await sendEmail(
      u.user.email,
      `Help us verify ${listing.title}`,
      `<p>Durqo looked at the proof you sent for <b>${esc(listing.title)}</b>: ${checks.map((c) => CHECK_LABELS[c]).join(", ")}.</p>
       <p>To mark ${checks.length > 1 ? "these checks" : "this check"} as verified, please ${options.map((o) => ASK_LABEL[o]).join(", or ")}.</p>
       ${note ? `<p><i>${esc(note)}</i></p>` : ""}
       <p><a href="https://www.durqo.com/dashboard/seller/listings/${listing.id}/edit#get-verified">Open Get verified on your listing</a></p>
       <p>Your listing stays live in the meantime.</p><p>- Durqo</p>`
    );
  }
  await logActivity(admin, {
    kind: "listing_proof_requested",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: "Asked the seller for stronger proof",
    details: `${checks.map((c) => CHECK_LABELS[c]).join(", ")} · ${options.join(", ")}`,
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}

// An open request is done once every check it asked for has been verified after it was made.
async function resolveDoneRequests(admin: NonNullable<ReturnType<typeof createAdminClient>>, listingId: string) {
  const { data: open } = await admin
    .from("listing_verification_requests")
    .select("id, checks, created_at")
    .eq("listing_id", listingId)
    .is("resolved_at", null);
  if (!open?.length) return;
  const { data: recs } = await admin
    .from("listing_verifications")
    .select("check_type, verified_at")
    .eq("listing_id", listingId)
    .eq("status", "verified");
  for (const r of open) {
    const done = (r.checks as string[]).every((c) =>
      (recs ?? []).some((v) => v.check_type === c && new Date(v.verified_at as string) >= new Date(r.created_at as string))
    );
    if (done) await admin.from("listing_verification_requests").update({ resolved_at: new Date().toISOString() }).eq("id", r.id);
  }
}

// Step 7 (26 Dec 2026): from the Seller Tracker, ask a seller whose live
// listing has no connection (or a broken one) to connect it, or to use a
// recording or live call instead. Recorded as an open request on the listing.
async function askToConnectImpl(listingId: string) {
  const { actor, admin, listing } = await context(listingId);
  const { data: open } = await admin
    .from("listing_verification_requests")
    .select("id")
    .eq("listing_id", listing.id)
    .is("resolved_at", null)
    .contains("options", ["connect"])
    .limit(1);
  if (open?.length) throw new Error("A request is already waiting for this seller.");
  const { data: conn } = await admin.from("listing_ga_connections").select("status").eq("listing_id", listing.id).maybeSingle();
  const broken = !!conn && conn.status !== "active";
  const { error } = await admin.from("listing_verification_requests").insert({
    listing_id: listing.id,
    checks: broken ? ["ownership", "traffic"] : ["ownership"],
    options: ["connect", "video", "live_call"],
    note: broken
      ? "The Google Analytics connection stopped working. Please reconnect it."
      : "Get your listing verified: connect an account where you have one, send a short Loom recording, or ask for a live call. Only what your business has is checked.",
    created_by: actor.id,
  });
  if (error) throw new Error(error.message);
  const { data: row } = await admin.from("listings").select("seller_id").eq("id", listing.id).maybeSingle();
  const { data: u } = row ? await admin.auth.admin.getUserById(row.seller_id as string) : { data: null };
  if (u?.user?.email) {
    await sendEmail(
      u.user.email,
      broken ? `Please reconnect Google Analytics for ${listing.title}` : `Get ${listing.title} verified on Durqo`,
      `<p>${
        broken
          ? `The Google Analytics connection on <b>${esc(listing.title)}</b> has stopped working, so buyers can't see your live traffic.`
          : `Buyers trust listings that are verified. <b>${esc(listing.title)}</b> isn't verified yet.`
      }</p>
       <p>It takes about a minute: open your listing, choose <b>Get your listing verified</b> and connect Google Analytics. If you can't connect, you can send a short Loom screen recording or ask Durqo for a live video call instead.</p>
       <p><a href="https://www.durqo.com/dashboard/seller/listings/${listing.id}/edit#get-verified">Get verified</a></p>
       <p>- Durqo</p>`
    );
  }
  await logActivity(admin, {
    kind: "listing_proof_requested",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: broken ? "Asked the seller to reconnect Google Analytics" : "Asked the seller to connect and get verified",
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  revalidatePath("/dashboard/admin/sellers");
  refresh(listing.slug, listing.id);
}

// 26 Dec 2026: open a seller's private ownership document (admin only; 5-minute link).
async function openOwnershipDocImpl(listingId: string, docId: string) {
  const { admin, listing } = await context(listingId);
  const { data: d } = await admin.from("listing_ownership_docs").select("path, name, listing_id").eq("id", docId).maybeSingle();
  if (!d || d.listing_id !== listing.id) throw new Error("Document not found.");
  const { data, error } = await admin.storage.from("ownership-docs").createSignedUrl(d.path as string, 300);
  if (error || !data) throw new Error("Couldn't open the document.");
  return data.signedUrl;
}

// 26 Dec 2026: reject a seller's ownership document with a reason (the seller sees it).
async function rejectOwnershipDocImpl(listingId: string, docId: string, reason: string) {
  const { actor, admin, listing } = await context(listingId);
  const r = reason.trim();
  if (r.length < 5) throw new Error("Write a short reason the seller will see.");
  const { error } = await admin
    .from("listing_ownership_docs")
    .update({ status: "rejected", review_note: r.slice(0, 500), reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
    .eq("id", docId)
    .eq("listing_id", listing.id)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  await emailSeller(
    admin,
    listing.seller_id as string | null,
    `Ownership document not accepted: ${listing.title}`,
    `<p>Durqo's team couldn't accept an ownership document you uploaded for <b>${esc(String(listing.title))}</b>.</p>
     <p>Reason: ${esc(r)}</p>
     <p>You can upload another document, connect your account, give Durqo access or ask for a live call from the <b>Business ownership</b> options on your listing.</p>
     <p><a href="https://www.durqo.com/dashboard/seller/listings/${listing.id}/edit">Open your listing</a></p><p>- Durqo</p>`
  );
  revalidatePath(`/dashboard/admin/listings/${listing.id}/edit`);
}

// Readable errors in production (see src/lib/action-result.ts). Next.js
// redirects/not-found are rethrown untouched.
async function safeAction<T>(fn: () => Promise<T>): Promise<T | ActionError> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    return { actionError: e instanceof Error ? e.message : "Couldn't save." };
  }
}

export async function recordListingCheck(input: RecordCheckInput) {
  return safeAction(() => recordListingCheckImpl(input));
}

export async function endListingCheck(listingId: string, verificationId: string, reason: string) {
  return safeAction(() => endListingCheckImpl(listingId, verificationId, reason));
}

export async function setRevenueStatus(listingId: string, status: RevenueStatus | null) {
  return safeAction(() => setRevenueStatusImpl(listingId, status));
}

export async function rejectVerificationVideo(listingId: string, videoId: string, reason: string) {
  return safeAction(() => rejectVerificationVideoImpl(listingId, videoId, reason));
}

export async function requestStrongerProof(listingId: string, input: { checks: CheckType[]; options: string[]; note?: string }) {
  return safeAction(() => requestStrongerProofImpl(listingId, input));
}

export async function askToConnect(listingId: string) {
  return safeAction(() => askToConnectImpl(listingId));
}

export async function openOwnershipDoc(listingId: string, docId: string) {
  return safeAction(() => openOwnershipDocImpl(listingId, docId));
}

export async function rejectOwnershipDoc(listingId: string, docId: string, reason: string) {
  return safeAction(() => rejectOwnershipDocImpl(listingId, docId, reason));
}

// 28 Dec 2026: admin reads the seller's connected YouTube channel again
// (channel, stats, views, revenue) from the "What the seller sent" panel.
async function refreshYouTubeImpl(listingId: string) {
  const { listing } = await context(listingId);
  await syncYouTubeConnection(listing.id as string);
  refresh(listing.slug as string | null, listing.id as string);
  return { ok: true as const };
}

export async function refreshYouTube(listingId: string) {
  return safeAction(() => refreshYouTubeImpl(listingId));
}
