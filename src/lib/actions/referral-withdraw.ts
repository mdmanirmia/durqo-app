"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { getUsdToBdtWithdrawalRate } from "@/lib/currency";

// Dec 21, 2026: withdraw Refer & Earn earnings. Same payout methods and
// details format as the seller Earnings page; create_referral_withdrawal()
// (migration 087) checks verification, the $10 minimum and the bKash /
// Rocket / Nagad limits, and files a normal withdrawal request
// (kind 'referral') for the admin Withdrawals page. Expected failures come
// back as { ok: false, message } (see the Earnings actions for why).
const METHODS = ["bank_transfer", "bkash", "rocket", "nagad", "paypal", "wise"] as const;
const MFS = ["bkash", "rocket", "nagad"];

export type ReferralWithdrawResult = { ok: true; amount: number; bdtAmount: number | null } | { ok: false; message: string };

export async function requestReferralWithdrawal(input: {
  method: string;
  details: string;
  holderName: string;
}): Promise<ReferralWithdrawResult> {
  if (!METHODS.includes(input.method as (typeof METHODS)[number])) return { ok: false, message: "Choose a payout method." };
  const supabase = await createClient();
  if (!supabase) return { ok: false, message: "Backend isn't connected yet." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in first." };

  let rate: number | null = null;
  if (MFS.includes(input.method)) rate = (await getUsdToBdtWithdrawalRate()).rate;

  const { data, error } = await supabase.rpc("create_referral_withdrawal", {
    p_payout_method: input.method,
    p_payout_details: input.details,
    p_payout_account_holder_name: input.holderName,
    p_bdt_rate: rate,
  });
  if (error || !data) return { ok: false, message: error?.message ?? "Couldn't submit the withdrawal." };

  const amount = Number(data.net_amount);
  const bdtAmount = data.bdt_amount != null ? Number(data.bdt_amount) : null;
  try {
    await sendEmail(
      ADMIN_EMAIL,
      `Referral withdrawal requested - $${amount.toFixed(2)}`,
      `<p>A Refer &amp; Earn withdrawal was requested: <strong>$${amount.toFixed(2)}</strong>${bdtAmount != null ? ` (৳${Math.round(bdtAmount).toLocaleString("en-US")})` : ""} via ${input.method.replace("_", " ")}.</p>
       <p>User: ${user.email ?? user.id}</p>
       <p><a href="https://www.durqo.com/dashboard/admin/withdrawals">Open Withdrawals</a></p>`
    );
  } catch (err) {
    console.error("[referral-withdraw] admin email failed:", err);
  }
  revalidatePath("/dashboard/referrals");
  return { ok: true, amount, bdtAmount };
}
