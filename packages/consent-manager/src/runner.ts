import { BrowserSession } from "@consentdiff/browser-engine";
import {
  ConsentDiffError,
  type ConsentAction,
  type ConsentScenarioConfig,
  type ResolvedConsentDiffConfig,
  resolveScenarios,
  validateTargetUrl
} from "@consentdiff/core";
import {
  SNAPSHOT_SCHEMA_VERSION,
  createSnapshot,
  type ConsentTransition,
  type PrivacySnapshot
} from "@consentdiff/snapshot-schema";
import type { Page } from "playwright";

export type PredefinedInteractionHandler = (
  page: Page,
  params?: Record<string, string | number | boolean>
) => Promise<void>;

export interface RunScenarioOptions {
  commit?: string;
  version?: string;
  predefinedInteractions?: Record<string, PredefinedInteractionHandler>;
}

async function executeAction(
  page: Page,
  action: ConsentAction,
  config: ResolvedConsentDiffConfig,
  predefinedInteractions?: Record<string, PredefinedInteractionHandler>
): Promise<void> {
  switch (action.type) {
    case "click": {
      await page.click(action.selector, {
        timeout: action.timeoutMs ?? config.browser.timeoutMs
      });
      break;
    }
    case "navigate": {
      validateTargetUrl(action.url, {
        allowLocalhost: config.privacy.allowLocalhost,
        allowPrivateNetworks: config.privacy.allowPrivateNetworks
      });
      await page.goto(action.url, {
        waitUntil: action.waitUntil ?? "domcontentloaded",
        timeout: config.browser.timeoutMs
      });
      break;
    }
    case "wait-for-selector": {
      await page.waitForSelector(action.selector, {
        timeout: action.timeoutMs ?? config.browser.timeoutMs
      });
      break;
    }
    case "wait-for-duration": {
      await page.waitForTimeout(action.durationMs);
      break;
    }
    case "predefined-interaction": {
      const handler = predefinedInteractions?.[action.name];
      if (!handler) {
        throw new ConsentDiffError(
          `Unknown predefined interaction "${action.name}".`,
          "UNKNOWN_INTERACTION"
        );
      }
      await handler(page, action.params);
      break;
    }
  }
}

export async function runScenario(
  config: ResolvedConsentDiffConfig,
  scenario: ConsentScenarioConfig,
  options: RunScenarioOptions = {}
): Promise<PrivacySnapshot> {
  const session = new BrowserSession(config);
  const startMs = Date.now();
  const transitions: ConsentTransition[] = [];

  try {
    session.setTimingPhase("before-consent");
    await session.start();
    const page = session.getPage();

    if (scenario.actions.length > 0) {
      session.setTimingPhase("during-consent");
      let previousState = "before-consent";

      for (const action of scenario.actions) {
        const now = Date.now();
        transitions.push({
          fromState: previousState,
          toState: scenario.name,
          actionType: action.type,
          relativeTimeMs: Math.max(0, now - startMs),
          timestamp: new Date(now).toISOString()
        });

        await executeAction(
          page,
          action,
          config,
          options.predefinedInteractions
        );
        await session.syncCookies();
        previousState = scenario.name;
      }

      session.setTimingPhase("after-consent");
    }

    if (scenario.waitAfterActionsMs && scenario.waitAfterActionsMs > 0) {
      await page.waitForTimeout(scenario.waitAfterActionsMs);
    }
    await page.waitForLoadState("networkidle").catch(() => undefined);

    const captured = await session.closeAndCollect();

    return createSnapshot({
      version: SNAPSHOT_SCHEMA_VERSION,
      snapshotId: "pending",
      timestamp: new Date().toISOString(),
      application: {
        url: config.target,
        version: options.version,
        commit: options.commit
      },
      browser: {
        engine: config.browser.engine,
        version: captured.browserVersion
      },
      scanConfig: {
        network: config.capture.network,
        cookies: config.capture.cookies,
        localStorage: config.capture.localStorage,
        sessionStorage: config.capture.sessionStorage,
        scripts: config.capture.scripts,
        redactSensitiveData: config.privacy.redactSensitiveData
      },
      scenario: {
        name: scenario.name,
        description: scenario.description,
        consentOrigin: scenario.consentOrigin ?? "simulated-test-action",
        transitions
      },
      redaction: captured.redaction,
      observations: {
        domains: captured.domains,
        requests: captured.requests,
        cookies: captured.cookies,
        storage: captured.storage,
        scripts: captured.scripts
      }
    });
  } catch (error) {
    await session.closeAndCollect().catch(() => undefined);
    throw error;
  }
}

export interface RunAllScenariosOptions extends RunScenarioOptions {
  scenarioNames?: string[];
}

export async function runAllScenarios(
  config: ResolvedConsentDiffConfig,
  options: RunAllScenariosOptions = {}
): Promise<PrivacySnapshot[]> {
  const scenarios = resolveScenarios(config.scenarios, options.scenarioNames);
  const snapshots: PrivacySnapshot[] = [];

  for (const scenario of scenarios) {
    const snapshot = await runScenario(config, scenario, options);
    snapshots.push(snapshot);
  }

  return snapshots;
}
