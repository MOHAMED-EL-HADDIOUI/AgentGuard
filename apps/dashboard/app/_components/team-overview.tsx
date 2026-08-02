import { type Plan } from "../../lib/store";

export function TeamOverview({
  averageScore,
  orgName,
  plan,
  repoCount,
  totalOpenIssues
}: {
  averageScore: number;
  orgName: string;
  plan: Plan;
  repoCount: number;
  totalOpenIssues: number;
}): React.ReactElement {
  const hasData = repoCount > 0;

  return (
    <aside
      aria-label="Team overview"
      className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold dark:text-slate-100">Team Overview</h2>
      {hasData ? (
        <>
          <div className="mt-5 flex items-end gap-3">
            <span className="text-5xl font-semibold text-emerald-700 dark:text-emerald-400">
              {averageScore}
            </span>
            <span className="pb-2 text-sm text-slate-500 dark:text-slate-400">
              health score
            </span>
          </div>
          <div className="mt-5 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-2 rounded-full bg-emerald-600 dark:bg-emerald-500"
              style={{ width: `${averageScore}%` }}
            />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Org</dt>
              <dd className="mt-1 font-medium dark:text-slate-200">{orgName}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Plan</dt>
              <dd className="mt-1 font-medium dark:text-slate-200">{plan}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Repos</dt>
              <dd className="mt-1 font-medium dark:text-slate-200">{repoCount}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Open issues</dt>
              <dd className="mt-1 font-medium dark:text-slate-200">
                {totalOpenIssues}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <div className="mt-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No data yet. Run a scan to populate your dashboard.
          </p>
          <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
            Use{" "}
            <code className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">
              agentguard scan --api-url=http://localhost:3000 --repo-name my-project
            </code>{" "}
            from your terminal.
          </p>
        </div>
      )}
    </aside>
  );
}
