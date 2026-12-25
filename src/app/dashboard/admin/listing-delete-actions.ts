"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";

// Dec 25, 2026 ("archive list gulo delete korar option rakho, single and
// bulk"): permanently delete Archived listings. Only Archived listings, and
// never one that has orders (orders/order_asset_snapshots keep the money
// trail; the database itself refuses those deletes). Everything else tied to
// the listing (images, stats, FAQs, messages, comments, wishlists, view
// history, requests, rejections, feature checkouts...) goes with it through
// ON DELETE CASCADE. Uploaded files in the listing-proofs bucket are removed
// too, best-effort.
const BUCKET = "listing-proofs";

export interface DeleteListingsResult {
  deleted: string[];
  skipped: { id: string; title: string; reason: string }[];
}

type Db = NonNullable<ReturnType<typeof createAdminClient>>;

async function removeListingFiles(db: Db, sellerId: string, listingId: string) {
  try {
    const base = `${sellerId}/${listingId}`;
    const paths: string[] = [];
    const { data: top } = await db.storage.from(BUCKET).list(base, { limit: 1000 });
    for (const entry of top ?? []) {
      if (entry.id) {
        paths.push(`${base}/${entry.name}`);
      } else {
        const { data: inner } = await db.storage.from(BUCKET).list(`${base}/${entry.name}`, { limit: 1000 });
        for (const f of inner ?? []) if (f.id) paths.push(`${base}/${entry.name}/${f.name}`);
      }
    }
    if (paths.length) await db.storage.from(BUCKET).remove(paths);
  } catch (err) {
    console.error("[delete listing] file cleanup failed:", err);
  }
}

export async function deleteArchivedListings(ids: string[]): Promise<DeleteListingsResult> {
  const actor = await requireAdmin();
  const db = createAdminClient();
  if (!db) throw new Error("Admin client unavailable");
  const unique = [...new Set(ids)].slice(0, 200);
  if (!unique.length) return { deleted: [], skipped: [] };

  const [{ data: listings }, { data: orders }, { data: snapshots }] = await Promise.all([
    db.from("listings").select("id, title, status, seller_id").in("id", unique),
    db.from("orders").select("listing_id").in("listing_id", unique),
    db.from("order_asset_snapshots").select("listing_id").in("listing_id", unique),
  ]);
  const withOrders = new Set([...(orders ?? []), ...(snapshots ?? [])].map((o) => o.listing_id as string));

  const result: DeleteListingsResult = { deleted: [], skipped: [] };
  for (const l of listings ?? []) {
    const title = (l.title as string) || "Untitled listing";
    if (l.status !== "archived") {
      result.skipped.push({ id: l.id, title, reason: "Only Archived listings can be deleted." });
      continue;
    }
    if (withOrders.has(l.id)) {
      result.skipped.push({ id: l.id, title, reason: "It has orders, so it's kept for the payment records." });
      continue;
    }
    const { error } = await db.from("listings").delete().eq("id", l.id).eq("status", "archived");
    if (error) {
      result.skipped.push({ id: l.id, title, reason: error.message });
      continue;
    }
    result.deleted.push(l.id);
    if (l.seller_id) await removeListingFiles(db, l.seller_id as string, l.id);
    await logActivity(db, {
      kind: "listing_deleted",
      actorId: actor.id,
      actorName: actor.full_name ?? null,
      subjectType: "listing",
      subjectId: l.id,
      subjectLabel: title,
      title: `Permanently deleted "${title}"`,
    });
  }

  revalidatePath("/dashboard/admin/listings");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/seller/listings");
  return result;
}
