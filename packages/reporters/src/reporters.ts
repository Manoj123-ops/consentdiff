import type { Severity } from "@consentdiff/core";
import type { PrivacyDiffResult } from "@consentdiff/diff-engine";
import type { RulesEvaluationResult } from "@consentdiff/rules-engine";
import chalk from "chalk";

export interface ConsentDiffReport {
  generatedAt: string;
  disclaimer: string;
  diff: PrivacyDiffResult;
  rules: RulesEvaluationResult;
}

export function createReport(
  diff: PrivacyDiffResult,
  rules: RulesEvaluationResult
): ConsentDiffReport {
  return {
    generatedAt: new Date().toISOString(),
    disclaimer:
      "ConsentDiff reports observed browser privacy behavior and rule-based risk indicators. A passing scan does not prove GDPR, CCPA, or other legal compliance.",
    diff,
    rules
  };
}

function severityColor(severity: Severity): (text: string) => string {
  switch (severity) {
    case "critical":
      return chalk.bgRed.white.bold;
    case "high":
      return chalk.red.bold;
    case "medium":
      return chalk.yellow.bold;
    case "low":
      return chalk.cyan;
    case "informational":
      return chalk.gray;
  }
}

export function formatTerminalReport(report: ConsentDiffReport): string {
  const { diff, rules } = report;
  const lines: string[] = [];

  lines.push("");
  lines.push(chalk.bold.underline("CONSENTDIFF REPORT"));
  lines.push(
    chalk.dim(
      `Scenario: ${diff.scenario} | Baseline: ${diff.baselineSnapshotId} -> Current: ${diff.currentSnapshotId}`
    )
  );
  lines.push("");

  if (!diff.hasChanges && rules.findings.length === 0) {
    lines.push(chalk.green("No privacy behavior changes detected."));
    lines.push(chalk.dim(report.disclaimer));
    lines.push("");
    return lines.join("\n");
  }

  lines.push(chalk.bold("Privacy changes detected:"));
  for (const d of diff.network.newExternalDomains) {
    lines.push(chalk.yellow(`  NEW DOMAIN: ${d.domain} (${d.requestCount} req)`));
  }
  for (const c of diff.cookies.newCookies) {
    lines.push(chalk.yellow(`  NEW COOKIE: ${c.name} (${c.timingPhase})`));
  }
  for (const s of diff.storage.newKeys) {
    lines.push(
      chalk.yellow(`  STORAGE CHANGE: ${s.storageType}.${s.key} (${s.timingPhase})`)
    );
  }
  for (const reg of diff.consentRegressions) {
    lines.push(chalk.red(`  CONSENT REGRESSION: ${reg.description} [${reg.target}]`));
  }

  lines.push("");
  lines.push(
    chalk.bold(
      `Findings: ${rules.summary.total} total (threshold: ${rules.summary.failOn}, exceeded: ${rules.summary.exceedsThreshold ? "YES" : "NO"})`
    )
  );

  for (const f of rules.findings) {
    const badge = severityColor(f.severity)(`[${f.severity.toUpperCase()}]`);
    lines.push(`  ${badge} ${chalk.bold(f.ruleId)} ${f.title}`);
    lines.push(`    Evidence: ${f.evidence}`);
    lines.push(`    Remediation: ${chalk.dim(f.remediation)}`);
  }

  lines.push("");
  lines.push(chalk.dim(report.disclaimer));
  lines.push("");
  return lines.join("\n");
}

export function formatJsonReport(
  report: ConsentDiffReport,
  pretty = true
): string {
  return JSON.stringify(report, null, pretty ? 2 : 0);
}

