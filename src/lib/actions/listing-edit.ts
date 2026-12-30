"use server";

import { refreshGscMatch } from "@/lib/integrations/google-extra.server";
import { endPreRevenueIfEarning, loadListingConnections, withoutLockedColumns, withoutLockedSeo } from "@/lib/data/listing-connections.server";

import { cleanUrl } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { sanitizeFileName } from "@/lib/sanitize-filename";
import { snapshotListing, diffSnapshots, sendListingChangeEmail, imageKindLabel, type ListingSnapshot } from "@/lib/listing-change-log";

// Shared by BOTH the admin edit form (dashboard/admin/listings/[id]/edit)
// and the seller edit form (dashboard/seller/listings/[id]/edit) — one
// persistence path for "edit an existing listing's full field set" so the
// two experiences can never silently drift apart. Every export re-checks
// the caller on its own (render-time gating isn't a security boundary —
// see requireAdmin() in src/lib/auth/admin.ts for the same reasoning), and
// always goes through the service-role client: a seller editing their own
// listing is normal RLS-legal (see listings_update_own etc. in schema.sql),
// but an admin editing someone else's isn't, and image uploads need the
// service-role client regardless (storage policies only allow the
// uploader's own id in the path — see listing_proofs_owner_insert).
const STORAGE_BUCKET = "listing-proofs";

export async function requireEditAccess(listingId: string) {
  const supabase = await createClient();
  if (!supabase) throw new Error("Backend isn't connected yet.");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("You need to be logged in.");

  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable.");

  const [{ data: profile }, { data: listing }] = await Promise.all([
    admin.from("profiles").select("role, is_active").eq("id", user.id).single(),
    admin.from("listings").select("id, seller_id").eq("id", listingId).single(),
  ]);
  if (!listing) throw new Error("Listing not found.");

  // Admin "Block" (profiles.is_active, migration 008) enforcement — this
  // action goes through the service-role client below, which bypasses the
  // listings_update_own RLS policy entirely, so a blocked seller's edit has
  // to be caught here in application code rather than at the database
  // layer (unlike listing creation/messages, which are hardened directly
  // in the database — see migration 052). Checked against the ACTING
  // user's own status, not the listing's owner, so this never gets in an
  // admin's way editing someone else's listing (an admin can't deactivate
  // their own account either — see setUserActive() — so this is always a
  // no-op for a real admin).
  if (profile && profile.is_active === false) {
    throw new Error("Your account has been blocked. Contact Durqo support for help.");
  }

  const isAdmin = profile?.role === "admin";
  if (!isAdmin && listing.seller_id !== user.id) {
    throw new Error("You don't have permission to edit this listing.");
  }

  return { admin, userId: user.id, isAdmin, sellerId: listing.seller_id as string };
}

