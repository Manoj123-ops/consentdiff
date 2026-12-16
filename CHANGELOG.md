# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-16

### Added
- **Phase 1 (Foundation)**: pnpm + Turborepo monorepo, `@consentdiff/core`, `@consentdiff/snapshot-schema`, and core documentation.
- **Phase 2 (Browser Capture)**: `@consentdiff/network-monitor`, `@consentdiff/storage-monitor`, and `@consentdiff/browser-engine` using isolated Playwright Chromium contexts.
- **Phase 3 (Consent Scenarios)**: `@consentdiff/consent-manager` with configurable actions and transition recording.
- **Phase 4 (Diff Engine)**: `@consentdiff/diff-engine` semantic comparison across domains, requests, cookies, storage, scripts, and pre-consent behavior.
- **Phase 5 (Rules, Reporters & CLI)**: `@consentdiff/rules-engine` (`CD001`–`CD009`), `@consentdiff/reporters` (Terminal, JSON, Markdown, HTML), and `@consentdiff/cli` (`consentdiff` binary).
- **Phase 6 (GitHub Action)**: `@consentdiff/github-action` (`action.yml`) and `.github/workflows/` CI & privacy regression workflows.
- **Phase 7 (Fixtures & E2E Tests)**: 6 local fixture applications and full Playwright E2E regression test suite (`tests/e2e/privacy-regression.test.ts`).
