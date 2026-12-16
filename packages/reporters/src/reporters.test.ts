import { describe, expect, it } from "vitest";
import { diffSnapshots } from "@consentdiff/diff-engine";
import { evaluateRules } from "@consentdiff/rules-engine";
import { createSnapshot, SNAPSHOT_SCHEMA_VERSION } from "@consentdiff/snapshot-schema";
import {
  createReport,
  formatHtmlReport,
  formatJsonReport,
  formatMarkdownReport,
  formatTerminalReport
} from "./index.js";

describe("@consentdiff/reporters", () => {
  it("generates terminal, json, markdown, and escaped html reports", () => {
    const base = createSnapshot({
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
      observations: { domains: [], requests: [], cookies: [], storage: [], scripts: [] }
    });

    const curr = createSnapshot({
      ...base,
      snapshotId: "pending",
      observations: {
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
            url: "https://tracker.example.net/p?x=<script>",
            hostname: "tracker.example.net",
            registrableDomain: "example.net",
            method: "GET",
            resourceType: "image",
            thirdParty: true,
            timingPhase: "before-consent",
            redirectChain: []
          }
        ],
        cookies: [],
        storage: [],
        scripts: []
      }
    });

    const diff = diffSnapshots(base, curr);
    const rules = evaluateRules(diff, { failOn: "high" });
    const report = createReport(diff, rules);

    expect(formatTerminalReport(report)).toContain("CONSENTDIFF REPORT");
    expect(JSON.parse(formatJsonReport(report)).rules.summary.total).toBe(2);
    expect(formatMarkdownReport(report)).toContain("ConsentDiff Privacy Regression Report");
    const html = formatHtmlReport(report);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});
