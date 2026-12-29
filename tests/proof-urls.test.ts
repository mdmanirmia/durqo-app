import { describe, expect, it } from "vitest";
import { proofPathFromUrl } from "@/lib/storage/proof-urls";

describe("proof image links (P0-1)", () => {
  const base = "https://ylspcvogyhlliecyvuym.supabase.co/storage/v1/object/public/listing-proofs/";
  it("finds the object path inside the private bucket", () => {
    expect(proofPathFromUrl(base + "user/listing/proof_of_income/123-a.png")).toBe("user/listing/proof_of_income/123-a.png");
  });
  it("decodes encoded names and drops query strings", () => {
    expect(proofPathFromUrl(base + "u/l/k/1-Report%202.png?x=1")).toBe("u/l/k/1-Report 2.png");
  });
  it("ignores links that are not proof files", () => {
    expect(proofPathFromUrl("https://example.com/cover.png")).toBeNull();
    expect(proofPathFromUrl(base.replace("listing-proofs", "other-bucket") + "a.png")).toBeNull();
  });
});
