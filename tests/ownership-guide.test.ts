import { describe, it, expect } from "vitest";
import { OWNERSHIP_GUIDE, ownershipGuide, orderOwnershipMethods } from "@/lib/ownership-guide";
import { METHODS_AVAILABLE_NOW } from "@/lib/verification";
import { DOC_TYPE_LABEL } from "@/lib/ownership-docs";

const CATEGORIES = ["websites", "e-commerce", "youtube-channels", "social-media-accounts", "saas", "ai-apps-tools", "apps-tools", "startup-business", "plugins-themes-extensions", "domains", "amazon-stores-kdp", "service-business", "digital-agencies", "games", "newsletters", "crypto-blockchain"];

describe("ownership guide per category (owner, 28 Dec 2026)", () => {
  it("covers every category", () => {
    for (const c of CATEGORIES) expect(OWNERSHIP_GUIDE[c], c).toBeDefined();
  });
  it("every category has a live call and documents/screenshots", () => {
    for (const c of CATEGORIES) {
      expect(OWNERSHIP_GUIDE[c].liveCall.length).toBeGreaterThan(10);
      expect(OWNERSHIP_GUIDE[c].documents.length).toBeGreaterThan(10);
      expect(OWNERSHIP_GUIDE[c].methods).toContain("live_call");
      expect(OWNERSHIP_GUIDE[c].methods).toContain("ownership_documents");
      expect(OWNERSHIP_GUIDE[c].adminChecks.length).toBeGreaterThan(0);
    }
  });
  it("suggested methods are real ownership methods", () => {
    for (const c of CATEGORIES) for (const m of OWNERSHIP_GUIDE[c].methods) expect(METHODS_AVAILABLE_NOW.ownership).toContain(m);
  });
  it("keeps every method available, suggested first", () => {
    const o = orderOwnershipMethods(METHODS_AVAILABLE_NOW.ownership, "youtube-channels");
    expect(o[0]).toBe("youtube_connected");
    expect(o[1]).toBe("durqo_access");
    expect([...o].sort()).toEqual([...METHODS_AVAILABLE_NOW.ownership].sort());
  });
  it("unknown category falls back", () => {
    expect(ownershipGuide("nope").liveCall).toBeTruthy();
  });
  it("screenshots are an ownership document type", () => {
    expect(DOC_TYPE_LABEL.account_screenshot).toMatch(/Screenshot/);
  });
});
