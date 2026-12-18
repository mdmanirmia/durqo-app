import DashboardShell from "@/components/dashboard/DashboardShell";
import AdminActivityList from "@/components/dashboard/AdminActivityList";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { listActivity } from "@/lib/admin-activity";

// Dec 17, 2026: full written history of admin and seller actions
// (admin_activity, migration 078): what was done, the reasons, who did it
// and when.
export const dynamic = "force-dynamic";

export default async function AdminActivityPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const rows = admin ? await listActivity(admin, 200) : [];

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="mb-1 text-xl">Activity History</h2>
      <p className="mb-6 max-w-[70ch] text-sm text-ink-soft">
        Everything that was done on listings, verifications and withdrawals, with the reasons, who did it and when. The latest 200 entries are shown.
      </p>
      <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]">
        <AdminActivityList rows={rows} />
      </div>
    </DashboardShell>
  );
}
