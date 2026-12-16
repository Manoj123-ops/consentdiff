import { describe, expect, it } from "vitest";
import { ConsentDiffValidationError } from "@consentdiff/core";
import {
  SNAPSHOT_SCHEMA_VERSION,
  computeSnapshotId,
  createSnapshot,
  getSnapshotJsonSchema,
  normalizeSnapshot,
  parseSnapshot,
  serializeSnapshot
} from "./index.js";

function makeBaseInput() {
  return {
    version: SNAPSHOT_SCHEMA_VERSION,
    snapshotId: "pending",
    timestamp: "2026-12-16T08:00:00.000Z",
    application: {
      url: "https://example.com",
      commit: "abc123"
    },
    browser: {
      engine: "chromium" as const,
      version: "131.0.0.0"
    },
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
      consentOrigin: "simulated-test-action" as const,
      transitions: []
    },
    redaction: {
      enabled: true,
      redactedQueryParamsCount: 1,
      redactedHeadersCount: 0,
      sensitiveValuesFingerprinted: true
    },
    observations: {
      domains: [
        {
          domain: "analytics.example.net",
          registrableDomain: "example.net",
          thirdParty: true,
          requestCount: 1,
          scriptCount: 0,
          cookieCount: 0
        },
        {
          domain: "example.com",
          registrableDomain: "example.com",
          thirdParty: false,
          requestCount: 1,
          scriptCount: 1,
          cookieCount: 1
        }
      ],
      requests: [
        {
          url: "https://analytics.example.net/collect?token=[REDACTED]",
          hostname: "analytics.example.net",
          registrableDomain: "example.net",
          method: "POST",
          resourceType: "fetch",
          thirdParty: true,
          timingPhase: "before-consent" as const,
          relativeTimeMs: 245,
          statusCode: 204,
          redirectChain: []
        }
      ],
      cookies: [
        {
          name: "visitor_id",
          domain: ".example.com",
          path: "/",
          action: "created" as const,
          expires: "2027-12-16T08:00:00.000Z",
          secure: true,
          httpOnly: false,
          sameSite: "Lax" as const,
          timingPhase: "before-consent" as const,
          valueFingerprint: {
            sha256Prefix: "a1b2c3d4e5f60708",
            length: 24
          }
        }
      ],
      storage: [
        {
          storageType: "localStorage" as const,
          key: "pref_theme",
          operation: "set" as const,
          timingPhase: "before-consent" as const,
          relativeTimeMs: 120
        }
      ],
      scripts: [
        {
          url: "https://example.com/app.js",
          origin: "https://example.com",
          external: false,
          loadOrder: 0,
          timingPhase: "before-consent" as const
        }
      ]
    }
  };
}

describe("@consentdiff/snapshot-schema", () => {
  it("creates a valid snapshot with deterministic snapshotId", () => {
    const snap1 = createSnapshot(makeBaseInput());
    const input2 = makeBaseInput();
    input2.timestamp = "2026-12-16T09:30:00.000Z";
    input2.observations.requests[0]!.relativeTimeMs = 999;
    input2.observations.domains.reverse();

    const snap2 = createSnapshot(input2);

    expect(snap1.snapshotId).toMatch(/^snap_[a-f0-9]{16}$/);
    expect(snap1.snapshotId).toBe(snap2.snapshotId);
    expect(computeSnapshotId(snap1)).toBe(snap1.snapshotId);
  });

  it("normalizes volatile timing fields and sorts arrays", () => {
    const snap = createSnapshot(makeBaseInput());
    const normalized = normalizeSnapshot(snap);

    expect(normalized.observations.domains[0]!.domain).toBe(
      "analytics.example.net"
    );
    expect(normalized.observations.requests[0]!.relativeTimeMs).toBeUndefined();
    expect(normalized.observations.storage[0]!.relativeTimeMs).toBeUndefined();
  });

  it("serializes and parses snapshots safely", () => {
    const snap = createSnapshot(makeBaseInput());
    const json = serializeSnapshot(snap);
    const parsed = parseSnapshot(JSON.parse(json));
    expect(parsed.snapshotId).toBe(snap.snapshotId);
  });

  it("rejects invalid snapshots with ConsentDiffValidationError", () => {
    expect(() =>
      parseSnapshot({
        version: "1.0",
        application: { url: "not-a-url" }
      })
    ).toThrow(ConsentDiffValidationError);
  });

  it("exports a JSON Schema representation", () => {
    const jsonSchema = getSnapshotJsonSchema();
    expect(jsonSchema).toHaveProperty("$schema");
    expect(jsonSchema).toHaveProperty("definitions.ConsentDiffPrivacySnapshot");
  });
});
