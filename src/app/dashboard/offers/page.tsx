import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Step 12 (Dec 26, 2026): the link in offer emails. Opens the side of the
// user's most recently updated offer (seller or buyer).
export const dynamic = "force-dynamic";

export default async function OffersRedirect() {
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!supabase || !user) redirect("/login?next=/dashboard/offers");
  const { data } = await supabase
    .from("listing_offers")
    .select("seller_id")
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  redirect(data?.seller_id === user.id ? "/dashboard/seller/offers" : "/dashboard/buyer/offers");
}
