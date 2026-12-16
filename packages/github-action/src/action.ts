import { appendFile, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runScenario } from "@consentdiff/consent-manager";
import {
  EXIT_CODES,
  type ExitCode,
  type Severity,
  loadConfig,
  resolveScenarios,
  validateConfig
} from "@consentdiff/core";
import { diffSnapshots } from "@consentdiff/diff-engine";
import {
  createReport,
  formatHtmlReport,
  formatMarkdownReport
} from "@consentdiff/reporters";
import { evaluateRules } from "@consentdiff/rules-engine";
import { parseSnapshot } from "@consentdiff/snapshot-schema";

export interface GitHubActionInputs {
  url: string;
  baselinePath: string;
  scenarioName: string;
  failOn: Severity;
  reportPath: string;
  configPath?: string;
  stepSummaryPath?: string;
  githubOutputPath?: string;
  commit?: string;
}

export function parseActionInputs(
  env: Record<string, string | undefined>
): GitHubActionInputs {
  const url = env["INPUT_URL"]?.trim();
  const baselinePath = env["INPUT_BASELINE"]?.trim();
  if (!url) {
    throw new Error("Missing required GitHub Action input: url");
  }
  if (!baselinePath) {
    throw new Error("Missing required GitHub Action input: baseline");
  }

  return {
    url,
    baselinePath,
    scenarioName: env["INPUT_SCENARIO"]?.trim() || "no-consent",
    failOn: (env["INPUT_FAIL-ON"]?.trim() ||
      env["INPUT_FAIL_ON"]?.trim() ||
      "high") as Severity,
    reportPath: env["INPUT_REPORT-PATH"]?.trim() ||
      env["INPUT_REPORT_PATH"]?.trim() ||
      "consentdiff-report.html",
    configPath: env["INPUT_CONFIG"]?.trim() || undefined,
    stepSummaryPath: env["GITHUB_STEP_SUMMARY"]?.trim() || undefined,
    githubOutputPath: env["GITHUB_OUTPUT"]?.trim() || undefined,
    commit: env["GITHUB_SHA"]?.trim() || undefined
  };
}

export async function runGitHubAction(
  inputs: GitHubActionInputs
): Promise<{
  exitCode: ExitCode;
  findingsCount: number;
  exceededThreshold: boolean;
  reportPath: string;
}> {
  const config = inputs.configPath
    ? validateConfig({
        ...(await loadConfig(process.cwd(), inputs.configPath)).config,
        target: inputs.url
      })
    : validateConfig({ target: inputs.url });

  const scenario = resolveScenarios(config.scenarios, [inputs.scenarioName])[0];
  if (!scenario) {
    throw new Error(`Scenario "${inputs.scenarioName}" not found.`);
  }

  const baselineRaw = await readFile(
    resolve(process.cwd(), inputs.baselinePath),
    "utf8"
  );
  const baseline = parseSnapshot(JSON.parse(baselineRaw));

  const current = await runScenario(config, scenario, {
    commit: inputs.commit
  });
  const diff = diffSnapshots(baseline, current);
  const rules = evaluateRules(diff, {
    allowlist: config.rules.allowlist,
    disabledRules: config.rules.disabledRules,
    failOn: inputs.failOn
  });
  const report = createReport(diff, rules);

  const absReportPath = resolve(process.cwd(), inputs.reportPath);
  await writeFile(absReportPath, formatHtmlReport(report), "utf8");

  if (inputs.stepSummaryPath) {
    await appendFile(
      inputs.stepSummaryPath,
      formatMarkdownReport(report) + "\n",
      "utf8"
    );
  }

  if (inputs.githubOutputPath) {
    const lines = [
      `findings-count=${rules.summary.total}`,
      `exceeded-threshold=${String(rules.summary.exceedsThreshold)}`,
      `report-path=${absReportPath}`
    ].join("\n") + "\n";
    await appendFile(inputs.githubOutputPath, lines, "utf8");
  }

  return {
    exitCode: rules.summary.exceedsThreshold
      ? EXIT_CODES.REGRESSION_DETECTED
      : EXIT_CODES.SUCCESS,
    findingsCount: rules.summary.total,
    exceededThreshold: rules.summary.exceedsThreshold,
    reportPath: absReportPath
  };
}
