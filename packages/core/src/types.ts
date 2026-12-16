export const SEVERITIES = [
  "critical",
  "high",
  "medium",
  "low",
  "informational"
] as const;

export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  informational: 1
};

export function meetsSeverityThreshold(
  severity: Severity,
  threshold: Severity
): boolean {
  return SEVERITY_RANK[severity] >= SEVERITY_RANK[threshold];
}

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export type BrowserEngineType = "chromium";

export type ConsentOrigin = "simulated-test-action" | "actual-user-consent";

export type ConsentAction =
  | {
      type: "click";
      selector: string;
      timeoutMs?: number;
    }
  | {
      type: "navigate";
      url: string;
      waitUntil?: "load" | "domcontentloaded" | "networkidle";
    }
  | {
      type: "wait-for-selector";
      selector: string;
      timeoutMs?: number;
    }
  | {
      type: "wait-for-duration";
      durationMs: number;
    }
  | {
      type: "predefined-interaction";
      name: string;
      params?: Record<string, string | number | boolean>;
    };

export interface ConsentScenarioConfig {
  name: string;
  description?: string;
  /**
   * Explicitly records that ConsentDiff test runs simulate consent via configured
   * actions rather than representing real end-user legal consent.
   */
  consentOrigin?: ConsentOrigin;
  actions: ConsentAction[];
  waitAfterActionsMs?: number;
}

export const EXIT_CODES = {
  SUCCESS: 0,
  REGRESSION_DETECTED: 1,
  CONFIG_ERROR: 2,
  RUNTIME_ERROR: 3
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];
