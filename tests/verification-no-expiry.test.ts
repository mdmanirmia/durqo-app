import { describe, it, expect } from "vitest";
import { isStaleCheck, dataUpTo, STALE_AFTER_DAYS } from "@/lib/verification";
import { renderVerificationRefreshEmail, verificationRefreshSubject } from "@/lib/come-back-emails";

describe("checks don't expire (owner, 28 Dec 2026)", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  it("marks a check stale only after 6 months", () => {
    expect(STALE_AFTER_DAYS).toBe(182);
    expect(isStaleCheck("2026-08-01T00:00:00Z", now)).toBe(false);
    expect(isStaleCheck("2026-06-01T00:00:00Z", now)).toBe(true);
    expect(isStaleCheck(null, now)).toBe(false);
  });
  it("shows data up to the last month", () => {
    expect(dataUpTo("2026-11-30")).toBe("Nov 2026");
    expect(dataUpTo("2026-12-28")).toBe("Dec 28, 2026");
    expect(dataUpTo(null)).toBeNull();
  });
  it("reminder says the badge stays and is optional", () => {
    const html = renderVerificationRefreshEmail({ name: "Keith Hickey", title: "TEST <Blog>", checks: ["Revenue"], editUrl: "https://www.durqo.com/x" });
    expect(html).toContain("Verified badge stays");
    expect(html).toContain("optional");
    expect(html).not.toContain("<Blog>");
    expect(verificationRefreshSubject({ title: "A" })).toMatch(/Refresh/);
  });
});
