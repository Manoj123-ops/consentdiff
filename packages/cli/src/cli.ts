import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runAllScenarios, runScenario } from "@consentdiff/consent-manager";
import {
  ConsentDiffConfigError,
  ConsentDiffSecurityError,
  ConsentDiffValidationError,
  EXIT_CODES,
  type ResolvedConsentDiffConfig,
  type Severity,
  loadConfig,
  resolveScenarios,
  validateConfig
} from "@consentdiff/core";
import { diffSnapshots } from "@consentdiff/diff-engine";
import {
  createReport,
  formatHtmlReport,
  formatJsonReport,
  formatMarkdownReport,
  formatTerminalReport,
  type ConsentDiffReport
} from "@consentdiff/reporters";
import { BUILTIN_RULES, evaluateRules } from "@consentdiff/rules-engine";
import {
  parseSnapshot,
  serializeSnapshot,
  type PrivacySnapshot
} from "@consentdiff/snapshot-schema";
import chalk from "chalk";
import { Command } from "commander";
import ora from "ora";

type ReportFormat = "terminal" | "json" | "html" | "markdown";

async function readSnapshotFile(filePath: string): Promise<PrivacySnapshot> {
  const abs = resolve(process.cwd(), filePath);
  const raw = await readFile(abs, "utf8");
  return parseSnapshot(JSON.parse(raw));
}

function renderReport(report: ConsentDiffReport, format: ReportFormat): string {
  switch (format) {
    case "json":
      return formatJsonReport(report);
    case "html":
      return formatHtmlReport(report);
    case "markdown":
      return formatMarkdownReport(report);
    case "terminal":
    default:
      return formatTerminalReport(report);
  }
}

async function resolveRuntimeConfig(options: {
  config?: string;
  url?: string;
}): Promise<ResolvedConsentDiffConfig> {
  if (options.url) {
    if (options.config || existsSync(resolve(process.cwd(), "consentdiff.config.json"))) {
      try {
        const { config } = await loadConfig(process.cwd(), options.config);
        return validateConfig({ ...config, target: options.url });
      } catch (err) {
        if (options.config) throw err;
      }
    }
    return validateConfig({ target: options.url });
  }
  const { config } = await loadConfig(process.cwd(), options.config);
  return config;
}

