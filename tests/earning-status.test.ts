import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { earningFirst, earningStatus } from "@/lib/earning-status";
import { DEFAULT_FILTERS, parseFilters } from "@/lib/marketplace-filters";

// Step 4: earning businesses first.
describe("earning status", () => {
  it("admin choice wins", () => {
    expect(earningStatus("not_disclosed", 500)).toBe("not_disclosed");
    expect(earningStatus("pre_revenue", 500)).toBe("pre_revenue");
    expect(earningStatus("revenue", undefined)).toBe("earning");
  });
  it("otherwise income over the last 12 months decides", () => {
    expect(earningStatus(null, 120)).toBe("earning");
    expect(earningStatus(null, 0)).toBe("pre_revenue");
    expect(earningStatus(null, undefined)).toBe("pre_revenue");
  });
  it("earning first, newest first inside each group", () => {
    const rows = [
      { id: "a", e: "pre_revenue", d: "2026-12-20" },
      { id: "b", e: "earning", d: "2026-11-01" },
      { id: "c", e: "earning", d: "2026-12-01" },
      { id: "d", e: "pre_revenue", d: "2026-12-25" },
    ] as const;
    expect(earningFirst([...rows], (r) => r.e, (r) => r.d).map((r) => r.id)).toEqual(["c", "b", "d", "a"]);
  });
  it("the marketplace opens in Earning-first order; old links still work", () => {
    expect(DEFAULT_FILTERS.sort).toBe("recommended");
    expect(parseFilters({ sort: "newest" }).sort).toBe("newest");
    expect(parseFilters({}).sort).toBe("recommended");
  });
  it("filter, order and card use the same rule", () => {
    const server = readFileSync("src/lib/data/listings.server.ts", "utf8");
    const map = readFileSync("src/lib/data/map-listing.ts", "utf8");
    expect(server).toContain("earningStatus(");
    expect(map).toContain("earningStatus(");
  });
});
