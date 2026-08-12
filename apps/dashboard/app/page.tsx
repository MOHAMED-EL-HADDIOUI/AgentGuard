import { getSession } from "../lib/auth";
import { getDashboardData } from "../lib/store";

import { DashboardHeader } from "./_components/dashboard-header";
import { MetricCard } from "./_components/metric-card";
import { ReposTable } from "./_components/repos-table";
import { TeamOverview } from "./_components/team-overview";
import { IssueDrillDown } from "./_components/issue-drill-down";
import { CleanestRepos } from "./_components/cleanest-repos";
import { IntegrationsPanels } from "./_components/integrations-panels";

export default async function Home(): Promise<React.ReactElement> {
  const session = await getSession();
  const data = await getDashboardData(session?.orgId);

  if (!data) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] px-6 py-10 text-slate-950 dark:bg-slate-950 dark:text-slate-100">
        <section className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
            AgentGuard
          </p>
          <h1 className="mt-2 text-2xl font-semibold dark:text-slate-100">
            Welcome to AgentGuard
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Scan your developer environment for issues that break AI coding agents and
            CI pipelines.
          </p>
          <ol className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-400">
            <li className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-medium text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                1
              </span>
              <span>
                Install the CLI:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                  npm install -g @agentguard/cli
                </code>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-medium text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                2
              </span>
              <span>
                Create an API key:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                  POST /api/orgs/org_demo/api-keys
                </code>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-medium text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                3
              </span>
              <span>
                Run your first scan:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                  agentguard scan --api-url http://localhost:3000 --repo-name my-project
                </code>
              </span>
            </li>
          </ol>
        </section>
      </div>
    );
  }

  const averageScore = Math.round(
    data.repos.reduce((sum, repo) => sum + repo.healthScore, 0) /
      Math.max(1, data.repos.length)
  );
  const totalOpenIssues = data.repos.reduce((sum, repo) => sum + repo.openIssues, 0);
  const cleanRepos = data.repos.filter((repo) => repo.openIssues === 0).length;

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-950 dark:bg-slate-950 dark:text-slate-100">
      <DashboardHeader plan={data.org.plan} session={session} />

      <section className="mx-auto grid max-w-7xl gap-4 px-6 py-6 md:grid-cols-4">
        <MetricCard
          label="Average health"
          value={`${averageScore}`}
          detail="/100"
          tone="green"
        />
        <MetricCard
          label="Open issues"
          value={`${totalOpenIssues}`}
          detail="across repos"
          tone="amber"
        />
        <MetricCard
          label="Clean repos"
          value={`${cleanRepos}`}
          detail={`${data.repos.length} total`}
          tone="blue"
        />
        <MetricCard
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
        <ReposTable repos={data.repos} />
        <TeamOverview
          averageScore={averageScore}
          orgName={data.org.name}
          plan={data.org.plan}
          repoCount={data.repos.length}
          totalOpenIssues={totalOpenIssues}
        />
      </section>

      <section
        id="issues"
        className="mx-auto grid max-w-7xl gap-6 px-6 pb-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]"
      >
        <IssueDrillDown issues={data.openIssues} />
        <CleanestRepos repos={data.repos} />
      </section>

      <section
        id="integrations"
        className="mx-auto grid max-w-7xl gap-6 px-6 pb-10 md:grid-cols-3"
      >
        <IntegrationsPanels orgId={data.org.id} apiKeyCount={data.apiKeys.length} />
      </section>
    </div>
  );
}
