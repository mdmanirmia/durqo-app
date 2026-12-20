import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, Eye, LogIn, UserRound, type LucideIcon } from "lucide-react";
import RangePicker from "@/components/dashboard/analytics/RangePicker";
import ActivityChart, { type ChartPoint } from "@/components/dashboard/analytics/ActivityChart";
import { ActivityGrid, Kpi, PagesList, SectionTitle } from "@/components/dashboard/analytics/parts";
import { ACTIVITY_KINDS, RANGE_OPTIONS, fmtDate, fmtDateTime, fmtDuration, rangeQuery, type ActivityKey, type PageStat, type Range } from "@/lib/user-analytics";

export type TimelineEvent = { at: string; icon: LucideIcon; tone: string; title: string; detail?: string; href?: string };

// Dec 20, 2026: one user's page in Admin > Analytics (data loaded by
// src/app/dashboard/admin/analytics/[id]/page.tsx).
export default function UserAnalyticsView({
  id,
  range,
  name,
  role,
  email,
  joined,
  loginCount,
  days,
  seconds,
  visits,
  pageViews,
  series,
  pages,
  activity,
  events,
  cameFrom = null,
  topDevice = null,
}: {
  id: string;
  range: Range;
  name: string;
  role: string;
  email: string;
  joined: string | null;
  loginCount: number;
  days: number;
  seconds: number;
  visits: number;
  pageViews: number;
  series: ChartPoint[];
  pages: PageStat[];
  activity: Record<ActivityKey, number>;
  events: TimelineEvent[];
  cameFrom?: string | null;
  topDevice?: string | null;
}) {
  const q = rangeQuery(range);

  return (
    <>
      <Link href={`/dashboard/admin/analytics?${q}`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft size={15} /> All users
      </Link>

      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl bg-[#0B1324] p-5 text-white">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-lg font-bold text-emerald-300">
          {name.trim()[0]?.toUpperCase() ?? <UserRound size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold text-white">{name}</h2>
          <p className="truncate text-sm text-white/60">
            <span className="capitalize">{role}</span>
            {email ? ` · ${email}` : ""}
            {joined ? ` · joined ${fmtDate(joined)}` : ""}
          </p>
          {(cameFrom || topDevice) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {cameFrom && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/85 ring-1 ring-white/10">Came from {cameFrom}</span>}
              {topDevice && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-white/85 ring-1 ring-white/10">Mostly on {topDevice}</span>}
            </div>
          )}
        </div>
        <Link
          href={`/dashboard/admin/users/${id}`}
          className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white ring-1 ring-white/15 hover:bg-white/15"
        >
          Open profile
        </Link>
      </div>

      <RangePicker basePath={`/dashboard/admin/analytics/${id}`} options={RANGE_OPTIONS} current={range.key} fromInput={range.fromInput} toInput={range.toInput} />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={LogIn} label="Logins" value={String(loginCount)} />
        <Kpi icon={CalendarDays} label="Active days" value={String(days)} />
        <Kpi icon={Clock} label="Time active" value={fmtDuration(seconds)} hint={visits ? `${visits} visit${visits === 1 ? "" : "s"}` : undefined} />
        <Kpi icon={Eye} label="Page views" value={String(pageViews)} />
      </div>

      <div className="mt-4">
        <ActivityChart points={series} bucket={range.bucket} initial="logins" singleUser />
      </div>

      <SectionTitle title="What they did" />
      <ActivityGrid items={ACTIVITY_KINDS.map((k) => ({ label: k.label, value: activity[k.key] }))} />

      <div className="grid gap-x-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <SectionTitle title="Pages and time" hint="by time active" />
          <PagesList pages={pages} showUsers={false} limit={20} />
        </div>
        <div>
          <SectionTitle title="Timeline" hint={`latest ${events.length}`} />
          <div className="rounded-2xl border border-rule bg-paper-raised p-2 shadow-[var(--shadow-card)]">
            {events.length === 0 ? (
              <p className="px-3 py-10 text-center text-sm text-ink-faint">Nothing in this period.</p>
            ) : (
              <ol className="max-h-[640px] overflow-y-auto">
                {events.map((e, i) => {
                  const Icon = e.icon;
                  const body = (
                    <>
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${e.tone}`}>
                        <Icon size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{e.title}</p>
                        {e.detail && <p className="truncate text-xs text-ink-soft">{e.detail}</p>}
                      </div>
                      <span className="shrink-0 text-[11px] text-ink-faint">{fmtDateTime(e.at)}</span>
                    </>
                  );
                  return (
                    <li key={i}>
                      {e.href ? (
                        <a href={e.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-paper-sunk">
                          {body}
                        </a>
                      ) : (
                        <div className="flex items-center gap-3 rounded-xl px-3 py-2">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
