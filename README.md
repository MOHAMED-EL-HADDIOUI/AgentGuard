<p align="center">
  <img src="assets/logo.svg" alt="AgentGuard logo" width="128" />
</p>

<h1 align="center">AgentGuard</h1>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AgentGuard">
    <img src="https://img.shields.io/badge/GitHub-MOHAMED--EL--HADDIOUI%2FAgentGuard-181717?logo=github&logoColor=white" alt="GitHub repository" />
  </a>
  <a href="https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/">
    <img src="https://img.shields.io/badge/LinkedIn-Mohamed%20El%20Haddioui-0A66C2?logo=linkedin&logoColor=white" alt="LinkedIn profile" />
  </a>
</p>

AgentGuard scans developer environments for the silent local issues that break AI
coding agents and CI pipelines.

This repository contains a local-first MVP implementation from
`agentguard-build-brief.md`:

- `@agentguard/core` detection engine with the full detector set from Phases 1
  and 2.
- `agentguard` CLI commands for `scan`, `fix`, `doctor`, and `watch`.
- Next.js dashboard/API routes backed by a Prisma/PostgreSQL adapter with an
  in-memory local development fallback.
- GitHub Action wrapper with CI summaries and optional pull-request comments.
- VSCode-compatible extension for workspace scans, diagnostics, and quick fixes.
- Prisma schema matching the planned hosted database model.

## Development

```sh
pnpm install
pnpm run ci
```

## CLI

```sh
pnpm --filter @agentguard/cli dev -- scan --root .
pnpm --filter @agentguard/cli dev -- scan --json --no-io-benchmark
pnpm --filter @agentguard/cli dev -- fix --dry-run
pnpm --filter @agentguard/cli dev -- doctor
pnpm --filter @agentguard/cli dev -- watch --webhook-url https://example.test/hook
```

Use `scan --api-url <url> --api-key <key> --repo-name <name>` to upload scan
metadata to the dashboard API. AgentGuard sends issue metadata, paths, and
hash-free scan data only; it does not upload file contents.

## Workspace

- `packages/core` - shared detection engine package
- `packages/cli` - command-line interface package
- `packages/ci-action` - GitHub Action entrypoint package
- `packages/vscode-extension` - VSCode-compatible extension package
- `packages/desktop` - Tauri desktop app placeholder for the stretch phase
- `apps/dashboard` - Next.js dashboard application
- `prisma` - database schema
- `docs` - product and engineering docs

## Hosted Integrations

The dashboard runs locally without external credentials. When configured, it can
use:

- `DATABASE_URL` plus a generated `@prisma/client` for PostgreSQL persistence.
- `AGENTGUARD_REQUIRE_API_KEY` (bearer token enforcement on API writes, **on by
  default**; set `"false"` for keyless local development).
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`, and
  `STRIPE_WEBHOOK_SECRET` for checkout and subscription webhooks.
- `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, or `RESEND_API_KEY` for test
  notifications.

See `docs/hosting.md` for deployment, migrations, the weekly digest endpoint,
and publishing the npm packages.

OAuth/Supabase Auth and the stretch Tauri desktop shell still need production
provider setup before launch.
