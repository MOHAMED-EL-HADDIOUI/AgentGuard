# API Contract

The dashboard exposes the API surface from the build brief. It uses the
in-memory development store by default and switches to Prisma/PostgreSQL when
`DATABASE_URL` and a generated `@prisma/client` are available.

Bearer tokens are required for scan and repo write routes by default. Set
`AGENTGUARD_REQUIRE_API_KEY=false` to allow keyless writes scoped to the default
org (`org_demo`) for local development.

## Scan Upload

`POST /api/scans`

Accepts a `ScanResult` with optional upload metadata:

```json
{
  "root": "/repo",
  "startedAt": "2026-06-28T00:00:00.000Z",
  "finishedAt": "2026-06-28T00:00:01.000Z",
  "healthScore": 92,
  "issues": [],
  "repoName": "agentguard",
  "source": "cli"
}
```

The API stores issue code, severity, message, recommendation, and file path. It
does not accept or persist file contents.

## Repository and Health

- `POST /api/repos`
- `GET /api/repos/:id/scans`
- `GET /api/repos/:id/health`
- `GET /api/orgs/:id/overview`

## API Keys

`POST /api/orgs/:id/api-keys`

```json
{ "name": "ci" }
```

The response includes the plaintext token once. The store persists only a SHA-256
hash and a short preview.

`GET /api/orgs/:id/api-keys` lists key metadata.

## Issue Workflow

`POST /api/issues/:id/resolve`

```json
{ "status": "fixed" }
```

Valid statuses are `open`, `fixed`, and `ignored`.

## Billing and Notifications

- `POST /api/billing/checkout`
- `POST /api/billing/webhook`
- `POST /api/notifications/test`

Checkout creates a Stripe subscription session when `STRIPE_SECRET_KEY` and the
matching price ID env var are set. Webhooks verify `STRIPE_WEBHOOK_SECRET` when
present and update the org plan for supported subscription events.

Notification tests deliver through Slack/Discord webhooks or Resend email when
credentials are configured; otherwise they return deterministic local responses.
