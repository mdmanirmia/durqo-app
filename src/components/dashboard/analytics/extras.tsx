import Link from "next/link";
import { Laptop, Smartphone, Tablet } from "lucide-react";
import { fmtDuration, pageLabel, type DeviceRow, type Funnel, type HeatCell, type Returning } from "@/lib/user-analytics";

// Dec 20, 2026: extra Admin > Analytics sections.

const card = "rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]";
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function OnlineNow({ users }: { users: { id: string; name: string; page: string; ago: string; device: string | null; href: string }[] }) {
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 bg-[#0B1324] px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`absolute inline-flex h-full w-full rounded-full ${users.length ? "animate-ping bg-emerald-400 opacity-60" : ""}`} />
            <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${users.length ? "bg-emerald-400" : "bg-white/30"}`} />
          </span>
          <p className="text-sm font-semibold">
            Online now <span className="font-normal text-white/60">· active in the last 30 minutes</span>
          </p>
        </div>
        <span className="text-xl font-bold tabular-nums">{users.length}</span>
      </div>
      {users.length === 0 ? (
        <p className="px-4 py-4 text-sm text-ink-faint">Nobody signed in has been active in the last 30 minutes.</p>
      ) : (
        <ul className="flex gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:thin]">
          {users.map((u) => (
            <li key={u.id} className="shrink-0">
              <Link href={u.href} className="flex w-56 items-center gap-2.5 rounded-xl border border-rule bg-paper px-3 py-2 hover:border-emerald-300">
                <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                  {u.name.trim()[0]?.toUpperCase()}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper bg-emerald-500" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{u.name}</span>
                  <span className="block truncate text-[11px] text-ink-faint">
                    {u.page} · {u.ago}
                    {u.device ? ` · ${u.device}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FunnelCard({ f }: { f: Funnel }) {
  const steps = [
    { label: "Created an account", n: f.signed_up },
    { label: "Verified email", n: f.verified },
    { label: "Logged in", n: f.logged_in },
    { label: "Viewed a listing", n: f.viewed_listing },
    { label: "Took action", n: f.engaged, hint: "message, wishlist, cart, comment, listing or order" },
    { label: "Started an order", n: f.ordered },
    { label: "Paid", n: f.paid },
  ];
  return (
    <div className={`${card} p-5`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">New accounts in this period</p>
      <p className="mt-1 text-sm text-ink-soft">How far people get after signing up.</p>
      <ol className="mt-4 space-y-2.5">
        {steps.map((s, i) => {
          const w = pct(s.n, f.signed_up);
          const drop = i > 0 ? steps[i - 1].n - s.n : 0;
          return (
            <li key={s.label}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-ink">
                  {s.label}
                  {s.hint && <span className="ml-1 hidden text-[11px] font-normal text-ink-faint sm:inline">({s.hint})</span>}
                </span>
                <span className="shrink-0 tabular-nums">
                  <b className="text-ink">{s.n}</b> <span className="text-xs text-ink-faint">{w}%</span>
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-paper-sunk">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400" style={{ width: `${Math.max(w, s.n ? 2 : 0)}%` }} />
              </div>
              {i > 0 && drop > 0 && <p className="mt-0.5 text-[11px] text-rose-600/80">−{drop} dropped here</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ReturningCard({ r }: { r: Returning }) {
  const items = [
    { label: "New users", n: r.new_users, tone: "bg-emerald-500", hint: "signed up in this period" },
    { label: "Returning users", n: r.returning_users, tone: "bg-[#0B1324]", hint: "had an account before" },
  ];
  return (
    <div className={`${card} p-5`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Who came back</p>
      <p className="mt-1 text-sm text-ink-soft">Of the {r.active} users active in this period.</p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-paper-sunk">
        {items.map((i) => (
          <div key={i.label} className={i.tone} style={{ width: `${pct(i.n, r.active)}%` }} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {items.map((i) => (
          <div key={i.label}>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
              <span className={`h-2.5 w-2.5 rounded-full ${i.tone}`} />
              {i.label}
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {i.n} <span className="text-sm font-semibold text-ink-faint">{pct(i.n, r.active)}%</span>
            </p>
            <p className="text-[11px] text-ink-faint">{i.hint}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
        <b className="tabular-nums">{r.multi_day}</b> of them ({pct(r.multi_day, r.active)}%) came on 2 or more different days.
      </div>
    </div>
  );
}

export function BarList({ title, hint, items, empty, tone = "bg-emerald-500/15" }: { title: string; hint?: string; items: { label: string; n: number; sub?: string }[]; empty: string; tone?: string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  const total = items.reduce((a, i) => a + i.n, 0);
  return (
    <div className={`${card} p-4`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-ink">{title}</p>
        {hint && <p className="text-[11px] text-ink-faint">{hint}</p>}
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-faint">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.label} className="relative overflow-hidden rounded-lg px-2.5 py-1.5">
              <span aria-hidden className={`absolute inset-y-0 left-0 rounded-lg ${tone}`} style={{ width: `${(i.n / max) * 100}%` }} />
              <div className="relative flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-medium text-ink">
                  {i.label}
                  {i.sub && <span className="ml-1 text-[11px] text-ink-faint">{i.sub}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-ink-soft">
                  <b className="text-ink">{i.n}</b> <span className="text-[11px]">{pct(i.n, total)}%</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DevicesCard({ rows }: { rows: DeviceRow[] }) {
  const byDevice = new Map<string, number>();
  const byBrowser = new Map<string, number>();
  let inApp = 0;
  let total = 0;
  for (const r of rows) {
    byDevice.set(r.device, (byDevice.get(r.device) ?? 0) + r.visits);
    byBrowser.set(r.browser, (byBrowser.get(r.browser) ?? 0) + r.visits);
    if (r.in_app) inApp += r.visits;
    total += r.visits;
  }
  const devices = [
    { key: "phone", label: "Phone", icon: Smartphone, tone: "bg-emerald-500" },
    { key: "computer", label: "Computer", icon: Laptop, tone: "bg-[#0B1324]" },
    { key: "tablet", label: "Tablet", icon: Tablet, tone: "bg-sky-400" },
  ];
  const browsers = [...byBrowser.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <div className={`${card} p-4`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-ink">Phone or computer</p>
        <p className="text-[11px] text-ink-faint">by visits</p>
      </div>
      {total === 0 ? (
        <p className="py-6 text-center text-sm text-ink-faint">No visits recorded in this period yet.</p>
      ) : (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-paper-sunk">
            {devices.map((d) => (
              <div key={d.key} className={d.tone} style={{ width: `${pct(byDevice.get(d.key) ?? 0, total)}%` }} />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {devices.map((d) => {
              const Icon = d.icon;
              const n = byDevice.get(d.key) ?? 0;
              return (
                <div key={d.key} className="rounded-xl bg-paper-sunk px-2.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
                    <Icon size={13} /> {d.label}
                  </div>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">{pct(n, total)}%</p>
                  <p className="text-[10px] text-ink-faint">{n} visits</p>
                </div>
              );
            })}
          </div>
          <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
            <b>{pct(inApp, total)}%</b> of visits were inside the Facebook / Instagram app&rsquo;s own browser.
          </p>
          <ul className="mt-3 space-y-1">
            {browsers.map(([b, n]) => (
              <li key={b} className="flex justify-between text-sm">
                <span className="text-ink-soft">{b}</span>
                <span className="tabular-nums text-ink">
                  {n} <span className="text-[11px] text-ink-faint">{pct(n, total)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOW_FROM_SAT = [0, 1, 2, 3, 4, 5, 6]; // Postgres dow: 0 = Sunday

export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const m = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c.users]));
  const max = Math.max(1, ...cells.map((c) => c.users));
  let best = { dow: -1, hour: -1, n: 0 };
  for (const c of cells) if (c.users > best.n) best = { dow: c.dow, hour: c.hour, n: c.users };
  const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
  const dayName = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <div className={`${card} p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-ink">Busiest times</p>
        <p className="text-[11px] text-ink-faint">
          {best.n > 0 ? (
            <>
              Busiest: <b className="text-ink">{dayName[best.dow]} {hourLabel(best.hour)}</b> · Newfoundland time
            </>
          ) : (
            "Newfoundland time"
          )}
        </p>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[300px]">
          <div className="ml-9 grid gap-[3px] text-[9px] sm:ml-10 text-ink-faint" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="text-center">
                {h % 6 === 0 ? hourLabel(h) : ""}
              </span>
            ))}
          </div>
          {DAYS.map((d, i) => {
            const dow = DOW_FROM_SAT[i];
            return (
              <div key={d} className="mt-[3px] flex items-center gap-2">
                <span className="w-7 shrink-0 text-right text-[10px] sm:w-8 sm:text-[11px] font-semibold text-ink-soft">{d}</span>
                <div className="grid flex-1 gap-[2px] sm:gap-[3px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
                  {Array.from({ length: 24 }, (_, h) => {
                    const n = m.get(`${dow}-${h}`) ?? 0;
                    const a = n / max;
                    return (
                      <span
                        key={h}
                        title={`${d} ${hourLabel(h)}: ${n} user${n === 1 ? "" : "s"}`}
                        className="h-4 rounded-[3px] sm:h-6 sm:rounded-[4px]"
                        style={{ background: n ? `rgba(16,185,129,${0.15 + a * 0.85})` : "var(--color-paper-sunk, #F1F5F9)" }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="ml-10 mt-3 flex items-center gap-2 text-[10px] text-ink-faint">
            Fewer
            {[0.15, 0.35, 0.55, 0.75, 1].map((a) => (
              <span key={a} className="h-3 w-5 rounded-[3px]" style={{ background: `rgba(16,185,129,${a})` }} />
            ))}
            More
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExportLink({ href }: { href: string }) {
  return (
    <a href={href} className="inline-flex items-center gap-1.5 rounded-lg border border-rule-strong bg-paper-raised px-3 py-2 text-xs font-semibold text-ink hover:border-emerald-400">
      Download CSV
    </a>
  );
}

export { fmtDuration, pageLabel };
