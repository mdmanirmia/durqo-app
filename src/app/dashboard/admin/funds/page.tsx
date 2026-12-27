import DashboardShell from "@/components/dashboard/DashboardShell";
import AdminFundsList, { type AdminFundsRow } from "@/components/funds/AdminFundsList";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserEmails } from "@/lib/notifications";
import { activeMemberIds } from "@/lib/membership.server";

// Step 17 (Dec 26, 2026): proof of funds waiting for review.
export const dynamic = "force-dynamic";

export default async function AdminFundsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = admin
    ? await admin.from("buyer_funds_proofs").select("id, buyer_id, doc_kind, declared_amount_usd, note, created_at").eq("status", "pending").order("created_at", { ascending: true })
    : { data: [] };
  const ids = [...new Set((data ?? []).map((r) => r.buyer_id as string))];
  const [{ data: people }, emails] = admin && ids.length
    ? await Promise.all([admin.from("profiles").select("id, full_name, legal_name, is_verified").in("id", ids), getUserEmails(admin, ids)])
    : [{ data: [] }, {} as Record<string, string>];
  const members = admin ? await activeMemberIds(admin) : new Set<string>();
  const by = new Map((people ?? []).map((p) => [p.id as string, p]));
  const rows: AdminFundsRow[] = (data ?? []).map((r) => {
    const p = by.get(r.buyer_id as string);
    return {
      id: r.id as string,
      buyerName: (p?.full_name as string) ?? "Buyer",
      buyerEmail: emails[r.buyer_id as string] ?? null,
      legalName: (p?.legal_name as string) ?? null,
      idVerified: !!p?.is_verified,
      priority: members.has(r.buyer_id as string),
      doc_kind: r.doc_kind as string,
      declared_amount_usd: r.declared_amount_usd == null ? null : Number(r.declared_amount_usd),
      note: (r.note as string) ?? null,
      created_at: r.created_at as string,
    };
  });
  // Step 20 (Dec 26, 2026): members' documents first, then oldest first.
  rows.sort((a, b) => Number(!!b.priority) - Number(!!a.priority));
  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="text-xl">Proof of funds</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-soft">
        Buyers&rsquo; documents waiting for review ({rows.length}). Verified funds show to sellers as &ldquo;Funds verified up to $X&rdquo; for 90 days.
      </p>
      <AdminFundsList rows={rows} />
    </DashboardShell>
  );
}
