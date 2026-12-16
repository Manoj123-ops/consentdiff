# Rules

ConsentDiff evaluates modular privacy rules (`@consentdiff/rules-engine`) against semantic snapshot diffs (`@consentdiff/diff-engine`).

## Built-in Rules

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

## Configuration

- `rules.failOn`: `"critical" | "high" | "medium" | "low" | "informational"`
- `rules.allowlist`: array of domain or key patterns to ignore
- `rules.disabledRules`: array of rule IDs (`"CD001"`) or names to disable
