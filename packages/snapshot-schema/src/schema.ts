import { z } from "zod";

export const SNAPSHOT_SCHEMA_VERSION = "1.0" as const;

export const TimingPhaseSchema = z.enum([
  "before-consent",
  "during-consent",
  "after-consent"
]);
export type TimingPhase = z.infer<typeof TimingPhaseSchema>;

export const ValueFingerprintSchema = z.object({
  sha256Prefix: z.string().min(8).max(64),
  length: z.number().int().nonnegative()
});
export type ValueFingerprint = z.infer<typeof ValueFingerprintSchema>;

export const ApplicationInfoSchema = z.object({
  url: z.string().url(),
  version: z.string().optional(),
  commit: z.string().optional()
});
export type ApplicationInfo = z.infer<typeof ApplicationInfoSchema>;

export const BrowserInfoSchema = z.object({
  engine: z.literal("chromium"),
  version: z.string().min(1)
});
export type BrowserInfo = z.infer<typeof BrowserInfoSchema>;

export const ConsentTransitionSchema = z.object({
  fromState: z.string().min(1),
  toState: z.string().min(1),
  actionType: z.string().min(1),
  relativeTimeMs: z.number().nonnegative(),
  timestamp: z.string().datetime().optional()
});
export type ConsentTransition = z.infer<typeof ConsentTransitionSchema>;

export const ScenarioMetadataSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  consentOrigin: z
    .enum(["simulated-test-action", "actual-user-consent"])
    .default("simulated-test-action"),
  transitions: z.array(ConsentTransitionSchema).default([])
});
export type ScenarioMetadata = z.infer<typeof ScenarioMetadataSchema>;

export const ScanConfigurationSummarySchema = z.object({
  network: z.boolean(),
  cookies: z.boolean(),
  localStorage: z.boolean(),
  sessionStorage: z.boolean(),
  scripts: z.boolean(),
  redactSensitiveData: z.boolean()
});
export type ScanConfigurationSummary = z.infer<
  typeof ScanConfigurationSummarySchema
>;

export const NetworkObservationSchema = z.object({
  url: z.string().min(1),
  hostname: z.string().min(1),
  registrableDomain: z.string().min(1),
  method: z.string().min(1),
  resourceType: z.string().min(1),
  thirdParty: z.boolean(),
  timingPhase: TimingPhaseSchema,
  relativeTimeMs: z.number().nonnegative().optional(),
  statusCode: z.number().int().min(100).max(599).optional(),
  redirectChain: z.array(z.string()).default([]),
  initiator: z
    .object({
      type: z.string(),
      url: z.string().optional()
    })
    .optional()
});
export type NetworkObservation = z.infer<typeof NetworkObservationSchema>;

export const CookieObservationSchema = z.object({
  name: z.string().min(1),
  domain: z.string().min(1),
  path: z.string().default("/"),
  action: z.enum(["created", "modified", "deleted", "observed"]),
  expires: z.string().default("session"),
  secure: z.boolean(),
  httpOnly: z.boolean(),
  sameSite: z.enum(["Strict", "Lax", "None", "Unspecified"]).default("Unspecified"),
  timingPhase: TimingPhaseSchema,
  valueFingerprint: ValueFingerprintSchema.optional()
});
export type CookieObservation = z.infer<typeof CookieObservationSchema>;

export const StorageObservationSchema = z.object({
  storageType: z.enum(["localStorage", "sessionStorage"]),
  key: z.string(),
  operation: z.enum(["set", "remove", "clear"]),
  timingPhase: TimingPhaseSchema,
  relativeTimeMs: z.number().nonnegative().optional(),
  valueFingerprint: ValueFingerprintSchema.optional()
});
export type StorageObservation = z.infer<typeof StorageObservationSchema>;

export const ScriptObservationSchema = z.object({
  url: z.string().min(1),
  origin: z.string().min(1),
  external: z.boolean(),
  loadOrder: z.number().int().nonnegative(),
  timingPhase: TimingPhaseSchema
});
export type ScriptObservation = z.infer<typeof ScriptObservationSchema>;

export const DomainInventoryEntrySchema = z.object({
  domain: z.string().min(1),
  registrableDomain: z.string().min(1),
  thirdParty: z.boolean(),
  requestCount: z.number().int().nonnegative(),
  scriptCount: z.number().int().nonnegative(),
  cookieCount: z.number().int().nonnegative()
});
export type DomainInventoryEntry = z.infer<typeof DomainInventoryEntrySchema>;

export const RedactionMetadataSchema = z.object({
  enabled: z.boolean(),
  redactedQueryParamsCount: z.number().int().nonnegative().default(0),
  redactedHeadersCount: z.number().int().nonnegative().default(0),
  sensitiveValuesFingerprinted: z.boolean().default(true)
});
export type RedactionMetadata = z.infer<typeof RedactionMetadataSchema>;

export const ObservationsSchema = z.object({
  domains: z.array(DomainInventoryEntrySchema).default([]),
  requests: z.array(NetworkObservationSchema).default([]),
  cookies: z.array(CookieObservationSchema).default([]),
  storage: z.array(StorageObservationSchema).default([]),
  scripts: z.array(ScriptObservationSchema).default([])
});
export type SnapshotObservations = z.infer<typeof ObservationsSchema>;

export const PrivacySnapshotSchema = z.object({
  version: z.literal(SNAPSHOT_SCHEMA_VERSION).default(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  timestamp: z.string().datetime(),
  application: ApplicationInfoSchema,
  browser: BrowserInfoSchema,
  scanConfig: ScanConfigurationSummarySchema,
  scenario: ScenarioMetadataSchema,
  redaction: RedactionMetadataSchema,
  observations: ObservationsSchema
});

export type PrivacySnapshot = z.infer<typeof PrivacySnapshotSchema>;
export type PrivacySnapshotInput = z.input<typeof PrivacySnapshotSchema>;
