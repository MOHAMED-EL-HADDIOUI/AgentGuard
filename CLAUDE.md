# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AgentGuard is a pnpm monorepo that scans developer environments for issues that break AI coding agents and CI pipelines. The repository contains:

- **`packages/core`** – the detection engine (`runScan()`), shared types and fix logic.
- **`packages/cli`** – a Commander/CLI wrapper around the core engine.
- **`packages/ci-action`** – a GitHub Action that runs the core engine in CI.
- **`packages/vscode-extension`** – a VS Code extension that runs the engine locally and emits diagnostics.
- **`apps/dashboard`** – a Next.js (App Router) web UI that stores scan results and shows a health score.
- **`prisma/`** – a PostgreSQL schema used by the dashboard.

The repo uses TypeScript 6, Node >20 and pnpm >10.

## Common Commands

All commands are executed from the repository root.

| Command                          | Description                           |
| -------------------------------- | ------------------------------------- |
| `pnpm install --frozen-lockfile` | Bootstrap all workspaces.             |
| `pnpm run ci`                    | Run lint → type‑check → test → build. |
| `pnpm lint`                      | Lint all packages.                    |
| `pnpm typecheck`                 | Compile TypeScript without emitting.  |
| `pnpm test`                      | Run all Vitest tests.                 |
| `pnpm build`                     | Build all packages (tsup).            |
| `pnpm format`                    | Check Prettier formatting.            |
| `pnpm format:write`              | Auto‑format the codebase.             |

### Core CLI (agentguard)

The core executor is exposed by the `packages/cli` binary and is invoked as `<bin> scan …`.

| Command                                                                             | Example                                                         | Description |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------- |
| `pnpm --filter @agentguard/cli dev -- scan --root .`                                | Scan the current repository.                                    |
| `pnpm --filter @agentguard/cli dev -- scan --json --no-io-benchmark`                | JSON‑output scan without IO‑benchmark.                          |
| `pnpm --filter @agentguard/cli dev -- fix --dry-run`                                | Generate a plan of actions without executing them.              |
| `pnpm --filter @agentguard/cli dev -- doctor`                                       | Interactive walk‑through of all failing checks.                 |
| `pnpm --filter @agentguard/cli dev -- watch --webhook-url https://example.com/hook` | Start a daemon that watches for changes and posts to a webhook. |

### Running a Single Test

Vitest is used across the repo. To run a particular test file (or a tagged test) run:

```sh
pnpm --filter @agentguard/core exec vitest run test/detectors.test.ts
pnpm --filter @agentguard/core exec vitest run -t "git-hooks"
```

### Prisma Client

After editing `prisma/schema.prisma` run the following from the dashboard package:

```sh
pnpm --filter @agentguard/dashboard prisma:generate
```

## Detection & Fix Flow

The core engine (`runScan`) performs the following steps:

1. Builds a `ScanContext` from the repository root and environment.
2. Executes all detectors concurrently (`Promise.all`).
3. Flattens results and calculates a 0‑100 health score (weights: critical = 25, high = 15, …, info = 1).
4. Returns `ScanResult` containing detector codes, severities, messages, and repair suggestions.

`packages/core/src/fixes.ts` exposes:

- `createFixPlan(scanResult: ScanResult): FixAction[]` – translates issues to a list of safe actions.
- `applyFixes(fixPlan: FixAction[], {yes: boolean})` – performs the actions; destructive steps require `--yes`.

Interactive `doctor` walks the user through all failures and offers confirmation prompts before applying any fixes.

## Environment Variables (Dashboard)

| Variable                                                       | Purpose                                       |
| -------------------------------------------------------------- | --------------------------------------------- |
| `DATABASE_URL`                                                 | PostgreSQL connection string.                 |
| `AGENTGUARD_REQUIRE_API_KEY`                                   | Enforce Bearer token auth on API writes (on by default; `"false"` allows keyless writes for `org_demo`). |
| `AGENTGUARD_CORS_ORIGINS`                                      | Comma‑separated list of allowed origins.      |
| `LOG_LEVEL`                                                    | Log level (`error`, `warn`, `info`, `debug`). |
| `STRIPE_SECRET_KEY` / `STRIPE_PRICE_PRO` / `STRIPE_PRICE_TEAM` | Stripe billing configuration.                 |
| `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL` / `RESEND_API_KEY` | Notification hooks.                           |

No sensitive data is uploaded unless explicitly opted in.

## Adding a New Detector

1. Create `packages/core/src/detectors/yourDetector.ts` exporting the `Detector` object.
2. Add the detector to the `allDetectors` array in `packages/core/src/detectors/index.ts`.
3. Add its `code` string to the `DetectorCode` union in `packages/core/src/types.ts`.
4. Write fixture tests in `packages/core/test/detectors.test.ts` that create a temporary repo and assert the expected `detectorCode`.

No changes to packaging or CI are required – the monorepo rebuilds automatically.

---

_This concise file aims to give future Claude Code instances immediate context on how to build, test, run scans, and extend the detection engine. External links and highly detailed feature lists are intentionally omitted to keep the guide lightweight._
