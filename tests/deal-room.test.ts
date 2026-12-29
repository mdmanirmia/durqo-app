import { describe, expect, it } from "vitest";
import { cleanLegalName, fileError, filePath, roomAccess } from "@/lib/deal-room";

const ok = { offerStatus: "accepted", buyerIdVerified: true, sellerIdVerified: true, buyerNda: true, sellerNda: true };

describe("Step 14 private document room", () => {
  it("opens only for an accepted (or paid) offer", () => {
    expect(roomAccess(ok)).toBe("open");
    expect(roomAccess({ ...ok, offerStatus: "purchased" })).toBe("open");
    expect(roomAccess({ ...ok, offerStatus: "open" })).toBe("offer_not_active");
    expect(roomAccess({ ...ok, offerStatus: "expired" })).toBe("offer_not_active");
  });
  it("needs both IDs before the agreement, and both agreements before files", () => {
    expect(roomAccess({ ...ok, buyerIdVerified: false })).toBe("needs_id");
    expect(roomAccess({ ...ok, sellerIdVerified: false, buyerNda: false })).toBe("needs_id");
    expect(roomAccess({ ...ok, sellerNda: false })).toBe("needs_nda");
  });
  it("accepts common document files up to 25 MB only", () => {
    expect(fileError("accounts.pdf", 1000)).toBeNull();
    expect(fileError("run.exe", 1000)).toMatch(/Allowed/);
    expect(fileError("big.pdf", 26 * 1024 * 1024)).toMatch(/25 MB/);
    expect(fileError("empty.pdf", 0)).toMatch(/empty/);
  });
  it("stores files under a random name, never the user's file name", () => {
    expect(filePath("room1", "f1", "Bank Statement (2026).PDF")).toBe("room1/f1.pdf");
  });
  it("legal name must be real text", () => {
    expect(cleanLegalName("  Md   Rahim  ")).toBe("Md Rahim");
    expect(cleanLegalName(" ")).toBeNull();
  });
});