export type ListingFullEditFields = {
  title: string;
  categoryId: string;
  businessUrl: string | null;
  location: string | null;
  price: number;
  discountedPrice: number | null;
  overview: string;
  saleIncludesAssets: string;
  saleIncludesSupport: string;
  quickStatColumns: Record<string, unknown>;
  niches: string[];
  loomVideoUrl: string | null;
  monetizationTypeIds: string[];
  monthlyExpenses: { label: string; amount: number }[];
  // Full replace of the 12-month proof-of-income series — every month key
  // present in the form is sent, even ones the seller left blank, so a
  // cleared field actually clears the stored row instead of leaving a
  // stale value behind.
  monthlyIncome: { month: string; income: number | null }[];
  gaAccessConfirmed: boolean | null;
  gscAccessConfirmed: boolean | null;
  // Websites/E-commerce only (Sep 19, 2026) — which platform the business
  // is built on (see src/lib/business-platforms.ts). Always sent (like
  // `location` above), so switching away from Websites/E-commerce clears a
  // stale value rather than leaving it silently saved.
  businessPlatform: string | null;
  // Undefined = this category has no SEO section, skip listing_seo_data
  // entirely. Present = upsert every key below (null clears a field the
  // seller had filled in before and just erased).
  seo?: Record<string, number | null>;
  socialStats: { platform: string; followers: number; url?: string }[];
  // YouTube Channels category only (Design & Development New.pdf, Sep 4
  // 2026). Undefined = category has neither section, skip both tables
  // entirely — same "undefined vs. present" convention as `seo` above.
  copyrightNotes?: string;
  topVideos?: { title: string; videoUrl: string; views: number | null; likes: number | null; duration: string; publishedOn: string | null }[];
  // YouTube Channel Overview panel (Channel URL auto-fill, Sep 4 2026).
  // Undefined = skip the table entirely; null = clear a previously-saved
  // overview (e.g. the seller cleared the Channel URL field); an object =
  // upsert the freshly-fetched values.
  channelOverview?: {
    channelTitle: string;
    channelHandle: string | null;
    channelAvatarUrl: string | null;
    channelCreatedOn: string | null;
    avgViewsPerVideo: number | null;
    recentAvgViews: number | null;
    recentAvgLikes: number | null;
    engagementRatePercent: number | null;
  } | null;
  // Asset Transfer System v2's structured "Sale Includes" list (migration
  // 036, listing_assets) — this IS "Assets included" now (2026-09-12); the
  // caller derives the fields.saleIncludesAssets string sent above from
  // these same rows' names rather than a separately-typed paragraph. `id`
  // present = an existing row being edited; absent = a new row the seller
  // just added in this session.
  // Always sent (never undefined, unlike seo/topVideos/channelOverview
  // above) — updateListingFull() itself decides whether anything actually
  // changed before touching the table, specifically so that saving
  // unrelated fields on this form never silently un-confirms an
  // already-confirmed asset list (see the comment at its call site below).
  listingAssets: { id?: string; name: string; buyerReceives: string; transferMethod: string; note: string }[];
  // Seller-authored Questions & Answers (listing_faqs — see QaListEditor.tsx).
  // Always sent (never undefined): applies to every category, not gated
  // like copyrightNotes/topVideos/channelOverview above. Full replace, same
  // reasoning as monthly income / social stats — the form always sends
  // every row it currently has.
  faqs: { question: string; answer: string }[];
  // Oct 24, 2026: how many new images the form is about to upload per
  // gallery right after this save (addListingImages runs after this call),
  // so the admin change email can mention them in the same message
  // instead of sending a separate email per gallery.
  pendingImageUploads?: Record<string, number>;
};

