import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/require-session";
import { createClient } from "@/lib/supabase/server";
import { sellerProfilePath } from "@/lib/seller-url";

// Dec 5, 2026: the seller dashboard's "Public Profile" menu item. Sends the
// signed-in seller to their own public profile (what buyers see: listings,
// sales, reviews, verified badge, join date, never their email), at its
// readable /seller/<name-slug> address.
export default async function SellerOwnProfileRedirect() {
  const user = await requireSession();
  const supabase = await createClient();
  const { data } = supabase
    ? await supabase.from("profiles").select("seller_slug").eq("id", user.id).maybeSingle()
    : { data: null };
  redirect(sellerProfilePath({ id: user.id, slug: data?.seller_slug as string | null | undefined }));
}
