import { describe, expect, it } from "vitest";
import { OWNERSHIP_METHODS, OWNERSHIP_METHODS_AVAILABLE_NOW } from "@/lib/verification";

// Owner decision 26 Dec 2026: ownership only through a connected source.
describe("ownership verification", () => {
  it("accepts only connected sources", () => {
    expect([...OWNERSHIP_METHODS].sort()).toEqual(["ga4_connected", "gsc_connected", "stripe_connected", "youtube_connected"]);
  });
  it("offers Google Analytics, Durqo access, documents in the seller's verified name, a recording or a live call", () => {
    expect(OWNERSHIP_METHODS_AVAILABLE_NOW).toEqual(["ga4_connected", "youtube_connected", "gsc_connected", "durqo_access", "ownership_documents", "video_walkthrough", "live_call"]);
  });
});

// Edition 2 (26 Dec 2026): every check comes from a connected source.
import { METHODS_AVAILABLE_NOW, isLoomUrl, reportedBySeller } from "@/lib/verification";
import { readFileSync as rf } from "node:fs";
describe("connection-only checks", () => {
  it("only known methods; screenshots never verify ownership; documents only verify ownership", () => {
    expect(METHODS_AVAILABLE_NOW.ownership).not.toContain("proof_screenshots");
    for (const t of ["ownership", "revenue", "traffic"] as const) {
      for (const m of METHODS_AVAILABLE_NOW[t]) expect(["ga4_connected", "stripe_connected", "youtube_connected", "gsc_connected", "video_walkthrough", "live_call", "proof_screenshots", "durqo_access", "ownership_documents"]).toContain(m);
      if (t !== "ownership") expect(METHODS_AVAILABLE_NOW[t]).not.toContain("ownership_documents");
      expect(METHODS_AVAILABLE_NOW[t]).toContain("video_walkthrough");
      expect(METHODS_AVAILABLE_NOW[t]).toContain("live_call");
    }
  });
  it("only Loom links are accepted", () => {
    expect(isLoomUrl("https://www.loom.com/share/abc123DEF")).toBe(true);
    expect(isLoomUrl("https://loom.com/share/abc")).toBe(true);
    expect(isLoomUrl("http://www.loom.com/share/abc")).toBe(false);
    expect(isLoomUrl("https://evil.com/loom.com/share/abc")).toBe(false);
    expect(isLoomUrl("https://drive.google.com/file/d/x")).toBe(false);
  });
  it("unchecked items are listed as reported by the seller", () => {
    const c = (state: string) => ({ type: "revenue", state }) as never;
    const v = { checks: { ownership: c("not_verified"), revenue: c("not_verified"), profit: c("not_verified"), traffic: c("verified") } } as never;
    expect(reportedBySeller(v)).toEqual(["revenue"]);
  });
  it("the listing panel never asks buyers for evidence", () => {
    const src = rf("src/components/listings/VerificationPanel.tsx", "utf8");
    expect(src).not.toContain("for evidence");
  });
});

describe("live call approvals", () => {
  it("the server demands a confirmation; the date defaults to today and notes are optional (owner, 28 Dec 2026)", () => {
    const src = rf("src/app/dashboard/admin/verification-actions.ts", "utf8");
    expect(src).toContain('input.method === "live_call"');
    expect(src).toContain("Enter the date of the call.");
    expect(src).toContain("Confirm you saw the seller log in live");
    expect(src).not.toContain("Write what you saw on the call");
    expect(src).toContain("input.callDate || new Date().toISOString()");
  });
  it("months covered are filled in automatically", () => {
    const src = rf("src/app/dashboard/admin/verification-actions.ts", "utf8");
    expect(src).not.toContain("Enter the first and last month checked.");
    expect(src).toContain("defaultCheckPeriod");
  });
});

describe("screenshot checks", () => {
  it("screenshots can check income and traffic, never ownership", () => {
    expect(METHODS_AVAILABLE_NOW.ownership).not.toContain("proof_screenshots");
    for (const t of ["revenue", "traffic"] as const) expect(METHODS_AVAILABLE_NOW[t]).toContain("proof_screenshots");
  });
  it("profit is no longer a verification check (owner, 26 Dec 2026)", () => {
    expect(METHODS_AVAILABLE_NOW.profit).toEqual([]);
    const panel = rf("src/components/listings/VerificationPanel.tsx", "utf8");
    expect(panel).not.toContain('"traffic", "profit"');
    expect(rf("src/app/verify-before-buying/page.tsx", "utf8")).not.toContain('["Profit"');
  });
  it("manual methods are stored as reviewed by Durqo, not as a connected source", () => {
    const src = rf("src/app/dashboard/admin/verification-actions.ts", "utf8");
    expect(src).toContain('["ga4_connected", "stripe_connected", "youtube_connected", "gsc_connected"].includes(input.method) ? "connected_source" : "manual_review"');
    expect(src).toContain("This listing has no uploaded screenshots for this check.");
  });
});

