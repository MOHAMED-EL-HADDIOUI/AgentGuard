# AgentGuard

**pnpm monorepo** at `@agentguard/*` (packages) + `@agentguard/dashboard` (apps/). Requires **Node ≥20.11** and **pnpm ≥10** (`pnpm@10.25.0`).

## Verify the whole repo (CI gate)

```sh
pnpm install --frozen-lockfile
pnpm run ci   # = pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Order matters — lint/typecheck gate test/build. All root scripts are `pnpm -r --if-present <script>`.

## Packages

| package                     | entry                                     | build                          | dev                                |
| --------------------------- | ----------------------------------------- | ------------------------------ | ---------------------------------- |
| `packages/core`             | `src/index.ts` → `runScan()`              | tsup ESM                       | —                                  |
| `packages/cli`              | `src/index.ts` (Commander)                | tsup ESM                       | `pnpm dev` = `tsx src/index.ts`    |
| `packages/ci-action`        | `src/index.ts` + `action.yml`             | tsup ESM                       | —                                  |
| `packages/vscode-extension` | `src/extension.ts`                        | tsup **CJS** `--external vscode` (only CJS package) | —    |
| `packages/desktop`          | placeholder only — no scripts, no build   | —                              | —                                  |
| `apps/dashboard`            | Next.js App Router + API routes           | `next build`                   | `pnpm --filter @agentguard/dashboard dev` (port 3000) |

Dashboard gotcha: **Turbopack cannot resolve core's source imports** (`.js`-extension imports of `.ts` files, e.g. `./context.js`). `next.config.ts` therefore aliases `@agentguard/core` to `packages/core/dist/index.js` (the built artifact) via `turbopack.resolveAlias` — build core first: `pnpm --filter @agentguard/core build`, and rebuild it after core source changes. Tests/typecheck still resolve core from source via tsconfig paths + vitest alias, so they need no dist.

### CLI dev (no build needed)

```sh
pnpm --filter @agentguard/cli dev -- scan --root .
pnpm --filter @agentguard/cli dev -- scan --json --no-io-benchmark
pnpm --filter @agentguard/cli dev -- fix --dry-run
pnpm --filter @agentguard/cli dev -- doctor
pnpm --filter @agentguard/cli dev -- watch --webhook-url https://example.test/hook
```

`--io-benchmark` (disk I/O smoke) is slow/noisy — tests and local runs pass `--no-io-benchmark`.

### Running one test file / one case

```sh
pnpm --filter @agentguard/core exec vitest run test/detectors.test.ts
pnpm --filter @agentguard/core exec vitest run -t "git-hooks"
```

### Dashboard E2E (Playwright, bootstraps its own dev server on :3417)

```sh
pnpm --filter @agentguard/dashboard exec playwright install chromium   # once
pnpm --filter @agentguard/dashboard test:e2e
```

The config runs `next dev` with `AGENTGUARD_REQUIRE_API_KEY=false` and tests
seeded rendering, scan upload → repo row, and 400 validation.

### Publishing npm packages (never `npm publish` directly)

```sh
pnpm run publish:package -- @agentguard/core     # order: core → cli → ci-action
pnpm run publish:package -- @agentguard/cli --dry-run
```

`scripts/publish-package.mjs` builds, packs, rewrites `workspace:` deps to real
versions (pnpm packs them unresolved — pnpm/pnpm#8996), and publishes via npm
with `--access public`.

### Regenerating the Prisma client

Schema lives at repo root (`prisma/schema.prisma`). After editing it:

```sh
pnpm --filter @agentguard/dashboard prisma:generate
```

## Architecture

- **`@agentguard/core`** is aliased to **source** (not dist) everywhere: path alias in `tsconfig.base.json`, resolve alias in root `vitest.config.ts`. Cross-package imports resolve without building.
- `runScan()` builds a `ScanContext`, runs all **20 detectors** in parallel via `Promise.all`, then `calculateHealthScore()` (core/src/scoring.ts): severity penalties critical=25 … info=1, **capped at 30 per detector**. Includes `FalsePositiveReducer` (core/src/ml/) that adjusts severities.
- Detectors live in `packages/core/src/detectors/*.ts`, registered in `detectors/index.ts` (`allDetectors` array).
- Fixes in `packages/core/src/fixes.ts`: `createFixPlan()` → `FixAction[]`, `applyFixes()`; confirmation-required actions bypassed with `--yes`.
- CLI API/webhook upload (`scan --api-url` / `watch --webhook-url`) sends **issue metadata and paths only — never file contents**. This is a product rule (docs/architecture.md); keep it that way.

### Adding a new detector

1. Create `packages/core/src/detectors/yourDetector.ts` exporting a `Detector`.
2. Add it to `allDetectors` in `detectors/index.ts` (and re-export).
3. Add its `code` to the `DetectorCode` union in `packages/core/src/types.ts`.
4. Add fixture tests to `packages/core/test/detectors.test.ts` (temp-dir helpers in `test/helpers.ts`); CLI tests build the Commander CLI in-process (`test/cli-smoke.test.ts`, `test/integration.test.ts`) — no spawning, no build needed.

## Config & style

- Prettier: 88 width, semicolons, double quotes, no trailing commas (`prettier.config.mjs`); `pnpm format` / `pnpm format:write` check/write.
- ESLint: type-checked config; `consistent-type-imports` with `fixStyle: "inline-type-imports"` (use `import { type Foo } from`), `no-floating-promises`; config files have type-checking disabled.
- TS: `moduleResolution: "Bundler"`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, strict.
- Tests are vitest; dashboard/ci-action/vscode-extension test scripts use `--passWithNoTests`.

## Dashboard environment (verified in `lib/*` and `middleware.ts`)

| variable | purpose |
| --- | --- |
| `DATABASE_URL` + `AGENTGUARD_USE_PRISMA` | Prisma/PostgreSQL; in-memory store is used unless `DATABASE_URL` is set **and** `AGENTGUARD_USE_PRISMA !== "false"`. In-memory state resets on server restart. |
| `AGENTGUARD_REQUIRE_API_KEY` | Bearer enforcement on API writes; **enabled unless explicitly `"false"`** (note: opposite default of README's wording). With `"false"` and no token, requests authenticate anonymously as the default org (`org_demo`). |
| `AGENTGUARD_CORS_ORIGINS` | Comma-separated allowed origins |
| `AGENTGUARD_RATE_LIMIT_MAX`, `AGENTGUARD_RATE_LIMIT_WINDOW_MS` | Rate limiting defaults 100 req / 60 000 ms |
| `AGENTGUARD_BEHIND_PROXY` (`"true"`), `AGENTGUARD_TRUSTED_PROXY_HEADER` | Trust proxy IP headers (default `x-forwarded-for`) |
| `LOG_LEVEL` | logger verbosity error/warn/info/debug (not `AGENTGUARD_LOG_LEVEL`) |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` | Billing; `STRIPE_PRO_PRICE_ID` / `STRIPE_TEAM_PRICE_ID` accepted as legacy aliases for price IDs |
| `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `AGENTGUARD_TEST_EMAIL` | Notifications |

## Operational notes

- `.github/workflows/ci.yml` (3-OS matrix: lint → typecheck → test → build) is **deleted in the working tree but still in git** — `git restore .github/workflows/ci.yml` to re-enable CI. Same for `CHANGELOG.md` / `CLAUDE.md` / `agentguard-build-brief.md` (deleted uncommitted; `git show HEAD:<file>`).
- This repo sits inside **OneDrive** — running the CLI scan on the repo itself will (correctly) report cloud-sync issues.
- Deeper docs: `docs/development.md`, `docs/architecture.md`, `docs/detectors.md`, `docs/api.md`, `docs/ci.md`, `docs/cli.md`, `docs/hosting.md`.