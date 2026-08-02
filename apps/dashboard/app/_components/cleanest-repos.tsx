import type { DashboardData } from "../../lib/store";

export function CleanestRepos({
  repos
}: {
  repos: DashboardData["repos"];
}): React.ReactElement {
  const ranked = repos
    .slice()
    .sort((left, right) => right.healthScore - left.healthScore)
    .slice(0, 5);

  return (
    <aside
      aria-label="Cleanest repositories"
      className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
    >
      <h2 className="text-base font-semibold dark:text-slate-100">Cleanest Repos</h2>
      {ranked.length === 0 ? (
        <div className="mt-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No repository data yet.
          </p>
          <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
            Run{" "}
            <code className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">
              agentguard scan --api-url=http://localhost:3000 --repo-name my-project
            </code>{" "}
            from your terminal.
          </p>
        </div>
      ) : (
        <ol className="mt-4 space-y-3 text-sm">
          {ranked.map((repo) => (
            <li key={repo.id} className="flex items-center justify-between gap-3">
              <span className="truncate dark:text-slate-300">{repo.name}</span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {repo.healthScore}
              </span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
