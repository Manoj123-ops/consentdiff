import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { ConsentDiffConfigError } from "./errors.js";
import {
  DEFAULT_SENSITIVE_HEADERS,
  DEFAULT_SENSITIVE_QUERY_PARAMS
} from "./redaction.js";
import { DEFAULT_CONSENT_SCENARIOS } from "./scenarios.js";
import { SEVERITIES } from "./types.js";
import { validateTargetUrl } from "./url.js";

export const ConsentActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("click"),
    selector: z.string().min(1, "Click selector must not be empty"),
    timeoutMs: z.number().int().positive().max(60000).optional()
  }),
  z.object({
    type: z.literal("navigate"),
    url: z.string().url("Navigate action requires a valid URL"),
    waitUntil: z.enum(["load", "domcontentloaded", "networkidle"]).optional()
  }),
  z.object({
    type: z.literal("wait-for-selector"),
    selector: z.string().min(1, "Selector must not be empty"),
    timeoutMs: z.number().int().positive().max(60000).optional()
  }),
  z.object({
    type: z.literal("wait-for-duration"),
    durationMs: z.number().int().nonnegative().max(60000)
  }),
  z.object({
    type: z.literal("predefined-interaction"),
    name: z.string().min(1, "Interaction name must not be empty"),
    params: z.record(z.union([z.string(), z.number(), z.boolean()])).optional()
  })
]);

export const ConsentScenarioSchema = z.object({
  name: z
    .string()
    .min(1)
    .regex(
      /^[a-z0-9][a-z0-9-_]*$/,
      "Scenario name must be lowercase alphanumeric with hyphens or underscores"
    ),
  description: z.string().optional(),
  consentOrigin: z
    .enum(["simulated-test-action", "actual-user-consent"])
    .default("simulated-test-action"),
  actions: z.array(ConsentActionSchema).default([]),
  waitAfterActionsMs: z.number().int().nonnegative().max(60000).default(1000)
});

export const BrowserConfigSchema = z.object({
  engine: z.literal("chromium").default("chromium"),
  headless: z.boolean().default(true),
  timeoutMs: z.number().int().positive().max(120000).default(30000),
  viewport: z
    .object({
      width: z.number().int().positive().default(1280),
      height: z.number().int().positive().default(720)
    })
    .default({ width: 1280, height: 720 })
});

export const CaptureConfigSchema = z.object({
  network: z.boolean().default(true),
  cookies: z.boolean().default(true),
  localStorage: z.boolean().default(true),
  sessionStorage: z.boolean().default(true),
  scripts: z.boolean().default(true),
  captureRequestBodies: z.literal(false).default(false)
});

export const PrivacySecurityConfigSchema = z.object({
  redactSensitiveData: z.boolean().default(true),
  sensitiveQueryParams: z
    .array(z.string().min(1))
    .default([...DEFAULT_SENSITIVE_QUERY_PARAMS]),
  sensitiveHeaders: z
    .array(z.string().min(1))
    .default([...DEFAULT_SENSITIVE_HEADERS]),
  allowLocalhost: z.boolean().default(true),
  allowPrivateNetworks: z.boolean().default(false),
  authorizedTarget: z.boolean().default(true)
});

export const RulesConfigSchema = z.object({
  failOn: z.enum(SEVERITIES).default("high"),
  allowlist: z.array(z.string().min(1)).default([]),
  disabledRules: z.array(z.string().min(1)).default([]),
  customRulesDir: z.string().optional()
});

export const ConsentDiffConfigSchema = z.object({
  target: z.string().url("`target` must be a valid http(s) URL"),
  scenarios: z
    .array(ConsentScenarioSchema)
    .min(1)
    .default(DEFAULT_CONSENT_SCENARIOS.map((s) => ({ ...s, actions: [...s.actions] }))),
  browser: BrowserConfigSchema.default({}),
  capture: CaptureConfigSchema.default({}),
  privacy: PrivacySecurityConfigSchema.default({}),
  rules: RulesConfigSchema.default({})
});

export type ConsentDiffConfigInput = z.input<typeof ConsentDiffConfigSchema>;
export type ResolvedConsentDiffConfig = z.output<typeof ConsentDiffConfigSchema>;

export function validateConfig(raw: unknown): ResolvedConsentDiffConfig {
  const result = ConsentDiffConfigSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `${path}: ${issue.message}`;
    });
    throw new ConsentDiffConfigError(
      `Invalid ConsentDiff configuration:\n  - ${issues.join("\n  - ")}`,
      issues
    );
  }

  if (!result.data.privacy.authorizedTarget) {
    throw new ConsentDiffConfigError(
      "Scanning requires explicit target authorization (`privacy.authorizedTarget: true`).",
      ["privacy.authorizedTarget: must be true"]
    );
  }

  validateTargetUrl(result.data.target, {
    allowLocalhost: result.data.privacy.allowLocalhost,
    allowPrivateNetworks: result.data.privacy.allowPrivateNetworks
  });

  return result.data;
}

const DEFAULT_CONFIG_FILES = [
  "consentdiff.config.json",
  "consentdiff.config.mjs",
  "consentdiff.config.js",
  "consentdiff.config.ts"
] as const;

export async function loadConfig(
  cwd: string = process.cwd(),
  explicitPath?: string
): Promise<{ config: ResolvedConsentDiffConfig; configPath: string }> {
  let targetPath: string | undefined;

  if (explicitPath) {
    const resolved = resolve(cwd, explicitPath);
    if (!existsSync(resolved)) {
      throw new ConsentDiffConfigError(
        `Configuration file not found: ${resolved}`
      );
    }
    targetPath = resolved;
  } else {
    for (const candidate of DEFAULT_CONFIG_FILES) {
      const resolved = resolve(cwd, candidate);
      if (existsSync(resolved)) {
        targetPath = resolved;
        break;
      }
    }
  }

  if (!targetPath) {
    throw new ConsentDiffConfigError(
      `No ConsentDiff configuration file found in ${cwd}. Run \`consentdiff init\` or create consentdiff.config.json.`
    );
  }

  let rawConfig: unknown;
  if (targetPath.endsWith(".json")) {
    const content = await readFile(targetPath, "utf8");
    try {
      rawConfig = JSON.parse(content);
    } catch (error) {
      throw new ConsentDiffConfigError(
        `Failed to parse JSON configuration file ${targetPath}: ${(error as Error).message}`
      );
    }
  } else {
    const mod = (await import(pathToFileURL(targetPath).href)) as {
      default?: unknown;
    };
    rawConfig = mod.default ?? mod;
  }

  return {
    config: validateConfig(rawConfig),
    configPath: targetPath
  };
}
