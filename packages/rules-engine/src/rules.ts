import {
  SEVERITY_RANK,
  meetsSeverityThreshold,
  type Confidence,
  type Severity
} from "@consentdiff/core";
import type { PrivacyDiffResult } from "@consentdiff/diff-engine";

export interface RuleFinding {
  ruleId: string;
  ruleName: string;
  title: string;
  description: string;
  severity: Severity;
  confidence: Confidence;
  evidence: string;
  affectedTarget: string;
  scenario: string;
  remediation: string;
}

export interface PrivacyRule {
  id: string;
  name: string;
  defaultSeverity: Severity;
  description: string;
  evaluate(diff: PrivacyDiffResult): RuleFinding[];
}

export interface RulesEvaluationOptions {
  allowlist?: string[];
  disabledRules?: string[];
  customRules?: PrivacyRule[];
  failOn?: Severity;
}

export interface RulesEvaluationResult {
  findings: RuleFinding[];
  summary: {
    total: number;
    bySeverity: Record<Severity, number>;
    exceedsThreshold: boolean;
    failOn: Severity;
  };
}

export const BUILTIN_RULES: readonly PrivacyRule[] = [
  {
    id: "CD001",
    name: "new-third-party-domain",
    defaultSeverity: "medium",
    description: "A previously unseen external domain was contacted.",
    evaluate(diff) {
      return diff.network.newExternalDomains.map((domain) => ({
        ruleId: "CD001",
        ruleName: "new-third-party-domain",
        title: `New external domain contacted: ${domain.domain}`,
        description:
          "A previously unseen third-party domain was contacted during the scan.",
        severity: "medium",
        confidence: "high",
        evidence: `${domain.requestCount} request(s) and ${domain.scriptCount} script(s) observed for ${domain.domain}`,
        affectedTarget: domain.domain,
        scenario: diff.scenario,
        remediation:
          "Verify that this third-party service is intentional, documented, and gated behind appropriate consent."
      }));
    }
  },
  {
    id: "CD002",
    name: "third-party-request-before-consent",
    defaultSeverity: "high",
    description:
      "An outgoing third-party network request was observed before consent.",
    evaluate(diff) {
      return diff.network.requestsBeforeConsent
        .filter((req) => req.thirdParty)
        .map((req) => ({
          ruleId: "CD002",
          ruleName: "third-party-request-before-consent",
          title: `Third-party request before consent: ${req.hostname}`,
          description:
            "A third-party network request was sent before any consent action occurred.",
          severity: "high",
          confidence: "high",
          evidence: `${req.method} ${req.url} (${req.resourceType})`,
          affectedTarget: req.hostname,
          scenario: diff.scenario,
          remediation:
            "Defer non-essential third-party requests until after user consent is granted."
        }));
    }
  },
  {
    id: "CD003",
    name: "cookie-created-before-consent",
    defaultSeverity: "high",
    description: "A new cookie was created before consent.",
    evaluate(diff) {
      return diff.cookies.cookiesBeforeConsent.map((cookie) => ({
        ruleId: "CD003",
        ruleName: "cookie-created-before-consent",
        title: `Cookie created before consent: ${cookie.name}`,
        description:
          "A new cookie was set prior to any consent interaction.",
        severity: "high",
        confidence: "high",
        evidence: `Cookie "${cookie.name}" on ${cookie.domain}${cookie.path} (expires: ${cookie.expires})`,
        affectedTarget: cookie.name,
        scenario: diff.scenario,
        remediation:
          "Ensure non-essential cookies are only written after explicit consent is recorded."
      }));
    }
  },
  {
    id: "CD004",
    name: "storage-write-before-consent",
    defaultSeverity: "high",
    description:
      "A new localStorage or sessionStorage key was written before consent.",
    evaluate(diff) {
      return diff.storage.writesBeforeConsent.map((entry) => ({
        ruleId: "CD004",
        ruleName: "storage-write-before-consent",
        title: `${entry.storageType} write before consent: ${entry.key}`,
        description: `A new ${entry.storageType} key was written prior to consent.`,
        severity: "high",
        confidence: "high",
        evidence: `${entry.storageType}.setItem("${entry.key}") during ${entry.timingPhase}`,
        affectedTarget: entry.key,
        scenario: diff.scenario,
        remediation:
          "Gate non-essential browser storage writes behind the application's consent state."
      }));
    }
  },
  {
    id: "CD005",
    name: "new-external-script",
    defaultSeverity: "medium",
    description: "A previously unseen external script was loaded.",
    evaluate(diff) {
      return diff.scripts.newExternalScripts
        .filter((s) => s.timingPhase !== "before-consent")
        .map((script) => ({
          ruleId: "CD005",
          ruleName: "new-external-script",
          title: `New external script loaded: ${script.origin}`,
          description:
            "A new third-party JavaScript resource was loaded compared to baseline.",
          severity: "medium",
          confidence: "high",
          evidence: `Script URL: ${script.url} (loadOrder: ${script.loadOrder})`,
          affectedTarget: script.url,
          scenario: diff.scenario,
          remediation:
            "Review the new external script dependency and verify Subresource Integrity / consent gating."
        }));
    }
  },
  {
    id: "CD006",
    name: "external-script-before-consent",
    defaultSeverity: "high",
    description: "A new external script was loaded before consent.",
    evaluate(diff) {
      return diff.scripts.newExternalScripts
        .filter((s) => s.timingPhase === "before-consent")
        .map((script) => ({
          ruleId: "CD006",
          ruleName: "external-script-before-consent",
          title: `External script loaded before consent: ${script.origin}`,
          description:
            "A third-party script was loaded prior to consent interaction.",
          severity: "high",
          confidence: "high",
          evidence: `Script URL: ${script.url} (timingPhase: ${script.timingPhase})`,
          affectedTarget: script.url,
          scenario: diff.scenario,
          remediation:
            "Load third-party analytics or marketing scripts dynamically only after consent is granted."
        }));
    }
  },
  {
    id: "CD007",
    name: "cookie-security-downgrade",
    defaultSeverity: "medium",
    description:
      "A cookie's Secure, HttpOnly, or SameSite attribute was weakened.",
    evaluate(diff) {
      return diff.cookies.attributeChanges
        .filter((change) => {
          if (change.field === "secure" || change.field === "httpOnly") {
            return change.before === true && change.after === false;
          }
          if (change.field === "sameSite") {
            return (
              (change.before === "Strict" && change.after !== "Strict") ||
              (change.before === "Lax" && change.after === "None")
            );
          }
          return false;
        })
        .map((change) => ({
          ruleId: "CD007",
          ruleName: "cookie-security-downgrade",
          title: `Cookie security attribute weakened: ${change.name}`,
          description: `Cookie "${change.name}" changed ${change.field} from ${String(change.before)} to ${String(change.after)}.`,
          severity: "medium",
          confidence: "high",
          evidence: `${change.name} (${change.domain}${change.path}): ${change.field} ${String(change.before)} -> ${String(change.after)}`,
          affectedTarget: change.name,
          scenario: diff.scenario,
          remediation:
            "Restore Secure, HttpOnly, and restrictive SameSite attributes unless explicitly required."
        }));
    }
  },
  {
    id: "CD008",
    name: "new-cookie-observed",
    defaultSeverity: "low",
    description: "A previously unseen cookie was created after consent.",
    evaluate(diff) {
      return diff.cookies.newCookies
        .filter((c) => c.timingPhase !== "before-consent")
        .map((cookie) => ({
          ruleId: "CD008",
          ruleName: "new-cookie-observed",
          title: `New cookie observed: ${cookie.name}`,
          description:
            "A previously unseen cookie was created after consent interaction.",
          severity: "low",
          confidence: "high",
          evidence: `Cookie "${cookie.name}" on ${cookie.domain}${cookie.path}`,
          affectedTarget: cookie.name,
          scenario: diff.scenario,
          remediation:
            "Confirm the new cookie is expected for this consent category."
        }));
    }
  },
  {
    id: "CD009",
    name: "new-storage-key-observed",
    defaultSeverity: "informational",
    description:
      "A new localStorage or sessionStorage key was observed after consent.",
    evaluate(diff) {
      return diff.storage.newKeys
        .filter((s) => s.timingPhase !== "before-consent")
        .map((entry) => ({
          ruleId: "CD009",
          ruleName: "new-storage-key-observed",
          title: `New ${entry.storageType} key: ${entry.key}`,
          description: `A new ${entry.storageType} key was written after consent.`,
          severity: "informational",
          confidence: "high",
          evidence: `${entry.storageType}.${entry.operation}("${entry.key}")`,
          affectedTarget: entry.key,
          scenario: diff.scenario,
          remediation:
            "Document the new storage key if it persists user identifiers or preferences."
        }));
    }
  }
];

