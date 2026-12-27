import { describe, expect, it } from "vitest";
import { changeText, reportPeriod, reportTip, settled, summarizeChanges, tooOld } from "../src/lib/watch-alerts";

const ch = (old_price: number | null, new_price: number | null, new_status = "published", changed_at = "2026-12-26T10:00:00Z") => ({
  old_price,
  new_price,
  new_status,
  changed_at,
});

describe("saved-listing alerts", () => {
  it("reports a price drop from the first old price to the current price", () => {
    expect(summarizeChanges([ch(1000, 950), ch(950, 900)], { status: "published", price: 900 })).toEqual({ kind: "price_drop", from: 1000, to: 900, pct: 10 });
  });
  it("sends nothing when the price went back up or barely moved", () => {
    expect(summarizeChanges([ch(1000, 800), ch(800, 1000)], { status: "published", price: 1000 })).toBeNull();
    expect(summarizeChanges([ch(1000, 995)], { status: "published", price: 995 })).toBeNull();
    expect(summarizeChanges([ch(1000, 1200)], { status: "published", price: 1200 })).toBeNull();
  });
  it("reports sold, and nothing for a listing taken down", () => {
    expect(summarizeChanges([ch(1000, 1000, "sold")], { status: "sold", price: 1000 })).toEqual({ kind: "sold" });
    expect(summarizeChanges([ch(1000, 800, "archived")], { status: "archived", price: 800 })).toBeNull();
  });
  it("waits an hour after the last change and drops old changes", () => {
    const t = Date.parse("2026-12-26T10:30:00Z");
    expect(settled([{ changed_at: "2026-12-26T10:00:00Z" }], t)).toBe(false);
    expect(settled([{ changed_at: "2026-12-26T09:00:00Z" }], t)).toBe(true);
    expect(tooOld("2026-12-20T00:00:00Z", t)).toBe(true);
  });
});

describe("monthly seller report", () => {
  it("covers the previous month from the 1st at 14:00 UTC until the 7th", () => {
    expect(reportPeriod(new Date("2027-01-01T13:00:00Z"))).toBeNull();
    expect(reportPeriod(new Date("2027-01-01T14:05:00Z"))).toMatchObject({ month: "2026-12", label: "December 2026", from: "2026-12-01T00:00:00.000Z", to: "2027-01-01T00:00:00.000Z" });
    expect(reportPeriod(new Date("2027-01-08T15:00:00Z"))).toBeNull();
  });
  it("words the change honestly", () => {
    expect(changeText(14, 10, "November")).toBe("+40% vs November");
    expect(changeText(5, 5, "November")).toBe("same as November");
    expect(changeText(3, 0, "November")).toBe("new this month");
    expect(changeText(0, 0, "November")).toBe("");
    expect(changeText(0, 4, "November")).toBe("down from 4 in November");
  });
  it("gives a tip that fits the numbers", () => {
    const z = { views: 0, views_before: 0, saves: 0, savers_total: 0, messages: 0, questions: 0, offers: 0 };
    expect(reportTip(z, true)).toMatch(/No one viewed/);
    expect(reportTip({ ...z, views: 5 }, false)).toMatch(/Verified/);
    expect(reportTip({ ...z, views: 30 }, true)).toMatch(/don't get in touch/);
  });
});
