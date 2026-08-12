# Hosting the AgentGuard Dashboard

## Prerequisites

- Node >= 20.11, pnpm >= 10
- PostgreSQL (any managed provider works)
- The `@agentguard/core` dist build (the Next bundler resolves core from
  `packages/core/dist/index.js` — see AGENTS.md)

## Deploy steps

1. Create a database and set `DATABASE_URL`.

2. Apply migrations:

```sh
pnpm --filter @agentguard/dashboard prisma:generate
pnpm --filter @agentguard/dashboard prisma:migrate
```

`prisma:migrate` runs `prisma migrate deploy` against `prisma/migrations/`
(the initial schema is `0001_init`).

3. Build core first, then the dashboard:

```sh
pnpm --filter @agentguard/core build
pnpm --filter @agentguard/dashboard build
pnpm --filter @agentguard/dashboard start
```

## Environment

| variable | purpose |
| --- | --- |
| `DATABASE_URL` + `AGENTGUARD_USE_PRISMA` | Use Prisma/PostgreSQL only when `DATABASE_URL` is set and `AGENTGUARD_USE_PRISMA !== "false"`. Otherwise an in-memory store is used that resets on restart — never run production on it. |
| `AGENTGUARD_REQUIRE_API_KEY` | Bearer enforcement on API writes. **Enabled by default**; set to `"false"` to allow keyless writes scoped to the default org (`org_demo`). |
| `AGENTGUARD_CORS_ORIGINS` | Comma-separated allowed browser origins. Defaults: `http://localhost:3000`, `agentguard.dev` and subdomains. |
| `AGENTGUARD_RATE_LIMIT_MAX`, `AGENTGUARD_RATE_LIMIT_WINDOW_MS` | API rate limit (default 100 requests / 60 s). |
| `AGENTGUARD_BEHIND_PROXY` (`"true"`), `AGENTGUARD_TRUSTED_PROXY_HEADER` | Trust proxy IP headers (`x-forwarded-for` by default) for rate limiting. |
| `LOG_LEVEL` | Logger verbosity: error/warn/info/debug. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` | Billing. Webhook requires a real Stripe secret (no test mode). |
| `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Notifications. |
| `AGENTGUARD_TEST_EMAIL` | Fallback recipient for email notifications and the weekly digest. |

## Operational notes

- The dashboard is a single-org (`org_demo`) app. OAuth/Supabase Auth is not
  implemented yet — API keys are the only authentication surface.
- Weekly digest: `POST /api/notifications/digest` with a Bearer token and an
  optional `{"orgId", "target"}` body. Requires `RESEND_API_KEY` and either a
  `target` or `AGENTGUARD_TEST_EMAIL`. Run it from a cron job.
- API writes (scans, repos, issues, keys) accept Bearer tokens. CLI uploads:
  `agentguard scan --api-url <host> --api-key <key> --repo-name <name>`.
- The dashboard never receives file contents from the CLI — only issue metadata
  and paths (product rule, docs/architecture.md).

## Local verification

```sh
pnpm --filter @agentguard/dashboard test        # unit/route tests
pnpm --filter @agentguard/dashboard test:e2e    # Playwright (chromium) — boots next dev on :3417
```

`test:e2e` launches its own dev server with `AGENTGUARD_REQUIRE_API_KEY=false`
and covers: seeded-data rendering, scan upload → repo row, and payload
validation. Install the browser once with
`pnpm --filter @agentguard/dashboard exec playwright install chromium`.

## Publishing the npm packages

```sh
pnpm run publish:package -- @agentguard/core     # publish in dependency order:
pnpm run publish:package -- @agentguard/cli      #   core → cli → ci-action
pnpm run publish:package -- @agentguard/ci-action
```

Add `--dry-run` to stage and print the manifest without uploading.
The script (`scripts/publish-package.mjs`) builds, packs, rewrites `workspace:`
dependencies to real versions (pnpm packs them unresolved — pnpm/pnpm#8996),
and publishes a clean manifest via npm. Do not use `npm publish` directly on
the source packages.