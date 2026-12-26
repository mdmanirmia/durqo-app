"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { CHECK_LABELS, isLoomUrl, type CheckType } from "@/lib/verification";

const TYPES: CheckType[] = ["ownership", "revenue", "profit", "traffic"];

// 26 Dec 2026: the seller submits a Loom screen recording for checks that
// cannot be connected. Written by the server (users can only read their own
// rows, migration 101); the admin gets an email to review it.
export async function submitVerificationVideo(input: { listingId: string; url: string; checks: CheckType[]; note?: string }) {
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Not available right now." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Not available right now." };

  const { data: listing } = await admin.from("listings").select("id, title, seller_id").eq("id", input.listingId).maybeSingle();
  if (!listing || listing.seller_id !== user.id) return { ok: false, error: "Listing not found." };

  const url = input.url.trim();
  if (!isLoomUrl(url)) return { ok: false, error: "Paste the share link from Loom (it starts with https://www.loom.com/share/)." };
  const checks = [...new Set(input.checks)].filter((c) => TYPES.includes(c));
  if (!checks.length) return { ok: false, error: "Tick what the video shows." };
  const note = input.note?.trim().slice(0, 1000) || null;

  const { count } = await admin
    .from("listing_verification_videos")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", listing.id)
    .eq("status", "pending");
  if ((count ?? 0) >= 3) return { ok: false, error: "You already have 3 videos waiting for review. Durqo will review them first." };

  const { error } = await admin
    .from("listing_verification_videos")
    .insert({ listing_id: listing.id, seller_id: user.id, video_url: url, checks, note });
  if (error) return { ok: false, error: "Couldn't save. Please try again." };

  await sendEmail(
    ADMIN_EMAIL,
    `Verification video to review - ${listing.title}`,
    `<p>The seller of <b>${esc(listing.title)}</b> submitted a screen recording for: ${checks.map((c) => CHECK_LABELS[c]).join(", ")}.</p>
     <p><a href="${esc(url)}">Watch on Loom</a></p>${note ? `<p>Seller's note: ${esc(note)}</p>` : ""}
     <p><a href="https://www.durqo.com/dashboard/admin/listings/${listing.id}/edit#verification">Review it on the listing</a></p>`
  );
  revalidatePath(`/dashboard/seller/listings/${listing.id}/edit`);
  return { ok: true };
}