export function formatMarkdownReport(report: ConsentDiffReport): string {
  const { diff, rules } = report;
  const lines: string[] = [];

  lines.push("## ConsentDiff Privacy Regression Report");
  lines.push("");
  lines.push(
    `- **Scenario**: \`${diff.scenario}\`  `
  );
  lines.push(
    `- **Snapshots**: \`${diff.baselineSnapshotId}\` → \`${diff.currentSnapshotId}\``
  );
  lines.push(
    `- **Findings**: **${rules.summary.total}** (Critical: ${rules.summary.bySeverity.critical}, High: ${rules.summary.bySeverity.high}, Medium: ${rules.summary.bySeverity.medium}, Low: ${rules.summary.bySeverity.low}, Info: ${rules.summary.bySeverity.informational})`
  );
  lines.push(
    `- **Threshold (` + "`" + rules.summary.failOn + "`" + `)**: ${rules.summary.exceedsThreshold ? "❌ Exceeded" : "✅ Passed"}`
  );
  lines.push("");

  if (rules.findings.length > 0) {
    lines.push("### Findings");
    lines.push("");
    lines.push("| Severity | Rule | Target | Evidence |");
    lines.push("| :--- | :--- | :--- | :--- |");
    for (const f of rules.findings) {
      lines.push(
        `| ${f.severity.toUpperCase()} | \`${f.ruleId}\` ${f.ruleName} | \`${f.affectedTarget}\` | ${f.evidence.replace(/\|/g, "\\|")} |`
      );
    }
    lines.push("");
  } else {
    lines.push("No privacy regression findings detected.");
    lines.push("");
  }

  lines.push(`> *${report.disclaimer}*`);
  return lines.join("\n");
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatHtmlReport(report: ConsentDiffReport): string {
  const { diff, rules } = report;

  const findingsRows = rules.findings
    .map(
      (f) => `
      <tr>
        <td><span class="badge sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity.toUpperCase())}</span></td>
        <td><code>${escapeHtml(f.ruleId)}</code><br><small>${escapeHtml(f.ruleName)}</small></td>
        <td><strong>${escapeHtml(f.title)}</strong><br><small>${escapeHtml(f.description)}</small></td>
        <td><code>${escapeHtml(f.affectedTarget)}</code></td>
        <td>${escapeHtml(f.evidence)}</td>
        <td>${escapeHtml(f.remediation)}</td>
      </tr>`
    )
    .join("\n");

  const domainsList =
    diff.network.newExternalDomains.length > 0
      ? `<ul>${diff.network.newExternalDomains
          .map(
            (d) =>
              `<li><code>${escapeHtml(d.domain)}</code> (${d.requestCount} requests, ${d.scriptCount} scripts)</li>`
          )
          .join("")}</ul>`
      : "<p class=\"muted\">No new external domains detected.</p>";

  const cookiesList =
    diff.cookies.newCookies.length > 0 || diff.cookies.attributeChanges.length > 0
      ? `<ul>${diff.cookies.newCookies
          .map(
            (c) =>
              `<li>New cookie <code>${escapeHtml(c.name)}</code> on <code>${escapeHtml(c.domain)}</code> (${escapeHtml(c.timingPhase)})</li>`
          )
          .join("")}${diff.cookies.attributeChanges
          .map(
            (a) =>
              `<li>Cookie <code>${escapeHtml(a.name)}</code> changed <code>${escapeHtml(a.field)}</code>: ${escapeHtml(String(a.before))} → ${escapeHtml(String(a.after))}</li>`
          )
          .join("")}</ul>`
      : "<p class=\"muted\">No cookie changes detected.</p>";

  const storageList =
    diff.storage.newKeys.length > 0
      ? `<ul>${diff.storage.newKeys
          .map(
            (s) =>
              `<li><code>${escapeHtml(s.storageType)}</code> key <code>${escapeHtml(s.key)}</code> (${escapeHtml(s.operation)}, ${escapeHtml(s.timingPhase)})</li>`
          )
          .join("")}</ul>`
      : "<p class=\"muted\">No storage changes detected.</p>";

  const consentList =
    diff.consentRegressions.length > 0
      ? `<ul>${diff.consentRegressions
          .map(
            (r) =>
              `<li><strong>${escapeHtml(r.category.toUpperCase())}</strong>: ${escapeHtml(r.description)} (<code>${escapeHtml(r.target)}</code>)</li>`
          )
          .join("")}</ul>`
      : "<p class=\"muted\">No pre-consent regressions detected.</p>";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ConsentDiff Report — ${escapeHtml(diff.scenario)}</title>
  <style>
    :root { --bg: #0f172a; --card: #1e293b; --text: #f8fafc; --muted: #94a3b8; --border: #334155; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; padding: 2rem; }
    main { max-width: 1200px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem; }
    h1, h2 { margin: 0 0 0.5rem 0; }
    .meta { color: var(--muted); font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 1rem; }
    .stat { font-size: 1.75rem; font-weight: 700; }
    .badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 700; }
    .sev-critical { background: #991b1b; color: #fff; }
    .sev-high { background: #dc2626; color: #fff; }
    .sev-medium { background: #d97706; color: #fff; }
    .sev-low { background: #0284c7; color: #fff; }
    .sev-informational { background: #475569; color: #fff; }
    table { width: 100%; border-collapse: collapse; background: var(--card); border-radius: 8px; overflow: hidden; margin-bottom: 2rem; }
    th, td { text-align: left; padding: 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: #0b1220; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; }
    code { background: #0b1220; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.85em; }
    .muted { color: var(--muted); }
    .sections { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    footer { color: var(--muted); font-size: 0.85rem; border-top: 1px solid var(--border); padding-top: 1rem; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>ConsentDiff Privacy Regression Report</h1>
      <div class="meta">
        Scenario: <code>${escapeHtml(diff.scenario)}</code> |
        Baseline: <code>${escapeHtml(diff.baselineSnapshotId)}</code> |
        Current: <code>${escapeHtml(diff.currentSnapshotId)}</code> |
        Generated: ${escapeHtml(report.generatedAt)}
      </div>
    </header>

    <section aria-label="Executive Summary" class="grid">
      <div class="card"><div class="meta">Total Findings</div><div class="stat">${rules.summary.total}</div></div>
      <div class="card"><div class="meta">Critical / High</div><div class="stat">${rules.summary.bySeverity.critical + rules.summary.bySeverity.high}</div></div>
      <div class="card"><div class="meta">Medium</div><div class="stat">${rules.summary.bySeverity.medium}</div></div>
      <div class="card"><div class="meta">Low / Info</div><div class="stat">${rules.summary.bySeverity.low + rules.summary.bySeverity.informational}</div></div>
      <div class="card"><div class="meta">Threshold (${escapeHtml(rules.summary.failOn)})</div><div class="stat">${rules.summary.exceedsThreshold ? "FAILED" : "PASSED"}</div></div>
    </section>

    <section aria-label="Change Breakdown" class="sections">
      <div class="card"><h2>New External Domains</h2>${domainsList}</div>
      <div class="card"><h2>Cookie Changes</h2>${cookiesList}</div>
      <div class="card"><h2>Storage Changes</h2>${storageList}</div>
      <div class="card"><h2>Consent Regressions</h2>${consentList}</div>
    </section>

    <section aria-label="Rule Findings">
      <h2>Findings (${rules.findings.length})</h2>
      ${
        rules.findings.length > 0
          ? `<table>
              <thead><tr><th>Severity</th><th>Rule</th><th>Description</th><th>Target</th><th>Evidence</th><th>Remediation</th></tr></thead>
              <tbody>${findingsRows}</tbody>
            </table>`
          : `<div class="card"><p class="muted">No rule findings were triggered for this comparison.</p></div>`
      }
    </section>

    <footer>${escapeHtml(report.disclaimer)}</footer>
  </main>
</body>
</html>`;
}
