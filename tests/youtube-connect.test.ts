import { describe, it, expect } from "vitest";
import { validateListing } from "@/lib/listing-requirements";
import { isoDurationToClock, channelMatchesUrl, lastTwelveMonthsRange, parseYouTubeState, ytRevenueVerifiable, YT_SCOPES } from "@/lib/youtube-connect";
import { badgeSteps } from "@/lib/badge-rules";
import { ownershipGuide } from "@/lib/ownership-guide";

describe("Connect YouTube (owner, 28 Dec 2026)", () => {
  it("asks for read-only scopes only", () => {
    for (const s of YT_SCOPES) expect(s).toMatch(/readonly$/);
  });
  it("shares the Google Analytics callback via a yt: state", () => {
    expect(parseYouTubeState("yt:abc~p")).toEqual({ listingId: "abc", popup: true });
    expect(parseYouTubeState("yt:abc")).toEqual({ listingId: "abc", popup: false });
    expect(parseYouTubeState("abc~p")).toBeNull();
    expect(parseYouTubeState(null)).toBeNull();
  });
  it("matches the listing's channel URL by id or handle", () => {
    const ch = { id: "UCabc123", title: "Tech", handle: "@techtips" };
    expect(channelMatchesUrl("https://www.youtube.com/channel/UCabc123", ch)).toBe(true);
    expect(channelMatchesUrl("https://youtube.com/@TechTips", ch)).toBe(true);
    expect(channelMatchesUrl("https://youtube.com/@othertips", ch)).toBe(false);
    expect(channelMatchesUrl(null, ch)).toBe(false);
  });
  it("reads the last 12 full months", () => {
    const r = lastTwelveMonthsRange(new Date("2026-12-28T00:00:00Z"));
    expect(r).toEqual({ start: "2025-12-01", end: "2026-11-30", from: "2025-12", to: "2026-11" });
  });
  it("revenue is verified as soon as any month earned (owner, 28 Dec 2026)", () => {
    expect(ytRevenueVerifiable({ to: "2026-11", revenueByMonth: { "2026-09": 5, "2026-10": 4, "2026-11": 6 } })).toBe(true);
    expect(ytRevenueVerifiable({ to: "2026-11", revenueByMonth: { "2026-09": 0, "2026-10": 0, "2026-12": 2 } })).toBe(true);
    expect(ytRevenueVerifiable({ to: "2026-11", revenueByMonth: { "2026-09": 0, "2026-10": 0 } })).toBe(false);
    expect(ytRevenueVerifiable({ to: "2026-11", revenueByMonth: null })).toBe(false);
  });
  it("YouTube sellers are told about Connect YouTube", () => {
    expect(ownershipGuide("youtube-channels").access).toContain("Connect YouTube");
    expect(ownershipGuide("youtube-channels").methods[0]).toBe("youtube_connected");
    expect(badgeSteps("youtube-channels")[0].how).toContain("connect YouTube");
  });
  it("formats video length like the form", () => {
    expect(isoDurationToClock("PT18M42S")).toBe("18:42");
    expect(isoDurationToClock("PT1H5M9S")).toBe("1:05:09");
    expect(isoDurationToClock("PT45S")).toBe("0:45");
  });
  it("connected revenue needs no screenshot", () => {
    const base = { title: "T", price: "1", ageLabel: "Age", overview: "x", overviewLabel: "O", assetCount: 1, niches: [], monthlyIncome: ["120"], incomeImageCount: 0, monetization: [] };
    expect(validateListing("youtube-channels", base).keys.has("income_images")).toBe(true);
    expect(validateListing("youtube-channels", { ...base, incomeConnected: true }).keys.has("income_images")).toBe(false);
  });
});
