# GitHub Actions Integration

ConsentDiff provides `@consentdiff/github-action` (`packages/github-action/action.yml`) and a reference workflow in `.github/workflows/privacy-regression.yml`.

## Example Usage

```yaml
name: Privacy Regression Test

on:
  pull_request:

permissions:
  contents: read

jobs:
  privacy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: pnpm install
      - run: pnpm --filter @consentdiff/browser-engine exec playwright install chromium
      - name: Start app & run ConsentDiff
        run: |
          pnpm --filter @consentdiff/cli exec consentdiff scan \
            --url http://localhost:3000 \
            --baseline consentdiff-baseline.json \
            --format html \
            --output consentdiff-report.html
```

The action writes a Markdown summary to `$GITHUB_STEP_SUMMARY`, exports `findings-count`, `exceeded-threshold`, and `report-path` outputs, and exits with code `1` if findings meet or exceed `fail-on`.
