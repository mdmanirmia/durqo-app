import DashboardShell from "@/components/dashboard/DashboardShell";
import { type UserRow } from "@/components/dashboard/analytics/UsersTable";
import AnalyticsOverview from "@/components/dashboard/analytics/AnalyticsOverview";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  fmtDateTime,
  loadActivityCounts,
  loadPages,
  loadSeries,
  loadUserStats,
  pageLabel,
  resolveRange,
} from "@/lib/user-analytics";

// Dec 20, 2026 ("akta analytics banate ... kon kon registered users kotobar
// login kore ... ki ki activity kore koto time active thake, kon kon page e
// thake"): Admin > Analytics. Admin accounts are left out of every figure.
export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = resolveRange(sp);
  const admin = createAdminClient();

  const [stats, series, pages, profilesRes, usersRes] = admin
    ? await Promise.all([
        loadUserStats(admin, range),
        loadSeries(admin, range),
        loadPages(admin, range),
        admin.from("profiles").select("id, full_name, role"),
        admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ])
    : [[], [], [], { data: [] }, { data: { users: [] } }];

  const profiles = new Map((profilesRes.data ?? []).map((p: { id: string; full_name: string | null; role: string | null }) => [p.id, p]));
  const emails = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const adminIds = [...profiles.values()].filter((p) => p.role === "admin").map((p) => p.id);
  const activity = admin ? await loadActivityCounts(admin, range, { excludeIds: adminIds }) : null;

  const rows: UserRow[] = stats.map((s) => {
    const p = profiles.get(s.user_id);
    return {
      id: s.user_id,
      name: p?.full_name?.trim() || emails.get(s.user_id) || "Unknown user",
      email: emails.get(s.user_id) ?? "",
      role: p?.role ?? "buyer",
      logins: s.logins,
      visits: s.visits,
      active_days: s.active_days,
      page_views: s.page_views,
      active_seconds: s.active_seconds,
      last_seen: s.last_seen,
      last_seen_label: s.last_seen ? fmtDateTime(s.last_seen) : "—",
      top_page: s.top_path ? pageLabel(s.top_path) : "",
    };
  });

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <AnalyticsOverview range={range} rows={rows} series={series} pages={pages} activity={activity} />
    </DashboardShell>
  );
}
