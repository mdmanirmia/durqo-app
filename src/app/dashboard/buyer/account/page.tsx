import DashboardShell from "@/components/dashboard/DashboardShell";
import { BUYER_NAV } from "@/lib/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import AccountForm from "./AccountForm";
import PushNotificationsCard from "@/components/dashboard/PushNotificationsCard";
import EmailPreferencesCard from "@/components/dashboard/EmailPreferencesCard";
import { mayReceiveMarketing } from "@/lib/marketing-consent";
import type { AlertPrefs } from "@/lib/alert-preferences";
import { CATEGORIES } from "@/lib/categories";

// 2026-09-23 Account Details follow-up: a buyer who saved a name before
// first_name/last_name existed (migration 056) only has full_name on file --
// split it once here so the form shows something sensible on first load
// instead of two blank fields. Purely a display fallback: nothing is
// written back until the buyer actually saves the form.
function splitFullName(fullName: string): { first: string; last: string } {
  const trimmed = fullName.trim();
  if (!trimmed) return { first: "", last: "" };
  const parts = trimmed.split(/\s+/);
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

export default async function BuyerAccountPage() {
  const supabase = await createClient();

  let initialFirstName = "";
  let initialLastName = "";
  let initialCountry = "";
  let initialAddress = "";
  let initialEmail = "";
  let marketingOn = false;
  let alertPrefs: AlertPrefs | null = null;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      initialEmail = user.email ?? "";
      const { data: profile } = await supabase
        .from("profiles")
        .select("first_name, last_name, full_name, country, address, marketing_consent, listing_alerts_opt_out")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.first_name || profile?.last_name) {
        initialFirstName = profile.first_name ?? "";
        initialLastName = profile.last_name ?? "";
      } else {
        const split = splitFullName(profile?.full_name ?? "");
        initialFirstName = split.first;
        initialLastName = split.last;
      }
      initialCountry = profile?.country ?? "";
      initialAddress = profile?.address ?? "";
      marketingOn = profile ? mayReceiveMarketing(profile) : false;
      // Step 9: the buyer's choices for the daily new-listing email.
      const { data: pr } = await supabase
        .from("buyer_alert_preferences")
        .select("category_ids, min_price, max_price, earning_only")
        .eq("user_id", user.id)
        .maybeSingle();
      alertPrefs = pr
        ? { categoryIds: (pr.category_ids as string[]) ?? [], minPrice: pr.min_price != null ? Number(pr.min_price) : null, maxPrice: pr.max_price != null ? Number(pr.max_price) : null, earningOnly: !!pr.earning_only }
        : null;
    }
  }

  return (
    <DashboardShell title="Buyer Dashboard" nav={BUYER_NAV} switchHref="/dashboard/seller" switchLabel="Go to Seller Dashboard">
      <h2 className="mb-4 text-xl">Account details</h2>
      <AccountForm
        initialFirstName={initialFirstName}
        initialLastName={initialLastName}
        initialCountry={initialCountry}
        initialAddress={initialAddress}
        initialEmail={initialEmail}
      />
      <PushNotificationsCard />
      <EmailPreferencesCard initialOn={marketingOn} prefs={alertPrefs} categories={CATEGORIES.map((c) => ({ id: c.id, name: c.name }))} />
    </DashboardShell>
  );
}