// Core listing row + every related "profile" table (quick stats live as
// flat columns on `listings` itself, everything else is 1:1 or 1:many).
export async function updateListingFull(listingId: string, fields: ListingFullEditFields) {
  const { admin, isAdmin, sellerId, userId } = await requireEditAccess(listingId);

  if (!fields.title.trim()) throw new Error("Title is required.");
  if (!Number.isFinite(fields.price) || fields.price < 0) throw new Error("Invalid price.");
  // Mandatory since 2026-09-16 (site owner request): re-checked here, not
  // just in ListingEditForm.tsx's client-side guard, since this is the one
  // choke point both the seller and admin edit forms actually persist
  // through — a listing can't be saved with zero named rows in the
  // structured "Assets included" list (listingAssets / listing_assets).
  if (!fields.listingAssets.some((r) => r.name.trim())) {
    throw new Error("Add at least one asset in Sale Includes before saving - listings can't be updated without at least one asset listed.");
  }

  // Sep 16, 2026 slug-URL change: `slug` is deliberately absent from this
  // update payload — it's generated once at creation (src/lib/slug.ts) and
  // never regenerated here, so a listing's public URL stays stable even
  // when its title changes. `.select("slug")` just reads back that
  // unchanged value for the notification emails below, at no extra
  // round-trip cost.
  // Oct 24, 2026: "before" picture for the admin change email (see
  // src/lib/listing-change-log.ts). Best-effort: a failed snapshot just
  // means no diff email, never a failed save.
  let beforeSnapshot: ListingSnapshot | null = null;
  try {
    beforeSnapshot = await snapshotListing(admin, listingId);
  } catch (err) {
    console.error("[listing-edit] before-snapshot failed:", err);
  }

  // 28 Dec 2026 (owner): numbers read from a working connection are locked;
  // only the automatic reads change them.
  const locks = await loadListingConnections(listingId);

  const { data: updatedListing, error: listingError } = await admin
    .from("listings")
    .update(withoutLockedColumns({
      title: fields.title,
      category_id: fields.categoryId,
      business_url: fields.businessUrl ? cleanUrl(fields.businessUrl) : fields.businessUrl,
      location: fields.location,
      price: fields.price,
      discounted_price: fields.discountedPrice,
      overview: fields.overview,
      sale_includes_assets: fields.saleIncludesAssets,
      sale_includes_support: fields.saleIncludesSupport,
      monthly_expenses: fields.monthlyExpenses,
      monetization_type_ids: fields.monetizationTypeIds,
      niches: fields.niches,
      loom_video_url: fields.loomVideoUrl,
      ...(fields.gaAccessConfirmed !== null ? { ga_access_confirmed: fields.gaAccessConfirmed } : {}),
      ...(fields.gscAccessConfirmed !== null ? { gsc_access_confirmed: fields.gscAccessConfirmed } : {}),
      business_platform: fields.businessPlatform,
      ...fields.quickStatColumns,
    }, locks))
    .eq("id", listingId)
    .select("slug")
    .single();
  if (listingError) throw new Error(listingError.message);

  // Structured asset list (listing_assets): full replace, but ONLY when the
  // content actually changed. Unlike monthly income / social stats below,
  // this table has a side effect on write — migration 036's trigger clears
  // listings.assets_confirmed_at on any insert/update/delete to a listing's
  // listing_assets rows, so a seller who's already confirmed their list
  // must re-confirm after a real edit. A naive always-replace here would
  // also clear that confirmation on every unrelated "Save Changes" click
  // (price, title, anything), which would be a real UX regression — so this
  // compares against what's currently stored and skips the write entirely
  // when nothing about the asset rows changed.
  {
    const { data: currentRows } = await admin
      .from("listing_assets")
      .select("id, name, buyer_receives, transfer_method, note")
      .eq("listing_id", listingId)
      .order("position", { ascending: true });

    const incoming = fields.listingAssets.filter((r) => r.name.trim());
    const normalize = (r: { name: string; buyerReceives?: string | null; transferMethod?: string | null; note?: string | null }) =>
      JSON.stringify([r.name.trim(), r.buyerReceives?.trim() || null, r.transferMethod?.trim() || null, r.note?.trim() || null]);

    const currentNormalized = (currentRows ?? []).map((r) =>
      normalize({ name: r.name, buyerReceives: r.buyer_receives, transferMethod: r.transfer_method, note: r.note })
    );
    const incomingNormalized = incoming.map((r) => normalize(r));
    const unchanged =
      currentNormalized.length === incomingNormalized.length &&
      currentNormalized.every((v, i) => v === incomingNormalized[i]);

    if (!unchanged) {
      const { error: deleteAssetsError } = await admin.from("listing_assets").delete().eq("listing_id", listingId);
      if (deleteAssetsError) throw new Error(`Saving the asset list failed: ${deleteAssetsError.message}`);
      if (incoming.length) {
        const { error: insertAssetsError } = await admin.from("listing_assets").insert(
          incoming.map((r, i) => ({
            listing_id: listingId,
            position: i,
            name: r.name.trim(),
            buyer_receives: r.buyerReceives?.trim() || null,
            transfer_method: r.transferMethod?.trim() || null,
            note: r.note?.trim() || null,
          }))
        );
        if (insertAssetsError) throw new Error(`Saving the asset list failed: ${insertAssetsError.message}`);
      }

      // Instant confirm (2026-09-12, per the site owner's explicit
      // request): there's no separate "Confirm this list" step anymore —
      // saving a non-empty asset list confirms it immediately. Migration
      // 036's trigger already cleared assets_confirmed_at to null as a
      // side effect of the delete+insert just above; this either re-sets it
      // to now() (list has at least one named asset) or leaves it null
      // (list was cleared out entirely) in one explicit, deliberate write —
      // never left to whatever the trigger's default happened to do.
      const { error: confirmError } = await admin
        .from("listings")
        .update({ assets_confirmed_at: incoming.length ? new Date().toISOString() : null })
        .eq("id", listingId);
      if (confirmError) throw new Error(`Confirming the asset list failed: ${confirmError.message}`);
    }
  }
  // 30 Dec 2026: the website may have changed; re-check the Search Console match
  // and verify traffic automatically when it now matches.
  await refreshGscMatch(listingId).catch(() => null);


  // Monthly income: replace only the months the form actually sent (its 12
  // slots, blank ones included, so a cleared month is removed).
  // Oct 8, 2026 ("previous data delete koirona"): the form's window is now
  // the rolling last 12 months (src/lib/income-months.ts), so this used to
  // be a full replace that would silently drop any older month that had
  // rolled out of the window. Older months are now left untouched; the
  // listing page and averages only ever use the most recent 12.
  // Locked while income is connected: the connected account fills these months.
  const sentMonths = locks.income ? [] : fields.monthlyIncome.map((r) => r.month);
  if (sentMonths.length) {
    const { error: deleteMonthlyError } = await admin
      .from("listing_monthly_stats")
      .delete()
      .eq("listing_id", listingId)
      .in("month", sentMonths);
    if (deleteMonthlyError) throw new Error(deleteMonthlyError.message);
  }
  const monthlyRows = (locks.income ? [] : fields.monthlyIncome)
    .filter((r) => r.income !== null)
    .map((r) => ({ listing_id: listingId, month: r.month, income: r.income }));
  if (monthlyRows.length) {
    const { error } = await admin.from("listing_monthly_stats").insert(monthlyRows);
    if (error) throw new Error(`Saving monthly income failed: ${error.message}`);
  }
  // 28 Dec 2026 (owner): a pre-revenue listing whose seller now enters income
  // leaves pre-revenue; Durqo is told so the revenue can be checked.
  const earnedRow = monthlyRows.filter((r) => Number(r.income) > 0).pop();
  if (earnedRow) {
    await endPreRevenueIfEarning(listingId, "seller", `seller entered $${earnedRow.income} for ${String(earnedRow.month).slice(0, 7)}`).catch(() => false);
  }

  if (fields.seo) {
    const { error } = await admin
      .from("listing_seo_data")
      .upsert({ listing_id: listingId, ...withoutLockedSeo(fields.seo, locks) }, { onConflict: "listing_id" });
    if (error) throw new Error(`Saving SEO data failed: ${error.message}`);
  }

  // Social stats: full replace, same reasoning as monthly income above.
  const { error: deleteSocialError } = await admin.from("listing_social_stats").delete().eq("listing_id", listingId);
  if (deleteSocialError) throw new Error(deleteSocialError.message);
  const socialRows = fields.socialStats
    .filter((r) => r.platform)
    .map((r) => ({ listing_id: listingId, platform: r.platform, followers: r.followers, url: r.url || null }));
  if (socialRows.length) {
    const { error } = await admin.from("listing_social_stats").insert(socialRows);
    if (error) throw new Error(`Saving social stats failed: ${error.message}`);
  }

  // Copyright Notes: upsert, same 1:1 pattern as listing_seo_data.
  // `updated_on` is stamped with today's date on every save, matching
  // the "This data was updated on <date>" line on the public listing —
  // sellers never type this date themselves.
  if (fields.copyrightNotes !== undefined) {
    const { error } = await admin
      .from("listing_copyright_notes")
      .upsert(
        { listing_id: listingId, notes: fields.copyrightNotes, updated_on: new Date().toISOString().slice(0, 10) },
        { onConflict: "listing_id" }
      );
    if (error) throw new Error(`Saving Copyright Notes failed: ${error.message}`);
  }

  // Top Performing Videos: full replace, same delete-then-insert reasoning
  // as monthly income / social stats above (the form always sends every
  // row it has, blanks included).
  if (fields.topVideos !== undefined && !locks.youtube) {
    const { error: deleteVideosError } = await admin.from("listing_top_videos").delete().eq("listing_id", listingId);
    if (deleteVideosError) throw new Error(deleteVideosError.message);
    const videoRows = fields.topVideos
      .filter((v) => v.title)
      .map((v, i) => ({
        listing_id: listingId,
        rank: i + 1,
        title: v.title,
        video_url: v.videoUrl || null,
        views: v.views,
        likes: v.likes,
        duration: v.duration || null,
        published_on: v.publishedOn,
      }));
    if (videoRows.length) {
      const { error } = await admin.from("listing_top_videos").insert(videoRows);
      if (error) throw new Error(`Saving Top Performing Videos failed: ${error.message}`);
    }
  }

  // Questions & Answers (listing_faqs): full replace, same delete-then-
  // insert reasoning as monthly income / social stats above.
  {
    const { error: deleteFaqsError } = await admin.from("listing_faqs").delete().eq("listing_id", listingId);
    if (deleteFaqsError) throw new Error(deleteFaqsError.message);
    const faqRows = fields.faqs
      .filter((f) => f.question.trim() && f.answer.trim())
      .map((f, i) => ({ listing_id: listingId, question: f.question.trim(), answer: f.answer.trim(), sort_order: i }));
    if (faqRows.length) {
      const { error } = await admin.from("listing_faqs").insert(faqRows);
      if (error) throw new Error(`Saving Questions & Answers failed: ${error.message}`);
    }
  }

  // YouTube Channel Overview: upsert (1:1, same pattern as Copyright
  // Notes), or clear the row entirely when the seller removed the Channel
  // URL. `last_synced_at` defaults to now() on every write — the "This
  // data was updated on <date>" stamp on the public panel.
  if (locks.youtube) {
    // Locked: the connected channel fills the overview (updated daily).
  } else if (fields.channelOverview === null) {
    const { error } = await admin.from("listing_youtube_channel_overview").delete().eq("listing_id", listingId);
    if (error) throw new Error(`Clearing Channel Overview failed: ${error.message}`);
  } else if (fields.channelOverview !== undefined) {
    const c = fields.channelOverview;
    const { error } = await admin.from("listing_youtube_channel_overview").upsert(
      {
        listing_id: listingId,
        channel_title: c.channelTitle,
        channel_handle: c.channelHandle,
        channel_avatar_url: c.channelAvatarUrl,
        channel_created_on: c.channelCreatedOn,
        avg_views_per_video: c.avgViewsPerVideo,
        recent_avg_views: c.recentAvgViews,
        recent_avg_likes: c.recentAvgLikes,
        engagement_rate_percent: c.engagementRatePercent,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "listing_id" }
    );
    if (error) throw new Error(`Saving Channel Overview failed: ${error.message}`);
  }

  revalidatePath("/listing/[slug]", "page");
  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/seller");
  revalidatePath("/");
  revalidatePath("/buy");

  // Best-effort notifications — every edit emails support@durqo.com the
  // detailed change table (below); a seller editing their own listing also
  // gets their own confirmation email; an admin
  // editing someone else's listing (this same function is shared by both
  // edit forms — see the module comment above) now notifies the seller,
  // which previously sent no email at all. Failures here never surface to
  // the caller: sendEmail already swallows its own errors, same as every
  // other notification in this codebase.
  try {
    const hdrs = await headers();
    const host = hdrs.get("host");
    const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
    const listingUrl = `${origin}/listing/${updatedListing?.slug ?? listingId}`;

    // Oct 24, 2026: every save, by the seller or an admin, before or after
    // publishing, emails support@durqo.com a field-by-field Previous/New
    // table (replaces the old one-line "Listing updated" admin email,
    // which only fired for seller edits and said nothing about what
    // changed).
    if (beforeSnapshot) {
      const afterSnapshot = await snapshotListing(admin, listingId);
      const notes = Object.entries(fields.pendingImageUploads ?? {})
        .filter(([, n]) => n > 0)
        .map(([kind, n]) => `${n} new image${n === 1 ? "" : "s"} uploaded to ${imageKindLabel(kind)}`);
      await sendListingChangeEmail({
        admin,
        listingId,
        actorId: userId,
        actorIsAdmin: isAdmin,
        origin,
        changes: diffSnapshots(beforeSnapshot, afterSnapshot),
        notes,
      });
    }

    if (!isAdmin) {
      const emails = await getUserEmails(admin, [sellerId]);
      const sellerEmail = emails[sellerId];
      if (sellerEmail) {
        await sendEmail(
          sellerEmail,
          `Your listing "${fields.title}" was updated`,
          `<p>Your changes to "${fields.title}" have been saved.</p><p><a href="${listingUrl}">View your listing</a></p>`
        );
      }
    } else {
      const emails = await getUserEmails(admin, [sellerId]);
      const sellerEmail = emails[sellerId];
      if (sellerEmail) {
        await sendEmail(
          sellerEmail,
          `Your listing "${fields.title}" was updated by Durqo`,
          `<p>An admin made changes to your listing "${fields.title}". Please review it to make sure everything looks right.</p>
           <p><a href="${listingUrl}">View your listing</a></p>`
        );
      }
    }
  } catch (err) {
    console.error("[listing-edit] updateListingFull notification emails failed:", err);
  }
}

