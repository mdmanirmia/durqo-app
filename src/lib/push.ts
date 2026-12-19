import "server-only";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public-key";

// Dec 19, 2026 ("push notification on koro apatoto"): send a push
// notification to every browser/phone a user turned notifications on in
// (push_subscriptions, migration 079). Best-effort: never throws. Expired
// subscriptions (404/410 from the push service) are removed.

type AdminDb = NonNullable<ReturnType<typeof createAdminClient>>;

let configured: Promise<boolean> | null = null;
function configure(admin: AdminDb) {
  if (!configured) {
    configured = (async () => {
      const { data } = await admin.from("app_secrets").select("value").eq("key", "vapid_private_key").maybeSingle();
      const privateKey = (data?.value as string | undefined) ?? process.env.VAPID_PRIVATE_KEY;
      if (!privateKey) return false;
      webpush.setVapidDetails("mailto:support@durqo.com", VAPID_PUBLIC_KEY, privateKey);
      return true;
    })().catch(() => {
      configured = null;
      return false;
    });
  }
  return configured;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export async function sendPushToUser(admin: AdminDb, userId: string, payload: PushPayload): Promise<number> {
  try {
    if (!(await configure(admin))) return 0;
    const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
    if (!subs?.length) return 0;
    let delivered = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint as string, keys: { p256dh: s.p256dh as string, auth: s.auth as string } },
            JSON.stringify(payload),
            { TTL: 3 * 24 * 60 * 60 } // held up to 3 days while the device is off (Dec 19)
          );
          delivered++;
          await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", s.id);
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
          else console.warn("[push] send failed:", status ?? err);
        }
      })
    );
    return delivered;
  } catch (err) {
    console.warn("[push] sendPushToUser failed:", err);
    return 0;
  }
}
