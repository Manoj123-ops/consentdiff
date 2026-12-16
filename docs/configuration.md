# Configuration

ConsentDiff supports `consentdiff.config.json`, `consentdiff.config.ts`, `consentdiff.config.mjs`, and `consentdiff.config.js`.

## Example (`consentdiff.config.json`)

```json
{
  "target": "http://localhost:3000",
  "scenarios": [
    {
      "name": "no-consent",
      "actions": []
    },
    {
      "name": "analytics-consent",
      "actions": [
        { "type": "click", "selector": "#accept-analytics" }
      ],
      "waitAfterActionsMs": 1500
    }
  ],
  "browser": {
    "engine": "chromium",
    "headless": true
  },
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

All configuration is validated at load time with Zod (`validateConfig` in `@consentdiff/core`).
