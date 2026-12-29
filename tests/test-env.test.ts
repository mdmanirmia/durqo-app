import { describe, expect, it } from "vitest";
import { isTestEnv, redirectForTest } from "../src/lib/test-env";

describe("test environment safety", () => {
  const mail = { to: ["buyer@example.com", "x@example.com"], subject: "Your offer", html: "<p>hi</p>" };
  it("changes nothing on the live site", () => {
    expect(isTestEnv({})).toBe(false);
    expect(redirectForTest(mail, {})).toEqual(mail);
  });
  it("sends every test email only to the owner, marked [TEST]", () => {
    const env = { DURQO_ENV: "test", TEST_EMAIL_TO: "owner@example.com" };
    const r = redirectForTest(mail, env);
    expect(r.to).toBe("owner@example.com");
    expect(r.subject).toBe("[TEST] Your offer");
    expect(r.html).toContain("buyer@example.com, x@example.com");
  });
  it("falls back to support@durqo.com, never the real recipient", () => {
    expect(redirectForTest({ to: "real@user.com", subject: "s", html: "" }, { DURQO_ENV: "test" }).to).toBe("support@durqo.com");
  });
});
