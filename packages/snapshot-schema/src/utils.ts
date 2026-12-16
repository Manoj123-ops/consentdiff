import { createHash } from "node:crypto";
import { ConsentDiffValidationError } from "@consentdiff/core";
import { zodToJsonSchema } from "zod-to-json-schema";
import {
  PrivacySnapshotSchema,
  type PrivacySnapshot,
  type PrivacySnapshotInput
} from "./schema.js";

/**
 * Strips volatile timing/timestamp fields and sorts all observation arrays
 * deterministically so semantic comparisons do not produce false positives.
 */
export function normalizeSnapshot(snapshot: PrivacySnapshot): PrivacySnapshot {
  const sortedDomains = [...snapshot.observations.domains].sort((a, b) =>
    a.domain.localeCompare(b.domain)
  );

  const sortedRequests = [...snapshot.observations.requests]
    .map((req) => ({
      ...req,
      relativeTimeMs: undefined
    }))
    .sort((a, b) => {
      return (
        a.timingPhase.localeCompare(b.timingPhase) ||
        a.method.localeCompare(b.method) ||
        a.url.localeCompare(b.url) ||
        a.resourceType.localeCompare(b.resourceType)
      );
    });

  const sortedCookies = [...snapshot.observations.cookies].sort((a, b) => {
    return (
      a.timingPhase.localeCompare(b.timingPhase) ||
      a.domain.localeCompare(b.domain) ||
      a.name.localeCompare(b.name) ||
      a.path.localeCompare(b.path) ||
      a.action.localeCompare(b.action)
    );
  });

  const sortedStorage = [...snapshot.observations.storage]
    .map((entry) => ({
      ...entry,
      relativeTimeMs: undefined
    }))
    .sort((a, b) => {
      return (
        a.timingPhase.localeCompare(b.timingPhase) ||
        a.storageType.localeCompare(b.storageType) ||
        a.key.localeCompare(b.key) ||
        a.operation.localeCompare(b.operation)
      );
    });

  const sortedScripts = [...snapshot.observations.scripts].sort((a, b) => {
    return (
      a.timingPhase.localeCompare(b.timingPhase) ||
      a.origin.localeCompare(b.origin) ||
      a.url.localeCompare(b.url) ||
      a.loadOrder - b.loadOrder
    );
  });

  const normalizedTransitions = snapshot.scenario.transitions.map((t) => ({
    ...t,
    timestamp: undefined,
    relativeTimeMs: 0
  }));

  return {
    ...snapshot,
    scenario: {
      ...snapshot.scenario,
      transitions: normalizedTransitions
    },
    observations: {
      domains: sortedDomains,
      requests: sortedRequests,
      cookies: sortedCookies,
      storage: sortedStorage,
      scripts: sortedScripts
    }
  };
}

/**
 * Computes a deterministic content-based snapshot ID from normalized
 * application, scenario, and observation data.
 */
export function computeSnapshotId(snapshot: PrivacySnapshot): string {
  const normalized = normalizeSnapshot(snapshot);
  const payload = JSON.stringify({
    version: normalized.version,
    applicationUrl: normalized.application.url,
    scenario: normalized.scenario.name,
    observations: normalized.observations
  });

  const digest = createHash("sha256").update(payload, "utf8").digest("hex");
  return `snap_${digest.slice(0, 16)}`;
}

export function parseSnapshot(raw: unknown): PrivacySnapshot {
  const result = PrivacySnapshotSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `${path}: ${issue.message}`;
    });
    throw new ConsentDiffValidationError(
      `Invalid privacy snapshot:\n  - ${issues.join("\n  - ")}`,
      issues
    );
  }
  return result.data;
}

export function safeParseSnapshot(raw: unknown) {
  return PrivacySnapshotSchema.safeParse(raw);
}

export function createSnapshot(input: PrivacySnapshotInput): PrivacySnapshot {
  const parsed = parseSnapshot({
    ...input,
    snapshotId: input.snapshotId || "pending"
  });
  return {
    ...parsed,
    snapshotId:
      input.snapshotId && input.snapshotId !== "pending"
        ? input.snapshotId
        : computeSnapshotId(parsed)
  };
}

export function serializeSnapshot(
  snapshot: PrivacySnapshot,
  pretty = true
): string {
  const validated = parseSnapshot(snapshot);
  return JSON.stringify(validated, null, pretty ? 2 : 0);
}

export function getSnapshotJsonSchema(): Record<string, unknown> {
  return zodToJsonSchema(PrivacySnapshotSchema, {
    name: "ConsentDiffPrivacySnapshot",
    $refStrategy: "none"
  }) as Record<string, unknown>;
}
