import "server-only";
import Stripe from "stripe";
import { isTestEnv } from "@/lib/test-env";

// SERVER-ONLY Stripe client, authenticated with the platform's secret key.
// Never import this from a "use client" component or anything that could
// end up in the client bundle — the `server-only` import above makes that a
// build-time error, not just a convention.
//
// Returns null until STRIPE_SECRET_KEY is set (same guarded-factory pattern
// as src/lib/supabase/client.ts / server.ts / admin.ts) so the app still
// builds and runs before the key is configured — callers should surface a
// clear error rather than crash when this comes back null.
export function createStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  // Test environment: refuse a live key, so a test can never charge a real card.
  if (isTestEnv() && secretKey.startsWith("sk_live")) {
    console.error("[stripe] live key refused in the test environment");
    return null;
  }

  return new Stripe(secretKey);
}
