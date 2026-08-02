import { Panel, StatusRow } from "./panel";

export function IntegrationsPanels({
  orgId,
  apiKeyCount
}: {
  orgId: string;
  apiKeyCount: number;
}): React.ReactElement {
  const integrationStatus = {
    slack: process.env["SLACK_WEBHOOK_URL"] ? "configured" : "not configured",
    discord: process.env["DISCORD_WEBHOOK_URL"] ? "configured" : "not configured",
    email: process.env["RESEND_API_KEY"] ? "configured" : "not configured"
  };

  return (
    <>
      <Panel title="Integrations">
        <StatusRow label="GitHub App" status="API ready" />
        <StatusRow label="Slack webhook" status={integrationStatus.slack} />
        <StatusRow label="Discord webhook" status={integrationStatus.discord} />
        <StatusRow label="Email alerts" status={integrationStatus.email} />
      </Panel>
      <Panel title="API Keys">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          CLI and CI uploads accept Bearer tokens at <code>/api/scans</code>.
        </p>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          {apiKeyCount} active key{apiKeyCount === 1 ? "" : "s"}. Create one with{" "}
          <code>/api/orgs/{orgId}/api-keys</code>.
        </p>
      </Panel>
      <Panel title="Billing">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Free, Pro, Team, and Enterprise plans are represented in the schema.
        </p>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          Stripe checkout is enabled when price IDs and a secret key are configured.
        </p>
      </Panel>
    </>
  );
}
