import type { LucideIcon } from "lucide-react";
import { fmtDuration, pageLabel, type PageStat } from "@/lib/user-analytics";

export function Kpi({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2 text-ink-faint">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
          <Icon size={15} />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}

export function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3 mt-8 flex items-baseline justify-between gap-3">
      <h3 className="text-lg font-bold tracking-tight text-ink">{title}</h3>
      {hint && <p className="hidden text-xs text-ink-faint sm:block">{hint}</p>}
    </div>
  );
}

export function PagesList({ pages, showUsers = true, limit = 12 }: { pages: PageStat[]; showUsers?: boolean; limit?: number }) {
  const top = pages.slice(0, limit);
  const max = Math.max(1, ...top.map((p) => p.active_seconds));
  if (!top.length)
    return (
      <div className="rounded-2xl border border-dashed border-rule bg-paper-raised px-4 py-10 text-center text-sm text-ink-faint">
        No page visits recorded in this period yet.
      </div>
    );
  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]">
      <ul className="divide-y divide-rule">
        {top.map((p) => (
          <li key={p.path} className="relative px-4 py-2.5">
            <span aria-hidden className="absolute inset-y-1 left-0 rounded-r-md bg-emerald-500/10" style={{ width: `${(p.active_seconds / max) * 100}%` }} />
            <div className="relative flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{pageLabel(p.path)}</p>
                <p className="truncate text-[11px] text-ink-faint">{p.path}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums text-ink">{fmtDuration(p.active_seconds)}</p>
                <p className="text-[11px] text-ink-faint">
                  {p.views} view{p.views === 1 ? "" : "s"}
                  {showUsers ? ` · ${p.users} user${p.users === 1 ? "" : "s"}` : ""}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActivityGrid({ items }: { items: { label: string; value: number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {items.map((i) => (
        <div key={i.label} className="rounded-xl border border-rule bg-paper-raised px-3 py-3 shadow-[var(--shadow-card)]">
          <p className="text-xl font-bold tabular-nums text-ink">{i.value.toLocaleString("en-US")}</p>
          <p className="mt-0.5 text-[11px] font-medium leading-tight text-ink-soft">{i.label}</p>
        </div>
      ))}
    </div>
  );
}

export function TopUsers({ users }: { users: { id: string; name: string; sub: string; seconds: number; logins: number; href: string }[] }) {
  const max = Math.max(1, ...users.map((u) => u.seconds || u.logins));
  if (!users.length)
    return <div className="rounded-2xl border border-dashed border-rule bg-paper-raised px-4 py-10 text-center text-sm text-ink-faint">No activity in this period.</div>;
  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]">
      <ul className="divide-y divide-rule">
        {users.map((u, i) => (
          <li key={u.id} className="relative">
            <span aria-hidden className="absolute inset-y-1 left-0 rounded-r-md bg-[#0B1324]/[0.06]" style={{ width: `${((u.seconds || u.logins) / max) * 100}%` }} />
            <a href={u.href} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-paper-sunk/40">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0B1324] text-[11px] font-bold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{u.name}</p>
                <p className="truncate text-[11px] text-ink-faint">{u.sub}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums text-ink">{fmtDuration(u.seconds)}</p>
                <p className="text-[11px] text-ink-faint">
                  {u.logins} login{u.logins === 1 ? "" : "s"}
                </p>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
