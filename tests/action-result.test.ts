import { describe, it, expect } from "vitest";
import { isActionError, unwrapAction } from "@/lib/action-result";

describe("action-result", () => {
  it("passes normal results through", () => {
    expect(unwrapAction("https://x")).toBe("https://x");
    expect(unwrapAction(undefined)).toBeUndefined();
  });
  it("turns an action error into a readable Error", () => {
    const r = { actionError: "Enter the first and last month checked." };
    expect(isActionError(r)).toBe(true);
    expect(() => unwrapAction(r)).toThrow("Enter the first and last month checked.");
  });
});
