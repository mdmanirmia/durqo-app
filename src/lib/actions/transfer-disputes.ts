"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { disputeDeadline } from "@/lib/risk";

// Step 10 (26 Dec 2026): the seller answers a reported issue within 72 hours.
export async function respondToTransferIssue(issueId: string, response: string) {
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Not available right now." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Not available right now." };
  const text = response.trim();
  if (text.length < 10) return { ok: false, error: "Write a short answer (at least a sentence)." };

  const { data: issue } = await admin
    .from("asset_transfer_issues")
    .select("id, status, seller_response, created_at, room_id, asset_transfer_rooms(seller_id, order_id)")
    .eq("id", issueId)
    .maybeSingle();
  const room = (Array.isArray(issue?.asset_transfer_rooms) ? issue?.asset_transfer_rooms[0] : issue?.asset_transfer_rooms) as { seller_id?: string; order_id?: string } | null;
  if (!issue || room?.seller_id !== user.id) return { ok: false, error: "Issue not found." };
  if (issue.status === "resolved" || issue.seller_response) return { ok: false, error: "This issue already has an answer." };
  if (Date.now() > disputeDeadline(issue.created_at as string).getTime()) return { ok: false, error: "The 72 hours to answer have passed; Durqo is reviewing it." };

  const { error } = await admin
    .from("asset_transfer_issues")
    .update({ seller_response: text.slice(0, 2000), status: "seller_responded", updated_at: new Date().toISOString() })
    .eq("id", issueId)
    .is("seller_response", null);
  if (error) return { ok: false, error: "Couldn't send." };
  await sendEmail(
    ADMIN_EMAIL,
    "Seller answered a Transfer Room issue",
    `<p>The seller answered a reported issue:</p><p><i>${esc(text.slice(0, 600))}</i></p>
     <p><a href="https://www.durqo.com/dashboard/admin/transfers/${issue.room_id}">Review and decide</a></p>`
  );
  if (room?.order_id) revalidatePath(`/dashboard/transfer/${room.order_id}`);
  return { ok: true };
}
