import DashboardShell from "@/components/dashboard/DashboardShell";
import { type UserRow } from "@/components/dashboard/analytics/UsersTable";
import AnalyticsOverview, { type OverviewExtras } from "@/components/dashboard/analytics/AnalyticsOverview";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ADMIN_EMAIL } from "@/lib/email";
import { CATEGORY_MAP } from "@/lib/categories";
import {
  fmtDate,
  fmtDateTime,
  loadActivityCounts,
  loadDevices,
  loadFunnel,
  loadHeatmap,
  loadInactive,
  loadOnline,
  loadPages,
  loadReturning,
  loadSearches,
  loadSeries,
  loadSources,
  loadUserStats,
  pageLabel,
  rangeQuery,
  resolveRange,
  sourceLabel,
} from "@/lib/user-analytics";

// Dec 20, 2026 ("akta analytics banate ... kon kon registered users kotobar
// login kore ... ki ki activity kore koto time active thake, kon kon page e
// thake", then "ja ja add korle valo hobe sob add kore"): Admin > Analytics.
// Admin accounts are left out of every figure.
export const dynamic = "force-dynamic";

function ago(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? "just now" : `${Math.round(s / 60)} min ago`;
}

function emailedWithinWeek(iso: string | null) {
  return Boolean(iso && Date.parse(iso) > Date.now() - 7 * 86_400_000);
}

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const range = resolveRange(sp);
  const inactiveDays = [14, 30, 60, 90].includes(Number(sp.inactive)) ? Number(sp.inactive) : 30;
  const admin = createAdminClient();
  if (!admin) return null;

  const [stats, series, pages, profilesRes, usersRes, online, funnel, returning, sources, devices, heat, searches, inactive] = await Promise.all([
    loadUserStats(admin, range),
    loadSeries(admin, range),
    loadPages(admin, range),
    admin.from("profiles").select("id, full_name, role"),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    loadOnline(admin),
    loadFunnel(admin, range),
    loadReturning(admin, range),
    loadSources(admin, range),
    loadDevices(admin, range),
    loadHeatmap(admin, range),
    loadSearches(admin, range, (id) => CATEGORY_MAP[id]?.name),
    loadInactive(admin, inactiveDays),
  ]);

  const profiles = new Map((profilesRes.data ?? []).map((p: { id: string; full_name: string | null; role: string | null }) => [p.id, p]));
  const emails = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const adminIds = [...profiles.values()].filter((p) => p.role === "admin").map((p) => p.id);
  const activity = await loadActivityCounts(admin, range, { excludeIds: adminIds });
  const q = rangeQuery(range);
  const nameOf = (id: string) => profiles.get(id)?.full_name?.trim() || emails.get(id) || "Unknown user";

  const rows: UserRow[] = stats.map((s) => ({
    id: s.user_id,
    name: nameOf(s.user_id),
    email: emails.get(s.user_id) ?? "",
    role: profiles.get(s.user_id)?.role ?? "buyer",
    logins: s.logins,
    visits: s.visits,
    active_days: s.active_days,
    page_views: s.page_views,
    active_seconds: s.active_seconds,
    last_seen: s.last_seen,
    last_seen_label: s.last_seen ? fmtDateTime(s.last_seen) : "—",
    top_page: s.top_path ? pageLabel(s.top_path) : "",
  }));

  const extras: OverviewExtras = {
    online: online
      .filter((o) => profiles.get(o.user_id)?.role !== "admin")
      .map((o) => ({
        id: o.user_id,
        name: nameOf(o.user_id),
        page: pageLabel(o.path),
        ago: ago(o.last_seen_at),
        device: o.device,
        href: `/dashboard/admin/analytics/${o.user_id}?range=today`,
      })),
    funnel,
    returning,
    visitSources: sources
      .filter((s) => s.kind === "visits")
      .sort((a, b) => b.n - a.n)
      .slice(0, 10)
      .map((s) => ({ label: sourceLabel(s.source), n: s.n })),
    signupSources: sources
      .filter((s) => s.kind === "signups")
      .sort((a, b) => b.n - a.n)
      .slice(0, 10)
      .map((s) => ({ label: sourceLabel(s.source), n: s.n })),
    devices,
    heat,
    searches,
    inactive: inactive.map((u) => ({
      id: u.user_id,
      name: u.full_name?.trim() || u.email,
      email: u.email,
      role: u.role,
      lastActive: u.last_active ? fmtDate(u.last_active) : "Never",
      lastEmailed: u.last_emailed ? fmtDate(u.last_emailed) : null,
      emailedRecently: emailedWithinWeek(u.last_emailed),
      href: `/dashboard/admin/analytics/${u.user_id}?range=6m`,
    })),
    inactiveDays,
    adminEmail: ADMIN_EMAIL,
    exportHref: `/api/admin/analytics-export?${q}`,
  };

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <AnalyticsOverview range={range} rows={rows} series={series} pages={pages} activity={activity} extras={extras} />
    </DashboardShell>
  );
}
