import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runScenario } from "@consentdiff/consent-manager";
import { validateConfig } from "@consentdiff/core";
import { diffSnapshots } from "@consentdiff/diff-engine";
import { createReport, formatHtmlReport } from "@consentdiff/reporters";
import { evaluateRules } from "@consentdiff/rules-engine";
import { startFixtureServers, type FixtureServerCluster } from "../fixtures/sites.js";

describe("ConsentDiff E2E Privacy Regression Suite", () => {
  let cluster: FixtureServerCluster;

  beforeAll(async () => {
    cluster = await startFixtureServers();
  });

  afterAll(async () => {
    await cluster.close();
  });

  it("Fixture 1 (no-tracking): captures clean baseline with zero third-party domains", async () => {
    const config = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/no-tracking`
    });
    const snap = await runScenario(config, config.scenarios[0]!);
    expect(snap.observations.domains.every((d) => !d.thirdParty)).toBe(true);
    expect(snap.observations.cookies).toHaveLength(0);
    expect(snap.observations.storage).toHaveLength(0);
  }, 30000);

  it("Fixture 2 & 6 (analytics-after-consent / proper-consent-banner): gates tracking until consent click", async () => {
    const config = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/proper-consent-banner`,
      scenarios: [
        { name: "no-consent", actions: [], waitAfterActionsMs: 300 },
        {
          name: "analytics-consent",
          actions: [{ type: "click", selector: "#accept-analytics" }],
          waitAfterActionsMs: 500
        }
      ]
    });

    const noConsentSnap = await runScenario(config, config.scenarios[0]!);
    expect(noConsentSnap.observations.domains.some((d) => d.thirdParty)).toBe(false);
    expect(noConsentSnap.observations.cookies).toHaveLength(0);

    const analyticsSnap = await runScenario(config, config.scenarios[1]!);
    expect(analyticsSnap.scenario.transitions).toHaveLength(1);
    expect(
      analyticsSnap.observations.requests.some(
        (r) => r.thirdParty && r.timingPhase !== "before-consent"
      )
    ).toBe(true);
    expect(
      analyticsSnap.observations.cookies.some(
        (c) => c.name === "analytics_consent" && c.timingPhase !== "before-consent"
      )
    ).toBe(true);
  }, 30000);

  it("Fixture 3 (new-external-domain): flags CD001, CD002, CD006 regressions against clean baseline", async () => {
    const baseConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/no-tracking`
    });
    const baseline = await runScenario(baseConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 200
    });

    const currConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/new-external-domain`
    });
    const current = await runScenario(currConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 300
    });

    const diff = diffSnapshots(baseline, current);
    const rules = evaluateRules(diff, { failOn: "high" });
    const report = createReport(diff, rules);
    const html = formatHtmlReport(report);

    expect(diff.network.newExternalDomains.length).toBeGreaterThanOrEqual(1);
    expect(rules.findings.some((f) => f.ruleId === "CD001")).toBe(true);
    expect(rules.findings.some((f) => f.ruleId === "CD002")).toBe(true);
    expect(rules.findings.some((f) => f.ruleId === "CD006")).toBe(true);
    expect(rules.summary.exceedsThreshold).toBe(true);
    expect(html).toContain("ConsentDiff Privacy Regression Report");
  }, 30000);

  it("Fixture 4 (cookies-before-consent): flags CD003 and fingerprints cookie value", async () => {
    const baseConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/no-tracking`
    });
    const baseline = await runScenario(baseConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 200
    });

    const currConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/cookies-before-consent`
    });
    const current = await runScenario(currConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 200
    });

    expect(JSON.stringify(current)).not.toContain("secret-visitor-42");

    const diff = diffSnapshots(baseline, current);
    const rules = evaluateRules(diff, { failOn: "high" });
    expect(rules.findings.some((f) => f.ruleId === "CD003")).toBe(true);
    expect(rules.summary.exceedsThreshold).toBe(true);
  }, 30000);

  it("Fixture 5 (localstorage-before-consent): flags CD004 and fingerprints storage value", async () => {
    const baseConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/no-tracking`
    });
    const baseline = await runScenario(baseConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 200
    });

    const currConfig = validateConfig({
      target: `${cluster.firstPartyBaseUrl}/localstorage-before-consent`
    });
    const current = await runScenario(currConfig, {
      name: "no-consent",
      actions: [],
      waitAfterActionsMs: 200
    });

    expect(JSON.stringify(current)).not.toContain("secret-uid-777");

    const diff = diffSnapshots(baseline, current);
    const rules = evaluateRules(diff, { failOn: "high" });
    expect(rules.findings.some((f) => f.ruleId === "CD004")).toBe(true);
    expect(rules.summary.exceedsThreshold).toBe(true);
  }, 30000);
});
