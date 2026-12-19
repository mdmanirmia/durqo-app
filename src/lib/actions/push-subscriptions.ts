"use server";

// Dec 19, 2026: save / remove this browser's push subscription for the
// signed-in user (push_subscriptions, migration 079), and send a test.

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushToUser } from "@/lib/push";

async function currentUser() {
  const supabase = await createClient();
  if (!supabase) throw new Error("Backend unavailable");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please log in again.");
  return { supabase, user };
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string) {
  const { user } = await currentUser();
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("Invalid subscription");
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend unavailable");
  // One row per browser; if this browser was used by another account
  // before, it now belongs to the account that turned it on.
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      user_agent: (userAgent ?? "").slice(0, 300),
    },
    { onConflict: "endpoint" }
  );
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const { supabase, user } = await currentUser();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
  return { ok: true };
}

export async function sendTestPush() {
  const { user } = await currentUser();
  const admin = createAdminClient();
  if (!admin) throw new Error("Backend unavailable");
  const delivered = await sendPushToUser(admin, user.id, {
    title: "Durqo notifications are on",
    body: "You'll get a notification here when a message has been waiting for your reply for an hour.",
    url: "/dashboard",
    tag: "durqo-test",
  });
  if (delivered === 0) throw new Error("The test notification couldn't be delivered. Try turning notifications off and on again.");
  return { delivered };
}
