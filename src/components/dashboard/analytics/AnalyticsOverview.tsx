import { Clock, Eye, LogIn, MousePointerClick, Timer, Users } from "lucide-react";
import RangePicker from "@/components/dashboard/analytics/RangePicker";
import ActivityChart, { type ChartPoint } from "@/components/dashboard/analytics/ActivityChart";
import UsersTable, { type UserRow } from "@/components/dashboard/analytics/UsersTable";
import { ActivityGrid, Kpi, PagesList, SectionTitle, TopUsers } from "@/components/dashboard/analytics/parts";
import { ACTIVITY_KINDS, RANGE_OPTIONS, fmtDuration, rangeQuery, type ActivityKey, type DeviceRow, type Funnel, type HeatCell, type PageStat, type Range, type Returning, type Searches } from "@/lib/user-analytics";
import { BarList, DevicesCard, ExportLink, FunnelCard, Heatmap, OnlineNow, ReturningCard } from "@/components/dashboard/analytics/extras";
import { DailySummaryCard, InactiveUsers, type InactiveRow } from "@/components/dashboard/analytics/InactiveUsers";

export type OverviewExtras = {
  online: { id: string; name: string; page: string; ago: string; device: string | null; href: string }[];
  funnel: Funnel;
  returning: Returning;
  visitSources: { label: string; n: number }[];
  signupSources: { label: string; n: number }[];
  devices: DeviceRow[];
  heat: HeatCell[];
  searches: Searches;
  inactive: InactiveRow[];
  inactiveDays: number;
  adminEmail: string;
  exportHref: string;
};

// Dec 20, 2026: the Admin > Analytics overview (data loaded by
// src/app/dashboard/admin/analytics/page.tsx).
export default function AnalyticsOverview({
  range,
  rows,
  series,
  pages,
  activity,
  extras,
}: {
  range: Range;
  rows: UserRow[];
  series: ChartPoint[];
  pages: PageStat[];
  activity: Record<ActivityKey, number> | null;
  extras: OverviewExtras;
}) {
  const activeUsers = rows.length;
  const logins = rows.reduce((a, r) => a + r.logins, 0);
  const visits = rows.reduce((a, r) => a + r.visits, 0);
  const pageViews = rows.reduce((a, r) => a + r.page_views, 0);
  const seconds = rows.reduce((a, r) => a + r.active_seconds, 0);
  const timedUsers = rows.filter((r) => r.active_seconds > 0).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl">Analytics</h2>
          <p className="mt-0.5 max-w-[70ch] text-sm text-ink-soft">
            How signed-in users use Durqo: logins, visits, time spent and pages. Admin accounts are not counted. Times are Newfoundland (Canada) time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-ink-faint">{range.label}</p>
          <ExportLink href={extras.exportHref} />
        </div>
      </div>

      <div className="mb-4">
        <OnlineNow users={extras.online} />
      </div>

      <RangePicker basePath="/dashboard/admin/analytics" options={RANGE_OPTIONS} current={range.key} fromInput={range.fromInput} toInput={range.toInput} />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={Users} label="Active users" value={activeUsers.toLocaleString("en-US")} hint="logged in or browsed" />
        <Kpi icon={LogIn} label="Logins" value={logins.toLocaleString("en-US")} hint={activeUsers ? `${(logins / activeUsers).toFixed(1)} per user` : undefined} />
        <Kpi icon={MousePointerClick} label="Visits" value={visits.toLocaleString("en-US")} hint="browser sessions" />
        <Kpi icon={Clock} label="Time active" value={fmtDuration(seconds)} hint="all users together" />
        <Kpi icon={Timer} label="Avg. per user" value={fmtDuration(timedUsers ? seconds / timedUsers : 0)} hint="time active" />
        <Kpi icon={Eye} label="Page views" value={pageViews.toLocaleString("en-US")} />
      </div>

      <div className="mt-4">
        <ActivityChart points={series} bucket={range.bucket} />
      </div>

      <div className="grid gap-x-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <SectionTitle title="From signup to sale" hint="accounts created in this period" />
          <FunnelCard f={extras.funnel} />
        </div>
        <div>
          <SectionTitle title="New and returning" />
          <ReturningCard r={extras.returning} />
        </div>
      </div>

      <SectionTitle title="What users did" hint="from messages, listings, wishlists, cart, comments and orders" />
      {activity && <ActivityGrid items={ACTIVITY_KINDS.map((k) => ({ label: k.label, value: activity[k.key] }))} />}

      <SectionTitle title="Where people come from" hint="Facebook, Google, direct and other sites" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <BarList title="New accounts by source" hint="first visit before signing up" items={extras.signupSources} empty="No new accounts in this period." />
        <BarList title="Visits by source" hint="signed-in visits" items={extras.visitSources} empty="No visits recorded in this period yet." tone="bg-[#0B1324]/[0.07]" />
        <DevicesCard rows={extras.devices} />
      </div>

      <SectionTitle title="When people are on Durqo" />
      <Heatmap cells={extras.heat} />

      <div className="grid gap-x-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <SectionTitle title="Where users spend time" hint="by time active" />
          <PagesList pages={pages} />
        </div>
        <div>
          <SectionTitle title="Most active users" hint="by time active" />
          <TopUsers
            users={[...rows]
              .sort((a, b) => b.active_seconds - a.active_seconds || b.logins - a.logins)
              .slice(0, 12)
              .map((r) => ({
                id: r.id,
                name: r.name,
                sub: `${r.role} · ${r.active_days} active day${r.active_days === 1 ? "" : "s"}`,
                seconds: r.active_seconds,
                logins: r.logins,
                href: `/dashboard/admin/analytics/${r.id}?${rangeQuery(range)}`,
              }))}
          />
        </div>
      </div>

      <SectionTitle title="Marketplace searches" hint={`${extras.searches.total} searches by signed-in users`} />
      <div className="grid gap-4 md:grid-cols-2">
        <BarList title="What they searched for" hint="by number of users" items={extras.searches.terms} empty="No searches in this period yet." />
        <BarList title="Filters they used" hint="by number of users" items={extras.searches.filters} empty="No filters used in this period yet." tone="bg-[#0B1324]/[0.07]" />
      </div>

      <SectionTitle title="Users" hint="click a name for their full activity" />
      <UsersTable rows={rows} rangeQuery={rangeQuery(range)} />

      <div id="inactive" className="scroll-mt-24">
        <SectionTitle title="Users who stopped coming" hint={`verified accounts not active for ${extras.inactiveDays}+ days`} />
        <InactiveUsers rows={extras.inactive} days={extras.inactiveDays} basePath="/dashboard/admin/analytics" rangeQuery={rangeQuery(range)} />
      </div>

      <div className="mt-6">
        <DailySummaryCard to={extras.adminEmail} />
      </div>

      <p className="mt-6 text-xs leading-relaxed text-ink-faint">
        Page, time, source, device and search tracking started on 20 Dec 2026, so earlier periods show logins only. Logins before that date are only partly known (sessions that
        were signed out weren&rsquo;t kept). Time active counts only while the tab is open and the person has moved, scrolled, tapped or typed in the last
        minute.
      </p>
    </>
  );
}
