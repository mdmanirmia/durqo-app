import { notFound } from "next/navigation";
import { Eye, FileText, Heart, LogIn, MessageSquare, MousePointerClick, ShoppingBag, ShoppingCart } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import UserAnalyticsView, { type TimelineEvent } from "@/components/dashboard/analytics/UserAnalyticsView";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  fmtDate,
  fmtDuration,
  loadActivityCounts,
  loadPages,
  loadSeries,
  pageLabel,
  resolveRange,
} from "@/lib/user-analytics";

// Dec 20, 2026: one user's activity in Admin > Analytics: logins, time,
// pages and a timeline of what they did.
export const dynamic = "force-dynamic";



export default async function AdminUserAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const range = resolveRange(sp);
  const admin = createAdminClient();
  if (!admin) notFound();

  const from = range.from.toISOString();
  const to = range.to.toISOString();
  const [{ data: acq }, { data: profile }, { data: authUser }, series, pages, activity, loginsR, viewsR, msgsR, listingsR, wishR, cartR, commentsR, ordersR, lviewsR] =
    await Promise.all([
      admin.from("user_acquisition").select("source, campaign, landing_path").eq("user_id", id).maybeSingle(),
      admin.from("profiles").select("id, full_name, role, country, created_at").eq("id", id).maybeSingle(),
      admin.auth.admin.getUserById(id),
      loadSeries(admin, range, id),
      loadPages(admin, range, id),
      loadActivityCounts(admin, range, { userId: id }),
      admin.from("user_logins").select("created_at, user_agent").eq("user_id", id).gte("created_at", from).lt("created_at", to).order("created_at", { ascending: false }).limit(200),
      admin.from("user_page_views").select("path, started_at, active_seconds, visit_id, device, browser").eq("user_id", id).gte("started_at", from).lt("started_at", to).order("started_at", { ascending: false }).limit(300),
      admin.from("messages").select("created_at, listing_id").eq("sender_id", id).gte("created_at", from).lt("created_at", to).order("created_at", { ascending: false }).limit(100),
      admin.from("listings").select("created_at, title, slug").eq("seller_id", id).gte("created_at", from).lt("created_at", to).limit(50),
      admin.from("wishlists").select("created_at, listing_id").eq("user_id", id).gte("created_at", from).lt("created_at", to).limit(100),
      admin.from("cart_items").select("created_at, listing_id").eq("user_id", id).gte("created_at", from).lt("created_at", to).limit(100),
      admin.from("comments").select("created_at, listing_id").eq("author_id", id).gte("created_at", from).lt("created_at", to).limit(100),
      admin.from("orders").select("created_at, listing_id, amount, status").eq("buyer_id", id).gte("created_at", from).lt("created_at", to).limit(50),
      admin.from("listing_views").select("viewed_at, listing_id").eq("viewer_id", id).gte("viewed_at", from).lt("viewed_at", to).order("viewed_at", { ascending: false }).limit(100),
    ]);
  if (!profile && !authUser?.user) notFound();
  const logins = loginsR.data ?? [];
  const views = viewsR.data ?? [];
  const msgs = msgsR.data ?? [];
  const listings = listingsR.data ?? [];
  const wish = wishR.data ?? [];
  const cart = cartR.data ?? [];
  const comments = commentsR.data ?? [];
  const orders = ordersR.data ?? [];
  const lviews = lviewsR.data ?? [];

  const listingIds = [...new Set([...(msgs ?? []), ...(wish ?? []), ...(cart ?? []), ...(comments ?? []), ...(orders ?? []), ...(lviews ?? [])].map((r) => r.listing_id).filter(Boolean))];
  const { data: lst } = listingIds.length ? await admin.from("listings").select("id, title, slug").in("id", listingIds) : { data: [] };
  const L = new Map((lst ?? []).map((l) => [l.id, l]));
  const lt = (lid: string | null) => (lid && L.get(lid)?.title) || "a listing";
  const lh = (lid: string | null) => (lid && L.get(lid)?.slug ? `/listing/${L.get(lid)!.slug}` : undefined);

  const name = profile?.full_name?.trim() || authUser?.user?.email || "User";
  const email = authUser?.user?.email ?? "";
  const loginCount = logins?.length ?? 0;
  const pvs = views ?? [];
  const seconds = pvs.reduce((a, v) => a + (v.active_seconds ?? 0), 0);
  const visits = new Set(pvs.map((v) => v.visit_id)).size;
  const days = new Set([
    ...(logins ?? []).map((l) => fmtDate(l.created_at)),
    ...pvs.map((v) => fmtDate(v.started_at)),
  ]).size;

  const devCount = new Map<string, number>();
  for (const v of views) if (v.device) devCount.set(`${v.device}${v.browser ? ` · ${v.browser}` : ""}`, (devCount.get(`${v.device}${v.browser ? ` · ${v.browser}` : ""}`) ?? 0) + 1);
  const topDevice = [...devCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const cameFrom = acq?.source ? `${acq.source}${acq.campaign ? ` (${acq.campaign})` : ""}` : null;

  const events: TimelineEvent[] = [
    ...(logins ?? []).map((l) => ({
      at: l.created_at,
      icon: LogIn,
      tone: "bg-[#0B1324] text-white",
      title: "Logged in",
      detail: /iPhone|Android|Mobile/i.test(l.user_agent ?? "") ? "on a phone" : l.user_agent ? "on a computer" : undefined,
    })),
    ...pvs.map((v) => ({
      at: v.started_at,
      icon: Eye,
      tone: "bg-paper-sunk text-ink-soft",
      title: `Opened ${pageLabel(v.path)}`,
      detail: v.active_seconds ? `${fmtDuration(v.active_seconds)} active` : undefined,
      href: v.path.startsWith("/dashboard") ? undefined : v.path,
    })),
    ...(msgs ?? []).map((m) => ({ at: m.created_at, icon: MessageSquare, tone: "bg-sky-50 text-sky-700", title: "Sent a message", detail: `about ${lt(m.listing_id)}`, href: lh(m.listing_id) })),
    ...(listings ?? []).map((l) => ({ at: l.created_at, icon: FileText, tone: "bg-emerald-50 text-emerald-700", title: "Created a listing", detail: l.title, href: l.slug ? `/listing/${l.slug}` : undefined })),
    ...(wish ?? []).map((w) => ({ at: w.created_at, icon: Heart, tone: "bg-rose-50 text-rose-600", title: "Added to wishlist", detail: lt(w.listing_id), href: lh(w.listing_id) })),
    ...(cart ?? []).map((c) => ({ at: c.created_at, icon: ShoppingCart, tone: "bg-amber-50 text-amber-700", title: "Added to cart", detail: lt(c.listing_id), href: lh(c.listing_id) })),
    ...(comments ?? []).map((c) => ({ at: c.created_at, icon: MessageSquare, tone: "bg-violet-50 text-violet-700", title: "Posted a comment", detail: `on ${lt(c.listing_id)}`, href: lh(c.listing_id) })),
    ...(orders ?? []).map((o) => ({ at: o.created_at, icon: ShoppingBag, tone: "bg-emerald-50 text-emerald-700", title: "Placed an order", detail: `${lt(o.listing_id)} · ${o.status}`, href: lh(o.listing_id) })),
    ...(lviews ?? []).map((v) => ({ at: v.viewed_at, icon: MousePointerClick, tone: "bg-paper-sunk text-ink-soft", title: "Viewed a listing", detail: lt(v.listing_id), href: lh(v.listing_id) })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 80);

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <UserAnalyticsView
        id={id}
        range={range}
        name={name}
        role={profile?.role ?? "buyer"}
        email={email}
        joined={profile?.created_at ?? null}
        loginCount={loginCount}
        days={days}
        seconds={seconds}
        visits={visits}
        pageViews={pvs.length}
        series={series}
        pages={pages}
        activity={activity}
        events={events}
        cameFrom={cameFrom}
        topDevice={topDevice}
      />
    </DashboardShell>
  );
}