function isAllowlisted(target: string, allowlist: string[]): boolean {
  const lowerTarget = target.toLowerCase();
  return allowlist.some((entry) => {
    const pattern = entry.toLowerCase();
    return lowerTarget === pattern || lowerTarget.endsWith(`.${pattern}`) || lowerTarget.includes(pattern);
  });
}

export function evaluateRules(
  diff: PrivacyDiffResult,
  options: RulesEvaluationOptions = {}
): RulesEvaluationResult {
  const allowlist = options.allowlist ?? [];
  const disabled = new Set(options.disabledRules ?? []);
  const failOn = options.failOn ?? "high";
  const allRules = [...BUILTIN_RULES, ...(options.customRules ?? [])];

  const findings: RuleFinding[] = [];
  for (const rule of allRules) {
    if (disabled.has(rule.id) || disabled.has(rule.name)) {
      continue;
    }
    const rawFindings = rule.evaluate(diff);
    for (const finding of rawFindings) {
      if (!isAllowlisted(finding.affectedTarget, allowlist)) {
        findings.push(finding);
      }
    }
  }

  findings.sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      a.ruleId.localeCompare(b.ruleId) ||
      a.affectedTarget.localeCompare(b.affectedTarget)
  );

  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    informational: 0
  };
  let exceedsThreshold = false;

  for (const finding of findings) {
    bySeverity[finding.severity] += 1;
    if (meetsSeverityThreshold(finding.severity, failOn)) {
      exceedsThreshold = true;
    }
  }

  return {
    findings,
    summary: {
      total: findings.length,
      bySeverity,
      exceedsThreshold,
      failOn
    }
  };
}
