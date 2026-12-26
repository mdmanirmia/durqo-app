import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mayReceiveMarketing } from "@/lib/marketing-consent";

// Step 1 (CASL): marketing emails only to people allowed to get them.
describe("marketing consent", () => {
  it("yes at sign-up gets marketing emails", () => {
    expect(mayReceiveMarketing({ marketing_consent: true })).toBe(true);
  });
  it("no at sign-up never gets them", () => {
    expect(mayReceiveMarketing({ marketing_consent: false }, true)).toBe(false);
  });
  it("an unsubscribe always wins, even after a yes", () => {
    expect(mayReceiveMarketing({ marketing_consent: true, listing_alerts_opt_out: true })).toBe(false);
  });
  it("older accounts follow the owner's setting", () => {
    expect(mayReceiveMarketing({ marketing_consent: null }, true)).toBe(true);
    expect(mayReceiveMarketing({ marketing_consent: null }, false)).toBe(false);
  });
  it("the sign-up box starts unticked and is sent with sign-up", () => {
    const src = readFileSync("src/app/register/RegisterForm.tsx", "utf8");
    expect(src).toContain("useState(false);");
    expect(src).toMatch(/marketing_consent: marketingConsent/);
  });
  it("both marketing senders check consent and carry an unsubscribe link", () => {
    const alerts = readFileSync("src/lib/new-listing-alerts.ts", "utf8");
    const winback = readFileSync("src/app/dashboard/admin/analytics/actions.ts", "utf8");
    const winbackEmail = readFileSync("src/lib/analytics-emails.ts", "utf8");
    expect(alerts).toContain("mayReceiveMarketing");
    expect(winback).toContain("mayReceiveMarketing");
    expect(winbackEmail).toContain("List-Unsubscribe");
    expect(winbackEmail).toContain("DURQO_POSTAL_FOOTER");
  });
});
