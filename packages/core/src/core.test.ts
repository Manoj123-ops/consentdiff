import { describe, expect, it } from "vitest";
import {
  ConsentDiffConfigError,
  ConsentDiffSecurityError,
  DEFAULT_CONSENT_SCENARIOS,
  extractHostname,
  extractRegistrableDomain,
  fingerprintValue,
  isThirdPartyDomain,
  meetsSeverityThreshold,
  redactHeaders,
  redactUrl,
  resolveScenarios,
  validateConfig,
  validateTargetUrl
} from "./index.js";

describe("@consentdiff/core", () => {
  describe("severity helpers", () => {
    it("compares severities against threshold", () => {
      expect(meetsSeverityThreshold("critical", "high")).toBe(true);
      expect(meetsSeverityThreshold("high", "high")).toBe(true);
      expect(meetsSeverityThreshold("medium", "high")).toBe(false);
      expect(meetsSeverityThreshold("informational", "low")).toBe(false);
    });
  });

  describe("redaction", () => {
    it("redacts sensitive query parameters and embedded credentials", () => {
      const result = redactUrl(
        "https://user:secretpass@api.example.com/collect?token=abc123&email=a@b.com&page=home"
      );
      expect(result.redactedUrl).not.toContain("abc123");
      expect(result.redactedUrl).not.toContain("a@b.com");
      expect(result.redactedUrl).not.toContain("secretpass");
      expect(result.redactedUrl).toContain("page=home");
      expect(result.redactedParams).toEqual(["email", "token"]);
    });

    it("redacts sensitive headers case-insensitively", () => {
      const result = redactHeaders({
        Authorization: "Bearer super-secret",
        Cookie: "session=xyz",
        "Content-Type": "application/json"
      });
      expect(result.safeHeaders["authorization"]).toBe("[REDACTED]");
      expect(result.safeHeaders["cookie"]).toBe("[REDACTED]");
      expect(result.safeHeaders["content-type"]).toBe("application/json");
      expect(result.redactedHeaderNames).toEqual(["authorization", "cookie"]);
    });

    it("fingerprints values without storing raw content", () => {
      const fp1 = fingerprintValue("secret-cookie-value");
      const fp2 = fingerprintValue("secret-cookie-value");
      const fp3 = fingerprintValue("different-value");

      expect(fp1.sha256Prefix).toBe(fp2.sha256Prefix);
      expect(fp1.sha256Prefix).not.toBe(fp3.sha256Prefix);
      expect(fp1.sha256Prefix).toHaveLength(16);
      expect(fp1.length).toBe(19);
    });
  });

  describe("URL & domain classification & SSRF protection", () => {
    it("extracts registrable domains and detects third-party requests", () => {
      expect(extractHostname("https://cdn.example.com/app.js")).toBe(
        "cdn.example.com"
      );
      expect(extractRegistrableDomain("sub.cdn.example.co.uk")).toBe(
        "example.co.uk"
      );
      expect(
        isThirdPartyDomain(
          "https://app.example.com",
          "https://api.example.com/v1"
        )
      ).toBe(false);
      expect(
        isThirdPartyDomain(
          "https://app.example.com",
          "https://tracker.thirdparty.net/pixel"
        )
      ).toBe(true);
    });

    it("blocks cloud metadata endpoints and non-http protocols", () => {
      expect(() =>
        validateTargetUrl("http://169.254.169.254/latest/meta-data/")
      ).toThrow(ConsentDiffSecurityError);

      expect(() =>
        validateTargetUrl("http://metadata.google.internal/computeMetadata/v1/")
      ).toThrow(ConsentDiffSecurityError);

      expect(() => validateTargetUrl("file:///etc/passwd")).toThrow(
        ConsentDiffSecurityError
      );
    });

    it("enforces localhost and private network policies", () => {
      expect(
        validateTargetUrl("http://localhost:3000", { allowLocalhost: true })
          .isLocalhost
      ).toBe(true);

      expect(() =>
        validateTargetUrl("http://localhost:3000", { allowLocalhost: false })
      ).toThrow(ConsentDiffSecurityError);

      expect(() =>
        validateTargetUrl("http://10.0.0.5:8080", {
          allowPrivateNetworks: false
        })
      ).toThrow(ConsentDiffSecurityError);

      expect(
        validateTargetUrl("http://10.0.0.5:8080", {
          allowPrivateNetworks: true
        }).valid
      ).toBe(true);
    });
  });

  describe("scenarios and config validation", () => {
    it("provides default scenarios and filters by name", () => {
      expect(DEFAULT_CONSENT_SCENARIOS.length).toBe(5);
      const filtered = resolveScenarios(undefined, ["no-consent", "full-consent"]);
      expect(filtered.map((s) => s.name)).toEqual([
        "no-consent",
        "full-consent"
      ]);
    });

    it("validates minimal config with defaults", () => {
      const resolved = validateConfig({
        target: "http://localhost:3000"
      });
      expect(resolved.browser.engine).toBe("chromium");
      expect(resolved.browser.headless).toBe(true);
      expect(resolved.capture.captureRequestBodies).toBe(false);
      expect(resolved.privacy.redactSensitiveData).toBe(true);
      expect(resolved.rules.failOn).toBe("high");
      expect(resolved.scenarios.length).toBeGreaterThanOrEqual(1);
    });

    it("rejects invalid config with helpful issues", () => {
      expect(() =>
        validateConfig({
          target: "not-a-url",
          rules: { failOn: "invalid-severity" }
        })
      ).toThrow(ConsentDiffConfigError);
    });

    it("requires explicit target authorization when disabled", () => {
      expect(() =>
        validateConfig({
          target: "http://localhost:3000",
          privacy: { authorizedTarget: false }
        })
      ).toThrow(ConsentDiffConfigError);
    });
  });
});
