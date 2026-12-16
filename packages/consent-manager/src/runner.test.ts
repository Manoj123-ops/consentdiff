import { describe, expect, it } from "vitest";
import { ConsentDiffSecurityError, validateConfig } from "@consentdiff/core";
import { runScenario } from "./index.js";

describe("@consentdiff/consent-manager", () => {
  it("validates target URL before launching browser", async () => {
    const config = validateConfig({ target: "http://localhost:3000" });
    config.target = "http://169.254.169.254/latest/meta-data/";
    await expect(
      runScenario(config, {
        name: "no-consent",
        actions: []
      })
    ).rejects.toThrow(ConsentDiffSecurityError);
  });
});
