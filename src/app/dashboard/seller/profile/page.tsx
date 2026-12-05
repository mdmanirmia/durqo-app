import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/require-session";

// Dec 5, 2026: the seller dashboard's "Public Profile" menu item. Sends the
// signed-in seller to their own public profile (what buyers see: listings,
// sales, reviews, verified badge, join date, never their email).
export default async function SellerOwnProfileRedirect() {
  const user = await requireSession();
  redirect(`/seller/${user.id}`);
}
