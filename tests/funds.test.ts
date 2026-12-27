import { describe, expect, it } from "vitest";
import { currentFunds, fundsLabel, fundsPath } from "@/lib/funds";

const now = new Date("2026-12-26T12:00:00Z").getTime();
const later = "2027-03-01T00:00:00Z";
const past = "2026-12-01T00:00:00Z";

describe("Step 17 proof of funds", () => {
  it("only verified, unexpired proofs count; the highest amount wins", () => {
    expect(currentFunds([{ status: "pending", verified_amount_usd: null, expires_at: null, reviewed_at: null }], now)).toBeNull();
    expect(currentFunds([{ status: "verified", verified_amount_usd: 9000, expires_at: past, reviewed_at: past }], now)).toBeNull();
    expect(
      currentFunds(
        [
          { status: "verified", verified_amount_usd: 9000, expires_at: later, reviewed_at: past },
          { status: "verified", verified_amount_usd: 20000, expires_at: later, reviewed_at: past },
          { status: "rejected", verified_amount_usd: null, expires_at: null, reviewed_at: past },
        ],
        now
      )?.amount
    ).toBe(20000);
  });
  it("sellers see whether the funds cover the offer", () => {
    expect(fundsLabel({ amount: 20000 }, 15000)).toEqual({ text: "Funds verified up to $20,000", ok: true });
    expect(fundsLabel({ amount: 10000 }, 15000)?.ok).toBe(false);
    expect(fundsLabel(null, 8000)?.text).toBe("Funds not verified yet");
    expect(fundsLabel(null, 500)).toBeNull();
  });
  it("files are stored under a random name in the buyer's folder", () => {
    expect(fundsPath("B", "P", "My Bank.PDF")).toBe("B/P.pdf");
  });
});