// One gallery's worth of newly-added files, uploaded straight to Storage
// with the service-role client (bypasses the owner-path-only storage
// policies — see the module comment above) then recorded in listing_images.
export async function addListingImages(listingId: string, kind: string, formData: FormData, month?: string) {
  const { admin, sellerId } = await requireEditAccess(listingId);

  const files = formData.getAll("files").filter((f): f is File => f instanceof File);
  for (const file of files) {
    // 2026-09-19 fix ("GA/GSC/Proof of Income images not always visible
    // after publishing"): sanitize the original filename before it becomes
    // part of the public Storage URL — see sanitize-filename.ts. An
    // un-sanitized name containing "#", "?", or similar reserved URL
    // characters (e.g. a screenshot named "Report #2.png") silently broke
    // the resulting getPublicUrl() link, so a screenshot loaded or not
    // purely depending on what the seller happened to name the file.
    const path = `${sellerId}/${listingId}/${kind}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: upErr } = await admin.storage.from(STORAGE_BUCKET).upload(path, bytes, {
      contentType: file.type || undefined,
    });
    if (upErr) throw new Error(`${kind} image upload failed: ${upErr.message}`);
    const { data: pub } = admin.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    // 29 Dec 2026: income images can belong to one month (Option 1 in Proof of Revenue).
    const monthOk = kind === "proof_of_income" && month && /^\d{4}-\d{2}(-\d{2})?$/.test(month);
    const { error: imgErr } = await admin.from("listing_images").insert({ listing_id: listingId, url: pub.publicUrl, kind, ...(monthOk ? { month } : {}) });
    if (imgErr) throw new Error(`Saving ${kind} image record failed: ${imgErr.message}`);
  }

  revalidatePath("/listing/[slug]", "page");
}

export async function deleteListingImage(listingId: string, imageId: string) {
  const { admin, userId, isAdmin } = await requireEditAccess(listingId);

  const { data: image } = await admin.from("listing_images").select("url, kind").eq("id", imageId).eq("listing_id", listingId).maybeSingle();

  const { error } = await admin.from("listing_images").delete().eq("id", imageId).eq("listing_id", listingId);
  if (error) throw new Error(error.message);

  // Oct 24, 2026: removing a proof image is a data change too, so it's
  // reported to support@durqo.com with the removed image's link as the
  // "Previous" value (the file itself stays in Storage).
  if (image) {
    const hdrs = await headers();
    const host = hdrs.get("host");
    const origin = host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
    await sendListingChangeEmail({
      admin,
      listingId,
      actorId: userId,
      actorIsAdmin: isAdmin,
      origin,
      changes: [{ field: `Image removed: ${imageKindLabel(image.kind as string)}`, before: image.url as string, after: "(removed)" }],
    });
  }

  revalidatePath("/listing/[slug]", "page");
}
