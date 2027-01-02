import { describe, it, expect } from "vitest";
import { checksThatApply, missingForBadge, trafficRequiredForBadge, type ListingVerification } from "@/lib/verification";
import { validateListing } from "@/lib/listing-requirements";
import { badgeSteps } from "@/lib/badge-rules";
import { FORM_DRAFT_COLUMNS, isFormDraftSlug, formatDuration } from "@/lib/form-draft";

const v = (o: Partial<ListingVerification>): ListingVerification => ({
  isVerified: false,
  reviewed: true,
  identityVerified: true,
  revenueStatus: null,
  reportsIncome: false,
  reportsTraffic: false,
  checks: {
    ownership: { type: "ownership", state: "verified" },
    revenue: { type: "revenue", state: "not_verified" },
    profit: { type: "profit", state: "not_verified" },
    traffic: { type: "traffic", state: "not_verified" },
  },
  ...o,
});

describe("Websites need verified traffic for the badge (owner, 28 Dec 2026)", () => {
  it("only Websites", () => {
    expect(trafficRequiredForBadge("websites")).toBe(true);
    expect(trafficRequiredForBadge("saas")).toBe(false);
    expect(trafficRequiredForBadge(undefined)).toBe(false);
  });
  it("a Website without verified traffic is missing Traffic", () => {
    expect(missingForBadge(v({ categoryId: "websites" }))).toEqual(["Traffic"]);
    expect(missingForBadge(v({ categoryId: "saas" }))).toEqual([]);
    // any business with traffic needs it verified too (owner, 28 Dec 2026)
    expect(missingForBadge(v({ categoryId: "youtube-channels", reportsTraffic: true }))).toEqual(["Traffic"]);
    expect(checksThatApply(v({ categoryId: "websites" }))).toContain("traffic");
  });
  it("a Website with verified traffic and ownership is complete", () => {
    const ok = v({ categoryId: "websites" });
    ok.checks.traffic = { type: "traffic", state: "verified" };
    expect(missingForBadge(ok)).toEqual([]);
  });
});

describe("badge box follows the category", () => {
  it("Websites: ownership, revenue if it earns, traffic needed", () => {
    const s = badgeSteps("websites");
    expect(s.map((x) => [x.label, x.needed])).toEqual([
      ["Business ownership", "always"],
      ["Proof of Revenue", "if_earns"],
      ["Traffic", "always"],
    ]);
  });
  it("SaaS: traffic optional; Domains: no traffic step", () => {
    expect(badgeSteps("saas").find((x) => x.label.startsWith("Traffic"))?.needed).toBe("if_traffic");
    expect(badgeSteps("saas").find((x) => x.label.startsWith("Traffic"))?.how).toContain("users");
    expect(badgeSteps("newsletters").find((x) => x.label.startsWith("Traffic"))?.how).toContain("subscribers");
    expect(badgeSteps("domains").some((x) => x.label.startsWith("Traffic"))).toBe(false);
    expect(badgeSteps("youtube-channels")[0].how).toContain("YouTube Studio");
    expect(badgeSteps("websites")[0].how).toContain("domain or hosting invoice");
  });
});

describe("access confirmation boxes are required with screenshots or data", () => {
  const base = {
    title: "T",
    price: "100",
    ageLabel: "Age",
    overview: "x",
    overviewLabel: "Overview",
    assetCount: 1,
    niches: [],
    monthlyIncome: [],
    incomeImageCount: 0,
    monetization: [],
  };
  it("flags an unticked box only when needed", () => {
    const r = validateListing("websites", {
      ...base,
      accessConfirms: [
        { key: "ga_access", label: "GA box", needed: true, confirmed: false },
        { key: "gsc_access", label: "GSC box", needed: false, confirmed: false },
      ],
    });
    expect(r.keys.has("ga_access")).toBe(true);
    expect(r.keys.has("gsc_access")).toBe(false);
  });
  it("passes when ticked, and old callers are unaffected", () => {
    expect(validateListing("websites", { ...base, accessConfirms: [{ key: "ga_access", label: "x", needed: true, confirmed: true }] }).message).toBeNull();
    expect(validateListing("websites", base).message).toBeNull();
  });
});

describe("form drafts", () => {
  it("never accept status, verification or seller fields", () => {
    for (const k of ["status", "is_verified", "seller_id", "slug", "is_form_draft", "ga_verified", "revenue_status"]) expect(FORM_DRAFT_COLUMNS.has(k)).toBe(false);
    for (const k of ["title", "price", "overview", "business_age_years", "loom_video_url"]) expect(FORM_DRAFT_COLUMNS.has(k)).toBe(true);
  });
  it("draft placeholder slugs are told apart from real ones", () => {
    expect(isFormDraftSlug("draft-1b2c3d4e-aaaa-4bbb-8ccc-123456789abc")).toBe(true);
    expect(isFormDraftSlug("draft-kings-blog")).toBe(false);
  });
  it("formats Google Analytics engagement time like the form", () => {
    expect(formatDuration(86)).toBe("1m 26s");
    expect(formatDuration(40)).toBe("40s");
  });
});

import { incomeSources, connectNames } from "@/lib/income-sources";
describe("income connections follow the category (owner, 28 Dec 2026)", () => {
  it("YouTube connects YouTube, social media has nothing connectable yet", () => {
    expect(incomeSources("youtube-channels").connect).toEqual(["youtube"]);
    expect(incomeSources("social-media-accounts").connect).toEqual([]);
    expect(incomeSources("amazon-stores-kdp").later).toContain("Amazon KDP");
  });
  it("only real connections are offered", () => {
    for (const c of Object.values(["websites", "e-commerce", "saas", "newsletters", "domains"]).map(incomeSources))
      for (const x of c.connect) expect(["stripe", "woocommerce", "youtube", "adsense", "admob", "paddle", "lemonsqueezy", "gumroad", "envato"]).toContain(x);
    expect(incomeSources("websites").connect).toContain("adsense");
    expect(incomeSources("apps-tools").connect).toContain("admob");
    expect(connectNames("e-commerce")).toBe("WooCommerce, Stripe or Gumroad");
    expect(connectNames("domains")).toBe("");
  });
  it("the badge box names the category's connection", () => {
    expect(badgeSteps("youtube-channels")[1].how).toContain("connect YouTube");
    expect(badgeSteps("social-media-accounts")[1].how).not.toContain("Stripe");
  });
});