export function createCli(): Command {
  const program = new Command();

  program
    .name("consentdiff")
    .description("Git diff for privacy behavior.")
    .version("0.1.0");

  program
    .command("init")
    .description("Initialize ConsentDiff configuration in the current project.")
    .option("--target <url>", "Target application URL", "http://localhost:3000")
    .option("-f, --force", "Overwrite existing consentdiff.config.json", false)
    .action(async (opts: { target: string; force: boolean }) => {
      const targetPath = resolve(process.cwd(), "consentdiff.config.json");
      if (existsSync(targetPath) && !opts.force) {
        console.error(
          chalk.red(`Configuration already exists at ${targetPath}. Use --force to overwrite.`)
        );
        process.exitCode = EXIT_CODES.CONFIG_ERROR;
        return;
      }

      const initial = {
        target: opts.target,
        scenarios: [
          { name: "no-consent", actions: [], waitAfterActionsMs: 1000 },
          {
            name: "analytics-consent",
            actions: [{ type: "click", selector: "#accept-analytics" }],
            waitAfterActionsMs: 1500
          }
        ],
        browser: { engine: "chromium", headless: true },
        capture: {
          network: true,
          cookies: true,
          localStorage: true,
          sessionStorage: true,
          scripts: true
        },
        privacy: {
          redactSensitiveData: true,
          allowLocalhost: true,
          allowPrivateNetworks: false,
          authorizedTarget: true
        },
        rules: { failOn: "high", allowlist: [] }
      };

      validateConfig(initial);
      await writeFile(targetPath, JSON.stringify(initial, null, 2) + "\n", "utf8");
      console.log(chalk.green(`Created ${targetPath}`));
    });

  program
    .command("validate")
    .description("Validate ConsentDiff configuration.")
    .option("-c, --config <path>", "Path to configuration file")
    .action(async (opts: { config?: string }) => {
      try {
        const { config, configPath } = await loadConfig(process.cwd(), opts.config);
        console.log(
          chalk.green(
            `Configuration valid (${configPath}) — target: ${config.target}, scenarios: ${config.scenarios.length}`
          )
        );
      } catch (err) {
        handleCliError(err);
      }
    });

  program
    .command("capture")
    .description("Capture a privacy snapshot for a target URL and scenario.")
    .option("-c, --config <path>", "Path to configuration file")
    .option("-u, --url <url>", "Target URL to scan")
    .option("-s, --scenario <name>", "Scenario name to run", "no-consent")
    .option("-o, --output <file>", "Write snapshot JSON to file", "consentdiff-current.json")
    .option("--commit <sha>", "Git commit SHA metadata")
    .action(
      async (opts: {
        config?: string;
        url?: string;
        scenario: string;
        output: string;
        commit?: string;
      }) => {
        const spinner = ora(`Capturing scenario "${opts.scenario}"...`).start();
        try {
          const config = await resolveRuntimeConfig(opts);
          const selected = resolveScenarios(config.scenarios, [opts.scenario]);
          const scenario = selected[0];
          if (!scenario) {
            throw new ConsentDiffConfigError(
              `Scenario "${opts.scenario}" not found in configuration.`
            );
          }

          const snapshot = await runScenario(config, scenario, {
            commit: opts.commit
          });
          const outPath = resolve(process.cwd(), opts.output);
          await writeFile(outPath, serializeSnapshot(snapshot) + "\n", "utf8");
          spinner.succeed(`Snapshot saved to ${outPath} (${snapshot.snapshotId})`);
        } catch (err) {
          spinner.fail("Capture failed.");
          handleCliError(err);
        }
      }
    );

  const baselineCmd = program
    .command("baseline")
    .description("Manage privacy baseline snapshots.");

  baselineCmd
    .command("save")
    .description("Save a snapshot as the baseline.")
    .option("-i, --input <file>", "Existing snapshot JSON to copy as baseline")
    .option("-c, --config <path>", "Path to configuration file")
    .option("-u, --url <url>", "Target URL to capture directly if --input is omitted")
    .option("-s, --scenario <name>", "Scenario name", "no-consent")
    .option("-o, --output <file>", "Baseline output path", "consentdiff-baseline.json")
    .action(
      async (opts: {
        input?: string;
        config?: string;
        url?: string;
        scenario: string;
        output: string;
      }) => {
        try {
          let snapshot: PrivacySnapshot;
          if (opts.input) {
            snapshot = await readSnapshotFile(opts.input);
          } else {
            const config = await resolveRuntimeConfig(opts);
            const selected = resolveScenarios(config.scenarios, [opts.scenario]);
            const scenario = selected[0];
            if (!scenario) {
              throw new ConsentDiffConfigError(
                `Scenario "${opts.scenario}" not found.`
              );
            }
            snapshot = await runScenario(config, scenario);
          }

          const outPath = resolve(process.cwd(), opts.output);
          await writeFile(outPath, serializeSnapshot(snapshot) + "\n", "utf8");
          console.log(
            chalk.green(`Baseline saved to ${outPath} (${snapshot.snapshotId})`)
          );
        } catch (err) {
          handleCliError(err);
        }
      }
    );

  program
    .command("diff")
    .description("Compare two privacy snapshots.")
    .requiredOption("--base <file>", "Baseline snapshot JSON path")
    .requiredOption("--current <file>", "Current snapshot JSON path")
    .option("--format <format>", "Output format (terminal|json|html|markdown)", "terminal")
    .option("-o, --output <file>", "Write report to file")
    .option("--fail-on <severity>", "Severity threshold (critical|high|medium|low|informational)", "high")
    .action(
      async (opts: {
        base: string;
        current: string;
        format: ReportFormat;
        output?: string;
        failOn: Severity;
      }) => {
        try {
          const baseSnap = await readSnapshotFile(opts.base);
          const currSnap = await readSnapshotFile(opts.current);
          const diff = diffSnapshots(baseSnap, currSnap);
          const rules = evaluateRules(diff, { failOn: opts.failOn });
          const report = createReport(diff, rules);
          const rendered = renderReport(report, opts.format);

          if (opts.output) {
            const outPath = resolve(process.cwd(), opts.output);
            await writeFile(outPath, rendered + "\n", "utf8");
            console.log(chalk.green(`Report written to ${outPath}`));
          } else {
            console.log(rendered);
          }

          if (rules.summary.exceedsThreshold) {
            process.exitCode = EXIT_CODES.REGRESSION_DETECTED;
          }
        } catch (err) {
          handleCliError(err);
        }
      }
    );

  program
    .command("scan")
    .description("Run a live privacy scan and optionally compare against a baseline.")
    .option("-c, --config <path>", "Path to configuration file")
    .option("-u, --url <url>", "Target URL to scan")
    .option("-s, --scenario <name>", "Scenario name to run")
    .option("-b, --baseline <file>", "Baseline snapshot JSON to compare against")
    .option("--format <format>", "Output format (terminal|json|html|markdown)", "terminal")
    .option("-o, --output <file>", "Write report to file")
    .option("--save-current <file>", "Also save captured current snapshot to file")
    .option("--fail-on <severity>", "Override failOn severity threshold")
    .action(
      async (opts: {
        config?: string;
        url?: string;
        scenario?: string;
        baseline?: string;
        format: ReportFormat;
        output?: string;
        saveCurrent?: string;
        failOn?: Severity;
      }) => {
        const spinner = ora("Running ConsentDiff privacy scan...").start();
        try {
          const config = await resolveRuntimeConfig(opts);
          const snapshots = await runAllScenarios(config, {
            scenarioNames: opts.scenario ? [opts.scenario] : undefined
          });

          const current = snapshots[0];
          if (!current) {
            throw new ConsentDiffConfigError("No scenarios matched.");
          }

          if (opts.saveCurrent) {
            await writeFile(
              resolve(process.cwd(), opts.saveCurrent),
              serializeSnapshot(current) + "\n",
              "utf8"
            );
          }

          spinner.stop();

          if (!opts.baseline) {
            console.log(serializeSnapshot(current));
            return;
          }

          const baseline = await readSnapshotFile(opts.baseline);
          const diff = diffSnapshots(baseline, current);
          const rules = evaluateRules(diff, {
            allowlist: config.rules.allowlist,
            disabledRules: config.rules.disabledRules,
            failOn: opts.failOn ?? config.rules.failOn
          });
          const report = createReport(diff, rules);
          const rendered = renderReport(report, opts.format);

          if (opts.output) {
            const outPath = resolve(process.cwd(), opts.output);
            await writeFile(outPath, rendered + "\n", "utf8");
            console.log(chalk.green(`Report written to ${outPath}`));
          } else {
            console.log(rendered);
          }

          if (rules.summary.exceedsThreshold) {
            process.exitCode = EXIT_CODES.REGRESSION_DETECTED;
          }
        } catch (err) {
          spinner.fail("Scan failed.");
          handleCliError(err);
        }
      }
    );

  program
    .command("report")
    .description("Generate a report from baseline and current snapshots.")
    .requiredOption("--base <file>", "Baseline snapshot JSON path")
    .requiredOption("--current <file>", "Current snapshot JSON path")
    .option("--format <format>", "Output format (terminal|json|html|markdown)", "html")
    .option("-o, --output <file>", "Output file path", "consentdiff-report.html")
    .action(
      async (opts: {
        base: string;
        current: string;
        format: ReportFormat;
        output: string;
      }) => {
        try {
          const baseSnap = await readSnapshotFile(opts.base);
          const currSnap = await readSnapshotFile(opts.current);
          const diff = diffSnapshots(baseSnap, currSnap);
          const rules = evaluateRules(diff);
          const report = createReport(diff, rules);
          const rendered = renderReport(report, opts.format);
          const outPath = resolve(process.cwd(), opts.output);
          await writeFile(outPath, rendered + "\n", "utf8");
          console.log(chalk.green(`Report generated at ${outPath}`));
        } catch (err) {
          handleCliError(err);
        }
      }
    );

  const rulesCmd = program
    .command("rules")
    .description("Inspect ConsentDiff privacy rules.");

  rulesCmd
    .command("list")
    .description("List all built-in privacy rules.")
    .option("--json", "Output rules as JSON", false)
    .action((opts: { json: boolean }) => {
      if (opts.json) {
        console.log(JSON.stringify(BUILTIN_RULES, null, 2));
        return;
      }
      console.log(chalk.bold("\nBuilt-in ConsentDiff Rules:\n"));
      for (const rule of BUILTIN_RULES) {
        console.log(
          `  ${chalk.cyan(rule.id)} ${chalk.bold(rule.name)} [${rule.defaultSeverity.toUpperCase()}]`
        );
        console.log(`    ${chalk.dim(rule.description)}`);
      }
      console.log("");
    });

  return program;
}

function handleCliError(err: unknown): void {
  if (
    err instanceof ConsentDiffConfigError ||
    err instanceof ConsentDiffSecurityError ||
    err instanceof ConsentDiffValidationError
  ) {
    console.error(chalk.red(err.message));
    process.exitCode = EXIT_CODES.CONFIG_ERROR;
    return;
  }
  const message = err instanceof Error ? err.message : String(err);
  console.error(chalk.red(`Error: ${message}`));
  process.exitCode = EXIT_CODES.RUNTIME_ERROR;
}
