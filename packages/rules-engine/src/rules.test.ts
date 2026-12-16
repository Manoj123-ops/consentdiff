import { describe, expect, it } from "vitest";
import { diffSnapshots } from "@consentdiff/diff-engine";
import { createSnapshot, SNAPSHOT_SCHEMA_VERSION } from "@consentdiff/snapshot-schema";
import { BUILTIN_RULES, evaluateRules } from "./index.js";

function makeSnap(obs: Record<string, unknown> = {}) {
  return createSnapshot({
    version: SNAPSHOT_SCHEMA_VERSION,
    snapshotId: "pending",
    timestamp: "2026-12-16T08:00:00.000Z",
    application: { url: "https://example.com" },
    browser: { engine: "chromium", version: "131.0.0.0" },
    scanConfig: {
      network: true,
      cookies: true,
      localStorage: true,
      sessionStorage: true,
      scripts: true,
      redactSensitiveData: true
    },
    scenario: {
      name: "no-consent",
      consentOrigin: "simulated-test-action",
      transitions: []
    },
    redaction: {
      enabled: true,
      redactedQueryParamsCount: 0,
      redactedHeadersCount: 0,
      sensitiveValuesFingerprinted: true
    },
    observations: {
      domains: [],
      requests: [],
      cookies: [],
      storage: [],
      scripts: [],
      ...obs
    }
  });
}

describe("@consentdiff/rules-engine", () => {
  it("evaluates built-in rules and enforces failOn threshold", () => {
    expect(BUILTIN_RULES.length).toBeGreaterThanOrEqual(9);
    const base = makeSnap();
    const curr = makeSnap({
      domains: [
        {
          domain: "tracker.example.net",
          registrableDomain: "example.net",
          thirdParty: true,
          requestCount: 1,
          scriptCount: 0,
          cookieCount: 0
        }
      ],
      requests: [
        {
          url: "https://tracker.example.net/pixel",
          hostname: "tracker.example.net",
          registrableDomain: "example.net",
          method: "GET",
          resourceType: "image",
          thirdParty: true,
          timingPhase: "before-consent",
          redirectChain: []
        }
      ]
    });

    const diff = diffSnapshots(base, curr);
    const result = evaluateRules(diff, { failOn: "high" });

    expect(result.findings.some((f) => f.ruleId === "CD001")).toBe(true);
    expect(result.findings.some((f) => f.ruleId === "CD002")).toBe(true);
    expect(result.summary.exceedsThreshold).toBe(true);
  });

  it("respects allowlist and disabledRules", () => {
    const base = makeSnap();
    const curr = makeSnap({
      domains: [
        {
          domain: "cdn.example.net",
          registrableDomain: "example.net",
          thirdParty: true,
          requestCount: 1,
          scriptCount: 0,
          cookieCount: 0
        }
      ]
    });

    const diff = diffSnapshots(base, curr);
    const allowlisted = evaluateRules(diff, {
      allowlist: ["cdn.example.net"]
    });
    expect(allowlisted.findings).toHaveLength(0);

    const disabled = evaluateRules(diff, {
      disabledRules: ["CD001"]
    });
    expect(disabled.findings).toHaveLength(0);
  });
});
