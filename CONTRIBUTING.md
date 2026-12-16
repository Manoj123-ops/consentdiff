# Contributing to ConsentDiff

Thank you for your interest in contributing to ConsentDiff!

## Development Setup

### Prerequisites

- Node.js `>= 20.0.0`
- pnpm `>= 9.0.0`

### Local Workflow

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

## Architecture Principles

1. **Observed facts vs. inferred risks**: Keep raw browser observations strictly separate from rule-based risk classifications.
2. **No legal compliance claims**: Never claim that a scan proves GDPR, CCPA, ePrivacy, or other legal compliance.
3. **Security & privacy first**: Never persist raw auth tokens, passwords, authorization headers, raw request bodies, or sensitive cookie values.
4. **Deterministic snapshots**: Normalize volatile timestamps and random identifiers so diffs remain reproducible in CI.
5. **Local-first testing**: All automated tests must run against controlled local fixtures rather than live third-party trackers.

## Pull Request Guidelines

- Keep modules focused and independent.
- Add or update unit tests (Vitest) for any behavioral changes.
- Ensure `pnpm typecheck` and `pnpm test` pass before opening a PR.
- Use conventional commit messages (e.g., `feat(core): add redaction policy`, `fix(schema): normalize cookie domains`).