describe("asking for stronger proof", () => {
  it("the request is emailed, never unpublishes, and closes when the checks are done", () => {
    const src = rf("src/app/dashboard/admin/verification-actions.ts", "utf8");
    expect(src).toContain("export async function requestStrongerProof");
    expect(src).toContain("Your listing stays live in the meantime.");
    expect(src).toContain("await resolveDoneRequests(admin, listing.id);");
    expect(src.slice(src.indexOf("export async function requestStrongerProof"))).not.toContain('status: "pending_review"');
  });
  it("buyers see how each check was done", () => {
    const panel = rf("src/components/listings/VerificationPanel.tsx", "utf8");
    for (const t of ["Google Analytics connected", "Screen recording", "Live video call", "Seller's screenshots"]) expect(panel).toContain(t);
  });
});

describe("badge without seller ID", () => {
  it("the badge needs ownership and income checks, not the seller's ID", () => {
    const sql = rf("supabase/migrations/103_verified_listing_without_seller_id.sql", "utf8");
    const body = sql.slice(sql.indexOf("create or replace"), sql.indexOf("-- Rollback"));
    expect(body).not.toContain("is_verified or p.payout_verified");
    expect(body).toContain("'ownership'");
    const lib = rf("src/lib/verification.ts", "utf8");
    expect(lib).not.toContain('out.push("Seller identity")');
  });
});

describe("traffic and access checks", () => {
  it("a working GA connection verifies traffic automatically after each sync", () => {
    const sync = rf("src/lib/data/ga-sync.server.ts", "utf8");
    const auto = rf("src/lib/data/ga-auto-verify.server.ts", "utf8");
    expect(sync).toContain("await autoVerifyTrafficFromGa(listingId)");
    expect(auto).toContain('check_type: "traffic"');
    expect(auto).toContain('source_kind: "connected_source"');
    expect(auto).not.toContain('check_type: "ownership"');
  });
  it("sellers can give support@durqo.com access; admins record which account", () => {
    expect(METHODS_AVAILABLE_NOW.traffic).toContain("durqo_access");
    expect(METHODS_AVAILABLE_NOW.ownership).toContain("durqo_access");
    const src = rf("src/app/dashboard/admin/verification-actions.ts", "utf8");
    expect(src).toContain("Write which account you opened");
  });
});

import { checksThatApply, missingForBadge, type ListingVerification } from "@/lib/verification";
describe("only what exists is checked (owner, 26 Dec 2026)", () => {
  const base = (o: Partial<ListingVerification>): ListingVerification => ({
    isVerified: false, reviewed: true, identityVerified: false, revenueStatus: null, reportsIncome: false, reportsTraffic: false,
    checks: {
      ownership: { type: "ownership", state: "verified" },
      revenue: { type: "revenue", state: "not_verified" },
      profit: { type: "profit", state: "not_verified" },
      traffic: { type: "traffic", state: "not_verified" },
    },
    ...o,
  });
  it("no revenue and no traffic: only ownership applies, and nothing else is missing", () => {
    expect(checksThatApply(base({}))).toEqual(["ownership"]);
    expect(missingForBadge(base({}))).toEqual([]);
  });
  it("an earning business needs its revenue checked; traffic only when it has traffic", () => {
    expect(checksThatApply(base({ reportsIncome: true, reportsTraffic: true }))).toEqual(["ownership", "revenue", "traffic"]);
    expect(missingForBadge(base({ reportsIncome: true }))).toEqual(["Revenue"]);
  });
  it("hidden revenue can't be Verified", () => {
    expect(missingForBadge(base({ revenueStatus: "not_disclosed" }))).toEqual(["Revenue disclosure"]);
  });
});

import { docFileError, docPath, isDocType } from "@/lib/ownership-docs";
import { METHODS_AVAILABLE_NOW as M } from "@/lib/verification";
describe("ownership from documents (owner, 26 Dec 2026)", () => {
  it("is a way to verify ownership only", () => {
    expect(M.ownership).toContain("ownership_documents");
    expect(M.revenue).not.toContain("ownership_documents");
  });
  it("accepts PDFs and images up to 15 MB, stored under a random name", () => {
    expect(docFileError("domain-invoice.pdf", 2000)).toBeNull();
    expect(docFileError("x.docx", 2000)).toMatch(/PDF or an image/);
    expect(docFileError("x.pdf", 16 * 1024 * 1024)).toMatch(/15 MB/);
    expect(docPath("L", "D", "Trade Licence.JPG")).toBe("L/D.jpg");
    expect(isDocType("domain_registration")).toBe(true);
    expect(isDocType("selfie")).toBe(false);
  });
});
