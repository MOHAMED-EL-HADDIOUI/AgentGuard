# Development

AgentGuard is a pnpm workspace. Install dependencies once from the repository
root, then use recursive scripts to verify every package.

```sh
pnpm install
pnpm run ci
```

## Checks

- `pnpm lint` runs ESLint for each workspace package.
- `pnpm typecheck` runs TypeScript without emitting build output.
- `pnpm test` runs Vitest where tests exist.
- `pnpm build` produces package and app build artifacts.

## Phase Checkpoints

The build brief requires a checkpoint at the end of every phase. Each checkpoint
must include tests run, deviations from the brief, and a changelog update.

## Local Dashboard

```sh
pnpm --filter @agentguard/dashboard dev
```

Then upload a local scan:

```sh
pnpm --filter @agentguard/cli dev -- scan --api-url http://localhost:3000 --repo-name local-workspace
```

The development store is process-local and resets when the Next.js server
restarts. To exercise API-key auth locally:

```sh
curl -X POST http://localhost:3000/api/orgs/org_demo/api-keys `
  -H "content-type: application/json" `
  -d "{\"name\":\"local-cli\"}"
```

Then pass the returned token to the CLI:

```sh
pnpm --filter @agentguard/cli dev -- scan --api-url http://localhost:3000 --api-key ag_xxx --repo-name local-workspace
```

For durable persistence, set `DATABASE_URL`, generate Prisma Client from
`prisma/schema.prisma`, and run the dashboard with `AGENTGUARD_USE_PRISMA` unset
or set to `true`.
