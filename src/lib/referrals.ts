import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { getUserEmails } from "@/lib/notifications";
import { computeSuccessFee } from "@/lib/fees";
import { REFERRAL_RATE, REFERRAL_WINDOW_DAYS, REF_CLICK_GRACE_MS } from "@/lib/referral-config";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 21, 2026: Refer & Earn (migration 087). See that migration's header
// for the rules; this file holds the app side:
//   - ensureReferralCode(): every account's code, created on first use
//   - claimReferral(): links a newly created account to the referrer whose
//     link was clicked (cookie set by src/proxy.ts)
//   - syncReferralCommissions(): keeps referral_commissions in step with
//     orders, every 10 minutes from /api/hooks/order-alerts

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomCode(len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function ensureReferralCode(admin: AdminClient, userId: string): Promise<string | null> {
  const { data: existing } = await admin.from("referral_codes").select("code").eq("user_id", userId).maybeSingle();
  if (existing?.code) return existing.code as string;
  for (let i = 0; i < 5; i++) {
    const code = randomCode();
    const { data, error } = await admin.from("referral_codes").insert({ user_id: userId, code }).select("code").maybeSingle();
    if (!error && data?.code) return data.code as string;
    // Lost a race with another request for the same user: read theirs.
    const { data: again } = await admin.from("referral_codes").select("code").eq("user_id", userId).maybeSingle();
    if (again?.code) return again.code as string;
  }
  return null;
}

// Cookie value: "<code>.<click time in ms>".
export function parseRefCookie(value: string | undefined | null): { code: string; clickedAt: number } | null {
  if (!value) return null;
  const [code, ts] = value.split(".");
  const clickedAt = Number(ts);
  if (!code || !/^[a-z0-9]{4,24}$/.test(code) || !Number.isFinite(clickedAt)) return null;
  return { code, clickedAt };
}

// Returns true when the cookie is used up (claimed, or can never apply to
// this account) and can be deleted.
export async function claimReferral(
  admin: AdminClient,
  user: { id: string; created_at?: string },
  cookieValue: string | undefined
): Promise<boolean> {
  const ref = parseRefCookie(cookieValue);
  if (!ref) return true;

  const createdAt = user.created_at ? new Date(user.created_at).getTime() : 0;
  // Only accounts created after the click count (never an existing account).
  if (!createdAt || createdAt < ref.clickedAt - REF_CLICK_GRACE_MS) return true;

  const [{ data: owner }, { data: already }] = await Promise.all([
    admin.from("referral_codes").select("user_id").eq("code", ref.code).maybeSingle(),
    admin.from("referrals").select("referred_user_id").eq("referred_user_id", user.id).maybeSingle(),
  ]);
  if (already) return true;
  if (!owner?.user_id || owner.user_id === user.id) return true;

  await admin.from("referrals").insert({ referred_user_id: user.id, referrer_id: owner.user_id, code: ref.code });
  return true;
}

const PAID_STATUSES = ["in_escrow", "in_durqo", "completed"];
const DAY = 24 * 60 * 60 * 1000;

export async function syncReferralCommissions(admin: AdminClient) {
  const { data: refs } = await admin.from("referrals").select("referred_user_id, referrer_id, created_at");
  if (!refs?.length) return { upserted: 0 };
  const refByUser = new Map(refs.map((r) => [r.referred_user_id as string, r]));
  const ids = [...refByUser.keys()];

  // Orders where a referred person is the buyer or the seller.
  const [{ data: asBuyer }, { data: asSeller }] = await Promise.all([
    admin.from("orders").select("id, buyer_id, seller_id, amount, status, created_at").in("buyer_id", ids).in("status", [...PAID_STATUSES, "cancelled"]),
    admin.from("orders").select("id, buyer_id, seller_id, amount, status, created_at").in("seller_id", ids).in("status", [...PAID_STATUSES, "cancelled"]),
  ]);

  type Row = {
    order_id: string;
    referrer_id: string;
    referred_user_id: string;
    side: "buyer" | "seller";
    sale_amount_usd: number;
    durqo_fee_usd: number;
    rate: number;
    commission_usd: number;
    status: "pending" | "payable" | "void";
  };
  const rows: Row[] = [];
  const consider = (o: NonNullable<typeof asBuyer>[number], side: "buyer" | "seller") => {
    const referredId = (side === "buyer" ? o.buyer_id : o.seller_id) as string;
    const ref = refByUser.get(referredId);
    if (!ref) return;
    const joined = new Date(ref.created_at as string).getTime();
    const ordered = new Date(o.created_at as string).getTime();
    if (ordered < joined || ordered > joined + REFERRAL_WINDOW_DAYS * DAY) return;
    // No commission on a deal the referrer is part of.
    if (ref.referrer_id === o.buyer_id || ref.referrer_id === o.seller_id) return;
    const amount = Number(o.amount) || 0;
    const fee = computeSuccessFee(amount).feeCents / 100;
    // Cancelled orders only matter if a commission row already exists.
    rows.push({
      order_id: o.id as string,
      referrer_id: ref.referrer_id as string,
      referred_user_id: referredId,
      side,
      sale_amount_usd: amount,
      durqo_fee_usd: fee,
      rate: REFERRAL_RATE,
      commission_usd: Math.round(fee * REFERRAL_RATE * 100) / 100,
      status: o.status === "completed" ? "payable" : o.status === "cancelled" ? "void" : "pending",
    });
  };
  for (const o of asBuyer ?? []) consider(o, "buyer");
  for (const o of asSeller ?? []) consider(o, "seller");
  if (!rows.length) return { upserted: 0 };

  const { data: existing } = await admin
    .from("referral_commissions")
    .select("id, order_id, side, status, withdrawal_id, notified_at")
    .in("order_id", [...new Set(rows.map((r) => r.order_id))]);
  const existingByKey = new Map((existing ?? []).map((e) => [`${e.order_id}:${e.side}`, e]));

  let upserted = 0;
  const newlyPayable: { referrerId: string; commission: number; sale: number }[] = [];
  for (const r of rows) {
    const prev = existingByKey.get(`${r.order_id}:${r.side}`);
    if (!prev) {
      if (r.status === "void") continue;
      const { error } = await admin.from("referral_commissions").insert({
        ...r,
        payable_at: r.status === "payable" ? new Date().toISOString() : null,
      });
      if (!error) {
        upserted++;
        if (r.status === "payable") newlyPayable.push({ referrerId: r.referrer_id, commission: r.commission_usd, sale: r.sale_amount_usd });
      }
      continue;
    }
    // Never change a commission that's already part of a withdrawal.
    if (prev.withdrawal_id || prev.status === r.status) continue;
    const { error } = await admin
      .from("referral_commissions")
      .update({
        status: r.status,
        updated_at: new Date().toISOString(),
        payable_at: r.status === "payable" ? new Date().toISOString() : null,
      })
      .eq("id", prev.id);
    if (!error) {
      upserted++;
      if (r.status === "payable" && !prev.notified_at) newlyPayable.push({ referrerId: r.referrer_id, commission: r.commission_usd, sale: r.sale_amount_usd });
    }
  }

  // Best-effort "you earned" emails.
  if (newlyPayable.length) {
    try {
      const emails = await getUserEmails(admin, [...new Set(newlyPayable.map((n) => n.referrerId))]);
      for (const n of newlyPayable) {
        const to = emails[n.referrerId];
        if (!to) continue;
        await sendEmail(
          to,
          `You earned $${n.commission.toFixed(2)} with Durqo Refer & Earn`,
          `<p>Good news! Someone you referred just completed a $${n.sale.toLocaleString("en-US")} deal on Durqo, so you've earned <strong>$${n.commission.toFixed(2)}</strong>.</p>
           <p>It's now available in <a href="https://www.durqo.com/dashboard/referrals">Refer &amp; Earn</a>. You can withdraw to bank transfer, PayPal, Wise, bKash, Rocket or Nagad once you have $10 or more.</p>
           <p>- Durqo</p>`
        );
      }
      await admin
        .from("referral_commissions")
        .update({ notified_at: new Date().toISOString() })
        .eq("status", "payable")
        .is("notified_at", null)
        .in("referrer_id", [...new Set(newlyPayable.map((n) => n.referrerId))]);
    } catch (err) {
      console.error("[referrals] earned emails failed:", err);
    }
  }
  return { upserted };
}
