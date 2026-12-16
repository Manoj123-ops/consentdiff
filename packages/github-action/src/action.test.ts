import { describe, expect, it } from "vitest";
import { parseActionInputs } from "./index.js";

describe("@consentdiff/github-action", () => {
  it("parses GitHub Action environment inputs", () => {
    const parsed = parseActionInputs({
      INPUT_URL: "http://localhost:3000",
      INPUT_BASELINE: "consentdiff-baseline.json",
      "INPUT_FAIL-ON": "medium",
      INPUT_SCENARIO: "no-consent"
    });
    expect(parsed.url).toBe("http://localhost:3000");
    expect(parsed.baselinePath).toBe("consentdiff-baseline.json");
    expect(parsed.failOn).toBe("medium");
  });

  it("throws on missing required inputs", () => {
    expect(() => parseActionInputs({})).toThrow(/url/);
  });
});
