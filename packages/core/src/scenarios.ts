import type { ConsentScenarioConfig } from "./types.js";

export const DEFAULT_CONSENT_SCENARIOS: readonly ConsentScenarioConfig[] = [
  {
    name: "no-consent",
    description: "Initial page load with no consent interactions performed.",
    consentOrigin: "simulated-test-action",
    actions: [],
    waitAfterActionsMs: 1000
  },
  {
    name: "necessary-only",
    description: "Only strictly necessary cookies/storage enabled.",
    consentOrigin: "simulated-test-action",
    actions: [],
    waitAfterActionsMs: 1000
  },
  {
    name: "analytics-consent",
    description: "Analytics consent enabled via configured test interaction.",
    consentOrigin: "simulated-test-action",
    actions: [],
    waitAfterActionsMs: 1500
  },
  {
    name: "marketing-consent",
    description: "Marketing/advertising consent enabled via configured test interaction.",
    consentOrigin: "simulated-test-action",
    actions: [],
    waitAfterActionsMs: 1500
  },
  {
    name: "full-consent",
    description: "All consent categories accepted via configured test interaction.",
    consentOrigin: "simulated-test-action",
    actions: [],
    waitAfterActionsMs: 1500
  }
] as const;

export function resolveScenarios(
  configured?: ConsentScenarioConfig[],
  filterNames?: string[]
): ConsentScenarioConfig[] {
  const base: ConsentScenarioConfig[] =
    configured && configured.length > 0
      ? configured.map((s) => ({
          ...s,
          consentOrigin: s.consentOrigin ?? "simulated-test-action"
        }))
      : DEFAULT_CONSENT_SCENARIOS.map((s) => ({ ...s, actions: [...s.actions] }));

  if (!filterNames || filterNames.length === 0) {
    return base;
  }

  const wanted = new Set(filterNames);
  return base.filter((scenario) => wanted.has(scenario.name));
}
