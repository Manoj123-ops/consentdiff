import { describe, expect, it } from "vitest";
import {
  SNAPSHOT_SCHEMA_VERSION,
  createSnapshot,
  type PrivacySnapshotInput
} from "@consentdiff/snapshot-schema";
import { diffSnapshots } from "./index.js";

function makeSnapshot(
  overrides: Partial<PrivacySnapshotInput["observations"]> = {}
) {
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
      ...overrides
    }
  });
}

describe("@consentdiff/diff-engine", () => {
  it("reports no changes for semantically identical snapshots", () => {
    const base = makeSnapshot({
      domains: [
        {
          domain: "example.com",
          registrableDomain: "example.com",
          thirdParty: false,
          requestCount: 1,
          scriptCount: 0,
          cookieCount: 0
        }
      ],
      requests: [
        {
          url: "https://example.com/",
          hostname: "example.com",
          registrableDomain: "example.com",
          method: "GET",
          resourceType: "document",
          thirdParty: false,
          timingPhase: "before-consent",
          relativeTimeMs: 12,
          redirectChain: []
        }
      ]
    });

    const curr = makeSnapshot({
      domains: base.observations.domains,
      requests: [
        {
          ...base.observations.requests[0]!,
          relativeTimeMs: 999
        }
      ]
    });

    const diff = diffSnapshots(base, curr);
    expect(diff.hasChanges).toBe(false);
    expect(diff.consentRegressions).toHaveLength(0);
  });

  it("detects new external domains, cookies before consent, storage writes, and scripts", () => {
    const base = makeSnapshot();
    const curr = makeSnapshot({
      domains: [
        {
          domain: "analytics.example.net",
          registrableDomain: "example.net",
          thirdParty: true,
          requestCount: 1,
          scriptCount: 1,
          cookieCount: 0
        }
      ],
      requests: [
        {
          url: "https://analytics.example.net/collect",
          hostname: "analytics.example.net",
          registrableDomain: "example.net",
          method: "POST",
          resourceType: "fetch",
          thirdParty: true,
          timingPhase: "before-consent",
          redirectChain: []
        }
      ],
      cookies: [
        {
          name: "visitor_id",
          domain: ".example.com",
          path: "/",
          action: "created",
          expires: "2027-12-16T08:00:00.000Z",
          secure: false,
          httpOnly: false,
          sameSite: "Lax",
          timingPhase: "before-consent"
        }
      ],
      storage: [
        {
          storageType: "localStorage",
          key: "trk_uid",
          operation: "set",
          timingPhase: "before-consent"
        }
      ],
      scripts: [
        {
          url: "https://analytics.example.net/sdk.js",
          origin: "https://analytics.example.net",
          external: true,
          loadOrder: 0,
          timingPhase: "before-consent"
        }
      ]
    });

    const diff = diffSnapshots(base, curr);
    expect(diff.hasChanges).toBe(true);
    expect(diff.network.newExternalDomains).toHaveLength(1);
    expect(diff.network.requestsBeforeConsent).toHaveLength(1);
    expect(diff.cookies.cookiesBeforeConsent).toHaveLength(1);
    expect(diff.storage.writesBeforeConsent).toHaveLength(1);
    expect(diff.scripts.newExternalScripts).toHaveLength(1);
    expect(diff.consentRegressions).toHaveLength(4);
  });

  it("detects cookie security attribute downgrades", () => {
    const base = makeSnapshot({
      cookies: [
        {
          name: "auth_state",
          domain: "example.com",
          path: "/",
          action: "created",
          expires: "session",
          secure: true,
          httpOnly: true,
          sameSite: "Strict",
          timingPhase: "before-consent"
        }
      ]
    });
    const curr = makeSnapshot({
      cookies: [
        {
          name: "auth_state",
          domain: "example.com",
          path: "/",
          action: "created",
          expires: "session",
          secure: false,
          httpOnly: true,
          sameSite: "Lax",
          timingPhase: "before-consent"
        }
      ]
    });

    const diff = diffSnapshots(base, curr);
    expect(diff.cookies.attributeChanges).toHaveLength(2);
    expect(diff.cookies.attributeChanges.map((c) => c.field)).toEqual([
      "secure",
      "sameSite"
    ]);
  });
});
