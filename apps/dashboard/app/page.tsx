import { getDashboardData, type IssueRecord } from "../lib/store";

const severityStyles: Record<IssueRecord["severity"], string> = {
  critical: "bg-red-50 text-red-700 ring-red-200",
  high: "bg-orange-50 text-orange-700 ring-orange-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  low: "bg-sky-50 text-sky-700 ring-sky-200",
  info: "bg-slate-50 text-slate-600 ring-slate-200"
};

export default async function Home(): Promise<React.ReactElement> {
  const data = await getDashboardData();

  if (!data) {
    return (
      <main className="min-h-screen bg-[#f6f7f9] px-6 py-10 text-slate-950">
        <section className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm font-medium text-emerald-700">AgentGuard</p>
          <h1 className="mt-2 text-2xl font-semibold">Organization Not Found</h1>
          <p className="mt-3 text-sm text-slate-600">
            Configure an organization or create an API key before uploading scans.
          </p>
        </section>
      </main>
    );
  }
  const averageScore = Math.round(
    data.repos.reduce((sum, repo) => sum + repo.healthScore, 0) /
      Math.max(1, data.repos.length)
  );
  const totalOpenIssues = data.repos.reduce((sum, repo) => sum + repo.openIssues, 0);
  const cleanRepos = data.repos.filter((repo) => repo.openIssues === 0).length;
  const integrationStatus = {
    slack: process.env["SLACK_WEBHOOK_URL"] ? "configured" : "not configured",
    discord: process.env["DISCORD_WEBHOOK_URL"] ? "configured" : "not configured",
    email: process.env["RESEND_API_KEY"] ? "configured" : "not configured"
  };

  return (
    <main className="min-h-screen bg-[#f6f7f9] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-medium text-emerald-700">AgentGuard</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-normal">
              Repository Health
            </h1>
          </div>
          <nav className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <a className="rounded-md px-3 py-2 hover:bg-slate-100" href="#repos">
              Repos
            </a>
            <a className="rounded-md px-3 py-2 hover:bg-slate-100" href="#issues">
              Issues
            </a>
            <a className="rounded-md px-3 py-2 hover:bg-slate-100" href="#integrations">
              Integrations
            </a>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 font-medium text-emerald-800">
              {data.org.plan}
            </span>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-4 px-6 py-6 md:grid-cols-4">
        <Metric
          label="Average health"
          value={`${averageScore}`}
          detail="/100"
          tone="green"
        />
        <Metric
          label="Open issues"
          value={`${totalOpenIssues}`}
          detail="across repos"
          tone="amber"
        />
        <Metric
          label="Clean repos"
          value={`${cleanRepos}`}
          detail={`${data.repos.length} total`}
          tone="blue"
        />
        <Metric
          label="Latest scans"
          value={`${data.recentScans.length}`}
          detail="stored locally"
          tone="slate"
        />
      </section>

      <section
        id="repos"
        className="mx-auto grid max-w-7xl gap-6 px-6 pb-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]"
      >
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold">Repositories</h2>
              <p className="mt-1 text-sm text-slate-500">
                Health scores from CLI, CI, daemon, and IDE scans.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-medium">Repository</th>
                  <th className="px-5 py-3 font-medium">Provider</th>
                  <th className="px-5 py-3 font-medium">Health</th>
                  <th className="px-5 py-3 font-medium">Trend</th>
                  <th className="px-5 py-3 font-medium">Open</th>
                  <th className="px-5 py-3 font-medium">Last scan</th>
                </tr>
              </thead>
              <tbody>
                {data.repos.map((repo) => (
                  <tr key={repo.id} className="border-t border-slate-100">
                    <td className="px-5 py-4 font-medium">{repo.name}</td>
                    <td className="px-5 py-4 text-slate-600">{repo.provider}</td>
                    <td className="px-5 py-4">
                      <Score value={repo.healthScore} />
                    </td>
                    <td className="px-5 py-4">
                      <Trend values={repo.trend} />
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-medium text-slate-900">
                        {repo.openIssues}
                      </span>
                      {repo.criticalIssues > 0 ? (
                        <span className="ml-2 text-red-700">
                          {repo.criticalIssues} critical
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {repo.lastScanAt ? formatDate(repo.lastScanAt) : "never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold">Team Overview</h2>
          <div className="mt-5 flex items-end gap-3">
            <span className="text-5xl font-semibold text-emerald-700">
              {averageScore}
            </span>
            <span className="pb-2 text-sm text-slate-500">health score</span>
          </div>
          <div className="mt-5 h-2 rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-emerald-600"
              style={{ width: `${averageScore}%` }}
            />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-slate-500">Org</dt>
              <dd className="mt-1 font-medium">{data.org.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Plan</dt>
              <dd className="mt-1 font-medium">{data.org.plan}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Repos</dt>
              <dd className="mt-1 font-medium">{data.repos.length}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Open issues</dt>
              <dd className="mt-1 font-medium">{totalOpenIssues}</dd>
            </div>
          </dl>
        </aside>
      </section>

      <section
        id="issues"
        className="mx-auto grid max-w-7xl gap-6 px-6 pb-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]"
      >
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold">Issue Drill-Down</h2>
            <p className="mt-1 text-sm text-slate-500">
              File paths and detector metadata only. File contents are not uploaded.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {data.openIssues.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                No open issues in the latest stored scans.
              </p>
            ) : (
              data.openIssues.map((issue) => (
                <article key={issue.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ${severityStyles[issue.severity]}`}
                    >
                      {issue.severity}
                    </span>
                    <span className="font-medium">{issue.code}</span>
                    <span className="text-sm text-slate-500">
                      {issue.filePath ?? "repository"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{issue.message}</p>
                  {issue.recommendation ? (
                    <p className="mt-2 text-sm text-slate-500">
                      {issue.recommendation}
                    </p>
                  ) : null}
                </article>
              ))
            )}
          </div>
        </div>

        <aside className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold">Cleanest Repos</h2>
          <ol className="mt-4 space-y-3 text-sm">
            {data.repos
              .slice()
              .sort((left, right) => right.healthScore - left.healthScore)
              .slice(0, 5)
              .map((repo, index) => (
                <li key={repo.id} className="flex items-center justify-between gap-3">
                  <span className="truncate">
                    {index + 1}. {repo.name}
                  </span>
                  <span className="font-medium text-emerald-700">
                    {repo.healthScore}
                  </span>
                </li>
              ))}
          </ol>
        </aside>
      </section>

      <section
        id="integrations"
        className="mx-auto grid max-w-7xl gap-6 px-6 pb-10 md:grid-cols-3"
      >
        <Panel title="Integrations">
          <StatusRow label="GitHub App" status="API ready" />
          <StatusRow label="Slack webhook" status={integrationStatus.slack} />
          <StatusRow label="Discord webhook" status={integrationStatus.discord} />
          <StatusRow label="Email alerts" status={integrationStatus.email} />
        </Panel>
        <Panel title="API Keys">
          <p className="text-sm text-slate-600">
            CLI and CI uploads accept Bearer tokens at <code>/api/scans</code>.
          </p>
          <p className="mt-3 text-sm text-slate-500">
            {data.apiKeys.length} active key{data.apiKeys.length === 1 ? "" : "s"}.
            Create one with <code>/api/orgs/{data.org.id}/api-keys</code>.
          </p>
        </Panel>
        <Panel title="Billing">
          <p className="text-sm text-slate-600">
            Free, Pro, Team, and Enterprise plans are represented in the schema.
          </p>
          <p className="mt-3 text-sm text-slate-500">
            Stripe checkout is enabled when price IDs and a secret key are configured.
          </p>
        </Panel>
      </section>
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
  tone
}: {
  label: string;
  value: string;
  detail: string;
  tone: "green" | "amber" | "blue" | "slate";
}): React.ReactElement {
  const tones = {
    green: "text-emerald-700",
    amber: "text-amber-700",
    blue: "text-sky-700",
    slate: "text-slate-700"
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <div className="mt-3 flex items-end gap-2">
        <span className={`text-3xl font-semibold ${tones[tone]}`}>{value}</span>
        <span className="pb-1 text-sm text-slate-500">{detail}</span>
      </div>
    </div>
  );
}

function Score({ value }: { value: number }): React.ReactElement {
  const color =
    value >= 90 ? "bg-emerald-600" : value >= 70 ? "bg-amber-500" : "bg-red-600";

  return (
    <div className="flex min-w-28 items-center gap-3">
      <span className="w-8 font-medium">{value}</span>
      <div className="h-2 flex-1 rounded-full bg-slate-100">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Trend({ values }: { values: number[] }): React.ReactElement {
  const trend = values.length > 0 ? values : [100];

  return (
    <div className="flex h-8 items-end gap-1" aria-label={`Trend ${trend.join(", ")}`}>
      {trend.map((value, index) => (
        <span
          key={`${value}-${index}`}
          className="w-2 rounded-sm bg-sky-500"
          style={{ height: `${Math.max(10, value)}%` }}
        />
      ))}
    </div>
  );
}

function Panel({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function StatusRow({
  label,
  status
}: {
  label: string;
  status: string;
}): React.ReactElement {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-3 text-sm last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className="font-medium text-slate-900">{status}</span>
    </div>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
