# Security Policy

## Security Model Overview

ConsentDiff is a local-first privacy regression testing framework. It is designed to inspect web applications that you own or are explicitly authorized to test.

### Core Security Guarantees

1. **No External Telemetry**: ConsentDiff does not send collected snapshots, URLs, or scan reports to any external service.
2. **Sensitive Data Redaction**:
   - `Authorization`, `Proxy-Authorization`, `Cookie`, and `Set-Cookie` headers are never stored in raw form.
   - Passwords, authentication tokens, and form inputs are never collected.
   - Request bodies are not captured by default.
   - Sensitive query parameters (e.g., `token`, `access_token`, `auth`, `secret`, `password`, `code`, `session`, `email`) are redacted according to configurable redaction policies.
   - Cookie and storage values are represented via non-reversible SHA-256 fingerprints/lengths rather than raw secrets.
3. **Target Validation / SSRF Protection**:
   - ConsentDiff validates target URLs before launching browser instrumentation.
   - Cloud metadata endpoints (e.g., `169.254.169.254`, `metadata.google.internal`) are blocked by default.
   - Private network IP ranges are blocked when scanning untrusted external targets unless explicitly authorized for local/dev testing.

## Reporting a Vulnerability

Please do not report security vulnerabilities through public GitHub issues. Contact the maintainers privately with reproduction steps, affected packages, and potential impact.
