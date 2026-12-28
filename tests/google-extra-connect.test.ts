import { describe, expect, it } from "vitest";
import { gscSiteMatches, lastTwelveFullMonths, parseGoogleExtraState, pickGscSite, siteHost } from "@/lib/google-extra-connect";
import { canViewPassport } from "@/lib/passport";

describe("Search Console, AdSense and AdMob connections (owner, 28 Dec 2026)", () => {
  const id = "1a8f4973-73f0-43e8-bf90-15aaf06a6cc6";
  it("reads its own state and nothing else", () => {
    expect(parseGoogleExtraState(`gx:gsc:${id}~p`)).toEqual({ kind: "gsc", listingId: id, popup: true });
    expect(parseGoogleExtraState(`gx:adsense:${id}`)).toEqual({ kind: "adsense", listingId: id, popup: false });
    expect(parseGoogleExtraState(`yt:${id}`)).toBeNull();
    expect(parseGoogleExtraState(id)).toBeNull();
    expect(parseGoogleExtraState(`gx:drive:${id}`)).toBeNull();
  });
  it("matches the listing's website, domain properties cover subdomains", () => {
    expect(siteHost("https://www.example.com/blog")).toBe("example.com");
    expect(gscSiteMatches("sc-domain:example.com", "https://shop.example.com")).toBe(true);
    expect(gscSiteMatches("https://example.com/", "https://www.example.com")).toBe(true);
    expect(gscSiteMatches("https://other.com/", "https://example.com")).toBe(false);
    expect(gscSiteMatches("https://example.com/", "https://shop.example.com")).toBe(false);
  });
  it("picks the matching site, preferring a domain property the seller owns", () => {
    const sites = [
      { siteUrl: "https://other.com/", permissionLevel: "siteOwner" },
      { siteUrl: "https://example.com/", permissionLevel: "siteFullUser" },
      { siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" },
    ];
    expect(pickGscSite(sites, "https://example.com")?.siteUrl).toBe("sc-domain:example.com");
    expect(pickGscSite(sites, "https://nothing.com")).toBeNull();
    expect(pickGscSite([{ siteUrl: "https://only.com/", permissionLevel: "siteOwner" }], null)?.siteUrl).toBe("https://only.com/");
  });
  it("reads the last 12 complete months", () => {
    expect(lastTwelveFullMonths(new Date("2026-12-28T12:00:00Z"))).toMatchObject({ from: "2025-12", to: "2026-11", start: "2025-12-01", end: "2026-11-30" });
  });
});

describe("Business Passport is always public (owner, 28 Dec 2026)", () => {
  it("anyone can open it unless Durqo hid it", () => {
    expect(canViewPassport(undefined, { id: null, isAdmin: false }, "o")).toBe(true);
    expect(canViewPassport("private", { id: null, isAdmin: false }, "o")).toBe(false);
  });
});

import { iso2FromIso3 } from "@/lib/iso3";
describe("Search Console countries", () => {
  it("turn Google's three-letter codes into the site's country codes", () => {
    expect(iso2FromIso3("bgd")).toBe("BD");
    expect(iso2FromIso3("USA")).toBe("US");
    expect(iso2FromIso3("can")).toBe("CA");
    expect(iso2FromIso3("zzz")).toBeNull();
  });
});

import { readFileSync } from "node:fs";
describe("pre-revenue ends when income starts (owner, 28 Dec 2026)", () => {
  it("connected income and seller-typed income both end pre-revenue and tell Durqo", () => {
    const lc = readFileSync("src/lib/data/listing-connections.server.ts", "utf8");
    expect(lc).toContain('.eq("revenue_status", "pre_revenue")');
    expect(lc).toContain('endPreRevenueIfEarning(listingId, "connected"');
    const edit = readFileSync("src/lib/actions/listing-edit.ts", "utf8");
    expect(edit).toContain('endPreRevenueIfEarning(listingId, "seller"');
  });
});
