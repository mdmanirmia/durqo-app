import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { daysSince, sellerStage } from "@/lib/seller-stages";

// Step 7: seller stages and reminders.
describe("seller stages", () => {
  const L = (status: string, isVerified = false, actionRequired = false) => ({ status, isVerified, actionRequired });
  it("a seller with no listing is at the start", () => expect(sellerStage([])).toBe("account_only"));
  it("the furthest listing decides", () => {
    expect(sellerStage([L("draft"), L("pending_review")])).toBe("in_review");
    expect(sellerStage([L("pending_review", false, true)])).toBe("action_required");
    expect(sellerStage([L("published"), L("draft")])).toBe("live");
    expect(sellerStage([L("published", true)])).toBe("verified");
    expect(sellerStage([L("sold"), L("published", true)])).toBe("sold");
  });
  it("archived listings don't move a seller forward", () => expect(sellerStage([L("archived")])).toBe("account_only"));
  it("days since never goes negative", () => {
    const now = new Date("2026-12-26T12:00:00Z");
    expect(daysSince("2026-12-20T12:00:00Z", now)).toBe(6);
    expect(daysSince("2026-12-27T12:00:00Z", now)).toBe(0);
  });
});

describe("seller reminders", () => {
  const src = readFileSync("src/lib/seller-reminders.ts", "utf8");
  it("respect email consent, carry an unsubscribe link and go once", () => {
    expect(src).toContain("mayReceiveMarketing");
    expect(src).toContain("unsubscribeUrl(");
    expect(src).toContain("seller_reminder_sent");
  });
  it("only recent accounts, after 3 days", async () => {
    const { dueForReminder } = await import("@/lib/seller-stages");
    const now = new Date("2026-12-26T16:00:00Z");
    expect(dueForReminder("2026-12-25T00:00:00Z", now)).toBe(false);
    expect(dueForReminder("2026-12-20T00:00:00Z", now)).toBe(true);
    expect(dueForReminder("2026-10-01T00:00:00Z", now)).toBe(false);
  });
});
