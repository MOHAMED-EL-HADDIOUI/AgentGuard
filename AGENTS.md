# AgentGuard

**pnpm monorepo** at `@agentguard/*` (packages) + `@agentguard/dashboard` (apps/). Requires **Node ≥20.11** and **pnpm ≥10**.

## CI command (runs everything)

```sh
pnpm install --frozen-lockfile && pnpm run ci
```

`pnpm run ci` expands to: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Order matters — lint and typecheck must pass before test and build.

## Root scripts

| command             | runs                             |
| ------------------- | -------------------------------- |
| `pnpm build`        | `pnpm -r --if-present build`     |
| `pnpm lint`         | `pnpm -r --if-present lint`      |
| `pnpm test`         | `pnpm -r --if-present test`      |
| `pnpm typecheck`    | `pnpm -r --if-present typecheck` |
| `pnpm format`       | `prettier --check .`             |
| `pnpm format:write` | `prettier --write .`             |

## Packages

| package                     | entry                                     | build                                | dev                             |
| --------------------------- | ----------------------------------------- | ------------------------------------ | ------------------------------- |
| `packages/core`             | `src/index.ts` → `runScan()`              | tsup (ESM)                           | —                               |
| `packages/cli`              | `src/index.ts` (Commander)                | tsup (ESM)                           | `pnpm dev` = `tsx src/index.ts` |
| `packages/ci-action`        | `src/index.ts` + `action.yml`             | tsup (ESM)                           | —                               |
| `packages/vscode-extension` | `src/extension.ts`                        | tsup (**CJS**, only non-ESM package) | —                               |
| `packages/desktop`          | _placeholder only_ — no scripts, no build | —                                    | —                               |
| `apps/dashboard`            | Next.js App Router + API routes           | `next build`                         | `pnpm dev` (Next.js on :3000)   |

### CLI dev (no build needed)

```sh
pnpm --filter @agentguard/cli dev -- scan --root .
pnpm --filter @agentguard/cli dev -- scan --json --no-io-benchmark
pnpm --filter @agentguard/cli dev -- fix --dry-run
pnpm --filter @agentguard/cli dev -- doctor
pnpm --filter @agentguard/cli dev -- watch --webhook-url https://example.test/hook
```

### Running a single test file

```sh
pnpm --filter @agentguard/core exec vitest run test/detectors.test.ts
pnpm --filter @agentguard/core exec vitest run -t "git-hooks"
```

### Regenerating the Prisma client

Schema lives at repo root (`prisma/schema.prisma`). After editing it:

```sh
pnpm --filter @agentguard/dashboard prisma:generate
```

## Architecture

- **`@agentguard/core`** exports `runScan()` which creates a `ScanContext`, runs all 20 detectors in parallel (`Promise.all`), then calculates a 0–100 health score.
- Detectors are in `packages/core/src/detectors/*.ts`, registered in `detectors/index.ts` (`allDetectors` array). Each implements `Detector` with `code`, `name`, `description`, `run(context)`.
- Fixes in `packages/core/src/fixes.ts`: `createFixPlan(scanResult)` → `FixAction[]`, `applyFixes()` executes them. Destructive ops require `--yes`.
- API upload (`scan --api-url` / `watch --webhook-url`) sends issue metadata and paths only — never file contents.
- **`@agentguard/core` is aliased** in root `tsconfig.base.json` (path alias) and `vitest.config.ts` (resolve alias) so cross-package imports resolve to source, not dist.

### Adding a new detector

1. Create `packages/core/src/detectors/yourDetector.ts` exporting a `Detector` object.
2. Add it to the `allDetectors` array in `detectors/index.ts`.
3. Add the `code` string to the `DetectorCode` union in `packages/core/src/types.ts`.
4. Add fixture test cases to `packages/core/test/detectors.test.ts`.

### Testing

- **Vitest** everywhere. Core tests use `withFixtureRepo()` (temp dir helpers in `packages/core/test/helpers.ts`).
- Detector tests create minimal fixture repos (temp dirs) and assert expected `detectorCode` values.
- `ci-action`, `vscode-extension`, and `dashboard` test scripts include `--passWithNoTests`.
- **Cross-platform CI matrix** (ubuntu, windows, macos) via `.github/workflows/ci.yml`.

## Config & style

- **Prettier**: 88 width, no trailing commas, double quotes (`prettier.config.mjs`).
- **ESLint**: `@typescript-eslint/recommended-type-checked`, `consistent-type-imports` with `fixStyle: "inline-type-imports"`, `no-floating-promises`.
- **TypeScript**: `moduleResolution: "Bundler"`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- **`.editorconfig`**: LF, 2-space indent, UTF-8.
- Inline type imports (`import { type Foo } from "./x"`) are enforced by lint.
- Config files (`*.config.{js,mjs,ts}`) have type-checking disabled in ESLint.

## Environment variables (dashboard)

| variable                                                                              | purpose                                      |
| ------------------------------------------------------------------------------------- | -------------------------------------------- |
| `DATABASE_URL`                                                                        | PostgreSQL (Prisma)                          |
| `AGENTGUARD_REQUIRE_API_KEY`                                                          | Bearer token enforcement on API writes       |
| `AGENTGUARD_CORS_ORIGINS`                                                             | Comma-separated allowed CORS origins         |
| `AGENTGUARD_RATE_LIMIT_MAX`                                                           | Max requests per window (default 100)        |
| `AGENTGUARD_RATE_LIMIT_WINDOW_MS`                                                     | Rate limit window in ms (default 60000)      |
| `AGENTGUARD_BEHIND_PROXY`                                                             | Set to "true" to trust proxy headers         |
| `AGENTGUARD_TRUSTED_PROXY_HEADER`                                                     | Header for real IP (default x-forwarded-for) |
| `AGENTGUARD_USE_PRISMA`                                                               | Set to "false" to force in-memory store      |
| `LOG_LEVEL`                                                                           | Log verbosity: error/warn/info/debug         |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`, `STRIPE_WEBHOOK_SECRET` | Stripe billing                               |
| `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`                                             | Checkout redirect URLs                       |
| `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `RESEND_API_KEY`                          | Notifications                                |
| `RESEND_FROM_EMAIL`, `AGENTGUARD_TEST_EMAIL`                                          | Email notification config                    |

## Further reading

- `agentguard-build-brief.md` — full product/phase brief.
- `CHANGELOG.md` — Keep a Changelog + Conventional Commits format.
