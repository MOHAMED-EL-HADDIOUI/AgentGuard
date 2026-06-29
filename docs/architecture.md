# Architecture

AgentGuard is organized around a shared TypeScript core package used by local
and hosted entrypoints.

```text
CLI / daemon / CI / IDE
        |
        v
@agentguard/core
        |
        v
local filesystem metadata
```

The CLI, daemon-style watcher, CI action, and VSCode extension call the same
`runScan` API. The dashboard API accepts scan uploads as metadata and stores
them behind a storage adapter. Local development uses an in-memory adapter;
production can use Prisma/PostgreSQL by setting `DATABASE_URL` and generating
`@prisma/client`.

Stripe checkout/webhooks, API-key authentication, and Slack/Discord/Resend test
notifications are wired through provider modules that stay inactive unless their
environment variables are configured. OAuth/Supabase Auth remains a production
integration boundary.

The core privacy rule is that local scans must not send file contents to hosted
services unless the user explicitly opts into that behavior.
