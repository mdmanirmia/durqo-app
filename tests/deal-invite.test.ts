import { describe, expect, it } from "vitest";
import { DEAL_STEPS, inviteAmountError, inviteStatus } from "@/lib/deal-invite";

describe("Step 16 Close a Deal", () => {
  it("accepts any agreed price from $10, even above the listing price", () => {
    expect(inviteAmountError(10)).toBeNull();
    expect(inviteAmountError(250000)).toBeNull();
    expect(inviteAmountError(5)).toMatch(/lowest/);
    expect(inviteAmountError(1.234)).toMatch(/decimal/);
    expect(inviteAmountError(NaN)).toMatch(/Enter/);
  });
  it("an open invite past its date shows as expired", () => {
    const now = new Date("2026-12-26T12:00:00Z").getTime();
    expect(inviteStatus({ status: "open", expires_at: "2026-12-25T00:00:00Z" }, now)).toBe("expired");
    expect(inviteStatus({ status: "open", expires_at: "2027-01-05T00:00:00Z" }, now)).toBe("open");
    expect(inviteStatus({ status: "accepted", expires_at: "2026-12-25T00:00:00Z" }, now)).toBe("accepted");
  });
  it("the same safe path as any Durqo sale: ID, agreement, held payment, handover, certificate", () => {
    const t = DEAL_STEPS.map((s) => s.title).join(" | ");
    expect(t).toMatch(/Verify ID.*Sign the agreement.*Pay safely.*Handover.*Certificate/);
  });
});
