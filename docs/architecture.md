# Architecture

ConsentDiff is structured as a modular pnpm + Turborepo monorepo. Each package has a single, well-defined responsibility and strict TypeScript boundaries.

## High-Level Pipeline

1. **Configuration & Target Validation (`@consentdiff/core`)**
   - Loads `consentdiff.config.json` / `consentdiff.config.ts`.
   - Validates configuration with Zod.
   - Enforces target URL safety (blocks cloud metadata endpoints and private networks unless explicitly allowed).

2. **Browser Capture (`@consentdiff/browser-engine`, `@consentdiff/network-monitor`, `@consentdiff/storage-monitor`, `@consentdiff/consent-manager`)** *(Phase 2–3)*
   - Launches isolated Playwright Chromium browser contexts per consent scenario.
   - Records network requests, redirects, cookies, `localStorage`/`sessionStorage` mutations, and external scripts.
   - Applies redaction and value fingerprinting before data leaves memory.

3. **Snapshot Schema (`@consentdiff/snapshot-schema`)**
   - Validates captured observations into a versioned (`1.0`) `PrivacySnapshot`.
   - Normalizes volatile timestamps and ordering to produce deterministic snapshot IDs.

4. **Semantic Diff & Rules (`@consentdiff/diff-engine`, `@consentdiff/rules-engine`)** *(Phase 4–5)*
   - Compares baseline and current snapshots semantically.
   - Evaluates configurable rules with severity, confidence, and evidence.

5. **Reporting, CLI & CI (`@consentdiff/reporters`, `@consentdiff/cli`, `@consentdiff/github-action`)** *(Phase 5–6)*
   - Emits Terminal, JSON, and HTML reports.
   - Exits with deterministic CI codes.

## Design Invariants

- **Observed facts vs. inferred risks**: Snapshot observations never contain legal verdicts or rule severities.
- **No legal compliance claims**: ConsentDiff reports technical behavioral changes, never legal compliance certifications.
- **Local-first**: No scan data is transmitted externally.
