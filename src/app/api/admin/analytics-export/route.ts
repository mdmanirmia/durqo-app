import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadUserStats, pageLabel, resolveRange } from "@/lib/user-analytics";

// Dec 20, 2026: Admin > Analytics "Download CSV" (one row per user).
export async function GET(req: NextRequest) {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return new NextResponse("Unavailable", { status: 503 });
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const range = resolveRange(sp);
  const [stats, profilesRes, usersRes, acqRes] = await Promise.all([
    loadUserStats(admin, range),
    admin.from("profiles").select("id, full_name, role, country"),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from("user_acquisition").select("user_id, source"),
  ]);
  const profiles = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
  const users = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u]));
  const acq = new Map((acqRes.data ?? []).map((a) => [a.user_id, a.source]));
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["Name", "Email", "Role", "Country", "Joined", "Came from", "Logins", "Visits", "Active days", "Minutes active", "Page views", "Last seen", "Most time on"];
  const lines = stats
    .sort((a, b) => b.logins - a.logins)
    .map((s) => {
      const p = profiles.get(s.user_id);
      const u = users.get(s.user_id);
      return [
        p?.full_name ?? "",
        u?.email ?? "",
        p?.role ?? "",
        p?.country ?? "",
        u?.created_at?.slice(0, 10) ?? "",
        acq.get(s.user_id) ?? "",
        s.logins,
        s.visits,
        s.active_days,
        Math.round(s.active_seconds / 60),
        s.page_views,
        s.last_seen ? new Date(s.last_seen).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "",
        s.top_path ? pageLabel(s.top_path) : "",
      ]
        .map(cell)
        .join(",");
    });
  const csv = "\uFEFF" + [header.join(","), ...lines].join("\n");
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="durqo-analytics-${range.fromInput}-to-${range.toInput}.csv"`,
    },
  });
}
