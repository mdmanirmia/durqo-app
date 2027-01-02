import { describe, expect, it } from "vitest";
import { TOKEN_PROVIDERS } from "@/lib/integrations/token-income";

describe("token income connections (1 Jan 2027)", () => {
  it("accepts a Paddle API key and refuses other keys", () => {
    expect(TOKEN_PROVIDERS.paddle.pattern.test("pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz")).toBe(true);
    expect(TOKEN_PROVIDERS.paddle.pattern.test("sk_live_123")).toBe(false);
  });
  it("accepts a Lemon Squeezy JWT-style key", () => {
    expect(TOKEN_PROVIDERS.lemonsqueezy.pattern.test("eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIxIn0.abc-DEF_123")).toBe(true);
    expect(TOKEN_PROVIDERS.lemonsqueezy.pattern.test("not a key")).toBe(false);
  });
  it("refuses tokens with spaces", () => {
    expect(TOKEN_PROVIDERS.gumroad.pattern.test("abc def ghi jkl mno pqr stu")).toBe(false);
    expect(TOKEN_PROVIDERS.envato.pattern.test("abc def")).toBe(false);
  });
});
