# ConsentDiff

> **Git diff for privacy behavior.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg)](https://www.typescriptlang.org/)
[![Playwright](https://img.shields.io/badge/Playwright-Chromium-45ba4b.svg)](https://playwright.dev/)

**ConsentDiff** is an open-source privacy regression testing framework for modern web applications. It instruments a real browser across configurable consent states, records reproducible privacy snapshots, semantically diffs application versions, and catches tracking, cookie, storage, and consent regressions in CI/CD before they ship.

> **Disclaimer**: ConsentDiff distinguishes **observed facts** (network requests, cookies, storage mutations, scripts) from **inferred privacy risks**. A passing scan does **not** prove GDPR, CCPA, ePrivacy, or other legal compliance.

---

## What Is ConsentDiff & How Is It Helpful?

**ConsentDiff** is an automated, developer-first **privacy regression testing framework** that works like `git diff` for your web application's runtime privacy behavior. Instead of relying on manual browser DevTools audits or generic SaaS cookie scanners, ConsentDiff runs inside your development and CI/CD pipeline to catch privacy regressions before they reach production.

### How This Open-Source Project Helps Teams

1. **Catch Silent Tracking Regressions in Pull Requests**: A single npm dependency update, marketing tag change, or component refactor can unexpectedly load a third-party script or beacon. ConsentDiff compares every PR against a committed baseline snapshot and flags new external domains, requests, cookies, and storage writes immediately.
2. **Verify Consent Gating Automatically**: Test your application across `no-consent`, `necessary-only`, `analytics-consent`, `marketing-consent`, and `full-consent` states to verify that non-essential tracking does **not** fire before user consent.
3. **Protect Cookie & Storage Hygiene**: Detect newly introduced cookies, `localStorage`/`sessionStorage` writes before consent, and security attribute downgrades (`Secure`, `HttpOnly`, `SameSite`).
4. **Local-First, Zero-Cost & Secret-Safe**: Runs 100% locally with Playwright Chromium—no paid APIs, no external telemetry, automatic redaction of auth headers/tokens, and SHA-256 fingerprinting of cookie/storage values.
5. **Actionable CI/CD Evidence**: Produces deterministic diffs, severity-ranked findings (`CD001`–`CD009`), terminal output, JSON, HTML reports, and GitHub PR summaries.

---

## Screenshots

### Terminal Diff Report (`consentdiff scan` / `consentdiff diff`)

![ConsentDiff Terminal Diff Report](docs/assets/terminal-report.png)

### Standalone HTML Privacy Regression Report (`--format html`)

![ConsentDiff HTML Privacy Regression Report](docs/assets/html-report.png)

---

## Core Capabilities

- **Browser Privacy Capture (`@consentdiff/browser-engine`, `@consentdiff/network-monitor`, `@consentdiff/storage-monitor`)**
  - Isolated Playwright Chromium contexts per scenario.
  - Captures outgoing HTTP/HTTPS requests, redirect chains, status codes, resource types, initiators, and third-party classification.
  - Tracks cookie lifecycle (`created`, `modified`, `deleted`) and attributes (`domain`, `path`, `expires`, `Secure`, `HttpOnly`, `SameSite`).
  - Monitors `localStorage` and `sessionStorage` writes/removals/clears before and after consent.
  - Inventories external scripts, origins, and load order.
- **Consent State Management (`@consentdiff/consent-manager`)**
  - Built-in scenarios: `no-consent`, `necessary-only`, `analytics-consent`, `marketing-consent`, `full-consent`.
  - Supports custom selectors and actions (`click`, `navigate`, `wait-for-selector`, `wait-for-duration`, `predefined-interaction`).
  - Explicitly distinguishes test-simulated consent (`simulated-test-action`) from real end-user consent.
- **Deterministic Privacy Snapshots (`@consentdiff/snapshot-schema`)**
  - Versioned (`1.0`) Zod schema with JSON Schema export.
  - Normalizes volatile timings and ordering to compute content-addressed `snapshotId` hashes and prevent false-positive diffs.
- **Semantic Diff & Rules Engine (`@consentdiff/diff-engine`, `@consentdiff/rules-engine`)**
  - Detects new external domains, pre-consent network requests, pre-consent cookies/storage/scripts, and cookie security downgrades.
  - Evaluates modular rules (`CD001`–`CD009`) with severity (`critical`, `high`, `medium`, `low`, `informational`), confidence, evidence, and remediation guidance.
- **Reporting, CLI & GitHub Action (`@consentdiff/reporters`, `@consentdiff/cli`, `@consentdiff/github-action`)**
  - Generates Terminal, JSON, Markdown, and accessible standalone HTML reports.
  - Official GitHub Action (`packages/github-action/action.yml`) with `$GITHUB_STEP_SUMMARY` PR summaries and configurable severity thresholds.

---

## Architecture & Monorepo Layout

```text
consentdiff/
├── apps/
│   └── dashboard/          # Future web UI (Next.js, Tailwind CSS, PostgreSQL)
├── packages/
│   ├── core/               # Domain types, config validation, redaction, SSRF target safety
│   ├── snapshot-schema/    # Versioned Zod snapshot schemas, normalization, JSON Schema export
│   ├── network-monitor/    # Request, redirect, header redaction, and third-party capture
│   ├── storage-monitor/    # Cookie lifecycle & localStorage/sessionStorage instrumentation
│   ├── browser-engine/     # Isolated Playwright Chromium capture & domain inventory
│   ├── consent-manager/    # Scenario execution & consent transition recording
│   ├── diff-engine/        # Semantic snapshot comparison engine
│   ├── rules-engine/       # Modular privacy rules (CD001–CD009) & threshold evaluation
│   ├── reporters/          # Terminal, JSON, Markdown, and HTML report generators
│   ├── cli/                # `consentdiff` CLI binary
│   └── github-action/      # Official GitHub Action runner
├── examples/               # Example configurations (basic, analytics, consent-banner, ecommerce)
├── fixtures/               # Baseline and regression fixtures
├── tests/                  # Controlled local fixture servers & Playwright E2E test suite
└── docs/                   # Architecture, privacy model, config, rules, and CI docs
```

---

## Installation & Quick Start

### Prerequisites

- **Node.js** `>= 20.0.0`
- **pnpm** `>= 9.0.0`

### Setup

```bash
git clone https://github.com/Manoj123-ops/consentdiff.git
cd consentdiff
pnpm install
pnpm --filter @consentdiff/browser-engine exec playwright install chromium
pnpm -r --workspace-concurrency=1 build
```

### Run Tests

```bash
# Unit & integration tests across all packages
pnpm -r test

# Playwright E2E suite against controlled local fixtures
pnpm test:e2e
```

---

## CLI Usage

```bash
# Initialize consentdiff.config.json in your project
consentdiff init --target http://localhost:3000

# Validate your configuration
consentdiff validate

# Capture a baseline snapshot
consentdiff capture --url http://localhost:3000 --scenario no-consent --output consentdiff-baseline.json

# Scan and compare against a baseline
consentdiff scan --url http://localhost:3000 --baseline consentdiff-baseline.json --format html --output report.html

# Compare two saved snapshots
consentdiff diff --base consentdiff-baseline.json --current consentdiff-current.json

# List built-in privacy rules
consentdiff rules list
```

### Exit Codes

| Code | Meaning |
| :--- | :--- |
| `0` | Success (no findings met or exceeded `failOn` threshold) |
| `1` | Privacy regression detected at or above `failOn` threshold |
| `2` | Configuration, validation, or target security error |
| `3` | Runtime or browser capture error |

---

## Configuration (`consentdiff.config.json`)

```json
{
  "target": "http://localhost:3000",
  "scenarios": [
    { "name": "no-consent", "actions": [], "waitAfterActionsMs": 1000 },
    {
      "name": "analytics-consent",
      "actions": [{ "type": "click", "selector": "#accept-analytics" }],
      "waitAfterActionsMs": 1500
    }
  ],
  "browser": { "engine": "chromium", "headless": true },
  "capture": {
    "network": true,
    "cookies": true,
    "localStorage": true,
    "sessionStorage": true,
    "scripts": true
  },
  "privacy": {
    "redactSensitiveData": true,
    "allowLocalhost": true,
    "allowPrivateNetworks": false,
    "authorizedTarget": true
  },
  "rules": {
    "failOn": "high",
    "allowlist": []
  }
}
```

---

## Built-in Privacy Rules

| Rule ID | Name | Default Severity | Description |
| :--- | :--- | :--- | :--- |
| `CD001` | `new-third-party-domain` | `medium` | A previously unseen external domain was contacted. |
| `CD002` | `third-party-request-before-consent` | `high` | An outgoing third-party network request was observed before consent. |
| `CD003` | `cookie-created-before-consent` | `high` | A new cookie was created before consent. |
| `CD004` | `storage-write-before-consent` | `high` | A new `localStorage` or `sessionStorage` key was written before consent. |
| `CD005` | `new-external-script` | `medium` | A previously unseen external script was loaded. |
| `CD006` | `external-script-before-consent` | `high` | A new external script was loaded before consent. |
| `CD007` | `cookie-security-downgrade` | `medium` | A cookie's `Secure`, `HttpOnly`, or `SameSite` attribute was weakened. |
| `CD008` | `new-cookie-observed` | `low` | A previously unseen cookie was created after consent. |
| `CD009` | `new-storage-key-observed` | `informational` | A new `localStorage` or `sessionStorage` key was observed after consent. |

---

## Security & Privacy Guarantees

- **Local-First Execution**: ConsentDiff never sends scan results, URLs, or snapshots to any external service.
- **Secret Redaction**: `Authorization`, `Proxy-Authorization`, `Cookie`, and `Set-Cookie` headers and sensitive query parameters (`token`, `access_token`, `auth`, `secret`, `password`, `email`, etc.) are automatically redacted.
- **No Raw Values Stored**: Cookie and storage values are represented using non-reversible SHA-256 prefixes and byte lengths (`valueFingerprint`). Request bodies are never captured by default.
- **SSRF Protection**: Non-HTTP(S) schemes and cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`) are blocked; private IP ranges are blocked unless explicitly enabled.

See [SECURITY.md](SECURITY.md) and [Privacy & Security Model](docs/privacy-model.md) for details.

---

## Documentation

- [Architecture](docs/architecture.md)
- [Installation](docs/installation.md)
- [Configuration](docs/configuration.md)
- [Privacy & Security Model](docs/privacy-model.md)
- [Rules Reference](docs/rules.md)
- [GitHub Actions Integration](docs/github-actions.md)

---

## Contributing & License

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before submitting a pull request.

Licensed under the [MIT License](LICENSE).
