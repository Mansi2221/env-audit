# Env Audit

[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Env%20Audit-green?style=flat-square&logo=github)](https://github.com/marketplace/actions/env-audit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

A GitHub Action that checks every environment variable used in your code is documented in `.env.example`. Catches undocumented env vars before they cause production incidents.

## Quick Start

```yaml
# .github/workflows/env-audit.yml
name: Env Audit

on: [push, pull_request]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Mansi2221/env-audit@v1
```

Fails CI if any `process.env.X`, `os.environ["X"]`, or equivalent is not in `.env.example`.

## Supported Languages

| Language | Patterns Detected |
|----------|------------------|
| JavaScript/TypeScript | `process.env.VAR`, `process.env["VAR"]` |
| Python | `os.environ["VAR"]`, `os.environ.get("VAR")`, `os.getenv("VAR")` |
| Ruby | `ENV["VAR"]` |
| Go | `os.Getenv("VAR")` |
| Rust | `env::var("VAR")` |
| Deno | `Deno.env.get("VAR")` |

## Inputs

| Input | Description | Default |
|-------|-------------|---------|
| `env-file` | Path to env documentation file | `.env.example` |
| `scan-dirs` | Directories to scan | `src,lib,app,pages,api,server,scripts` |
| `extensions` | File extensions to scan | `js,ts,jsx,tsx,py,rb,go,rs` |
| `ignore-patterns` | Env vars to ignore | `NODE_ENV,HOME,PATH,USER,SHELL,TERM,PWD,LANG` |
| `fail-on-missing` | Fail CI on undocumented vars | `true` |

## Outputs

| Output | Description |
|--------|-------------|
| `missing` | JSON array of undocumented env var names |
| `documented` | JSON array of documented env var names |

## Example Output

```
Found 12 documented env vars in .env.example
Found 15 env vars used in code

Missing from .env.example:
  STRIPE_WEBHOOK_SECRET
    └─ src/api/webhooks.ts
  REDIS_URL
    └─ src/lib/cache.ts
    └─ src/lib/queue.ts

::error::2 undocumented environment variable(s) found. Add them to .env.example.
```

## License

MIT
