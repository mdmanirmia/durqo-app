"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Search } from "lucide-react";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  logins: number;
  visits: number;
  active_days: number;
  page_views: number;
  active_seconds: number;
  last_seen: string | null;
  last_seen_label: string;
  top_page: string;
};

type SortKey = "name" | "logins" | "visits" | "active_days" | "active_seconds" | "page_views" | "last_seen";

function fmtDuration(s: number) {
  if (!s) return "—";
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

const COLS: { key: SortKey; label: string; className?: string }[] = [
  { key: "logins", label: "Logins" },
  { key: "visits", label: "Visits" },
  { key: "active_days", label: "Active days" },
  { key: "active_seconds", label: "Time active" },
  { key: "page_views", label: "Pages" },
  { key: "last_seen", label: "Last seen" },
];

export default function UsersTable({ rows, rangeQuery }: { rows: UserRow[]; rangeQuery: string }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [sort, setSort] = useState<SortKey>("logins");
  const [dir, setDir] = useState<1 | -1>(-1);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (role === "all" ? true : r.role === role))
      .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.email.toLowerCase().includes(needle))
      .sort((a, b) => {
        const av = sort === "name" ? a.name.toLowerCase() : sort === "last_seen" ? (a.last_seen ?? "") : a[sort];
        const bv = sort === "name" ? b.name.toLowerCase() : sort === "last_seen" ? (b.last_seen ?? "") : b[sort];
        return av < bv ? -dir : av > bv ? dir : 0;
      });
  }, [rows, q, role, sort, dir]);

  function head(key: SortKey, label: string, align = "text-right") {
    const on = sort === key;
    return (
      <th key={key} className={`px-3 py-2.5 ${align}`}>
        <button
          type="button"
          onClick={() => {
            if (on) setDir(dir === 1 ? -1 : 1);
            else {
              setSort(key);
              setDir(key === "name" ? 1 : -1);
            }
          }}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide ${on ? "text-ink" : "text-ink-faint hover:text-ink"}`}
        >
          {label}
          {on && (dir === -1 ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
        </button>
      </th>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-rule p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name or email"
            className="w-full rounded-lg border border-rule-strong bg-paper py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint focus:border-brand-strong focus:outline-none"
          />
        </div>
        <div className="flex gap-1 rounded-lg bg-paper-sunk p-1">
          {["all", "buyer", "seller"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${role === r ? "bg-paper-raised text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              {r === "all" ? "All" : `${r}s`}
            </button>
          ))}
        </div>
        <span className="text-xs text-ink-faint">{shown.length} users</span>
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="bg-paper-sunk/60">
            <tr>
              {head("name", "User", "text-left")}
              {COLS.map((c) => head(c.key, c.label))}
              <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Most time on</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-paper-sunk/50">
                <td className="max-w-[230px] px-3 py-2.5">
                  <Link href={`/dashboard/admin/analytics/${r.id}?${rangeQuery}`} className="group block">
                    <span className="block truncate font-semibold text-ink group-hover:text-brand-hover">{r.name}</span>
                    <span className="block truncate text-xs text-ink-faint">
                      <span className="capitalize">{r.role}</span> · {r.email}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{r.logins}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{r.visits}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{r.active_days}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{fmtDuration(r.active_seconds)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{r.page_views || "—"}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-ink-soft">{r.last_seen_label}</td>
                <td className="max-w-[200px] truncate px-3 py-2.5 text-xs text-ink-soft">{r.top_page || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone cards */}
      <ul className="divide-y divide-rule md:hidden">
        {shown.map((r) => (
          <li key={r.id}>
            <Link href={`/dashboard/admin/analytics/${r.id}?${rangeQuery}`} className="block px-4 py-3 active:bg-paper-sunk">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold text-ink">{r.name}</span>
                <span className="shrink-0 text-[11px] text-ink-faint">{r.last_seen_label}</span>
              </div>
              <p className="truncate text-xs text-ink-faint">
                <span className="capitalize">{r.role}</span> · {r.email}
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                {[
                  ["Logins", String(r.logins)],
                  ["Days", String(r.active_days)],
                  ["Time", fmtDuration(r.active_seconds)],
                  ["Pages", String(r.page_views || "—")],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-paper-sunk px-1 py-1.5">
                    <p className="text-sm font-bold tabular-nums text-ink">{v}</p>
                    <p className="text-[10px] uppercase tracking-wide text-ink-faint">{k}</p>
                  </div>
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-faint">No signed-in activity in this period.</p>}
    </div>
  );
}
