# Privacy & Security Model

## Core Principles

1. **Observed Facts vs. Inferred Risks**
   - Snapshots record *what the browser observed* (requests, domains, cookie attributes, storage keys, scripts).
   - Rules infer *potential privacy regressions* from diffs and timing relative to consent.
   - ConsentDiff **never** claims that a scan proves GDPR, CCPA, ePrivacy, or other legal compliance.

2. **Actual vs. Simulated Consent**
   - Every scenario records `consentOrigin` (`simulated-test-action` by default).
   - Automated clicks on consent banners represent test-simulated interactions, not legally valid end-user consent.

3. **Sensitive Data Redaction**
   - `Authorization`, `Proxy-Authorization`, `Cookie`, and `Set-Cookie` headers are redacted (`[REDACTED]`).
   - Sensitive query parameters (`token`, `access_token`, `auth`, `secret`, `password`, `email`, etc.) are redacted.
   - Cookie and storage values are hashed into non-reversible SHA-256 prefixes + byte lengths (`valueFingerprint`), never stored in plaintext.
   - Request bodies are never captured by default (`captureRequestBodies: false`).

4. **SSRF & Target Protection**
   - Only `http:` and `https:` URLs are permitted.
   - Cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`, etc.) are always blocked.
   - Private IP ranges are blocked unless `privacy.allowPrivateNetworks: true` is explicitly configured.

## Browser Instrumentation Limitations

- Browser instrumentation cannot observe server-to-server tracking occurring behind your backend.
- `HttpOnly` cookies cannot be read via `document.cookie`, though they are observed via Playwright's browser context cookie API.
- Dynamic `eval()` or WebAssembly network calls may have limited initiator stack metadata.
