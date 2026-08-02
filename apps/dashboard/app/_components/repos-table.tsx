import type { DashboardData } from "../../lib/store";
import { ScoreBar } from "./score-bar";
import { TrendChart } from "./trend-chart";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function ReposTable({
  repos
}: {
  repos: DashboardData["repos"];
}): React.ReactElement {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
        <div>
          <h2 className="text-base font-semibold dark:text-slate-100">Repositories</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Health scores from CLI, CI, daemon, and IDE scans.
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table
          className="w-full min-w-[760px] border-collapse text-left text-sm"
          aria-label="Repository health scores"
        >
          <caption className="sr-only">
            Repository health scores from CLI, CI, daemon, and IDE scans.
          </caption>
          <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            <tr>
              <th className="px-5 py-3 font-medium" scope="col">
                Repository
              </th>
              <th className="px-5 py-3 font-medium" scope="col">
                Provider
              </th>
              <th className="px-5 py-3 font-medium" scope="col">
                Health
              </th>
              <th className="px-5 py-3 font-medium" scope="col">
                Trend
              </th>
              <th className="px-5 py-3 font-medium" scope="col">
                Open
              </th>
              <th className="px-5 py-3 font-medium" scope="col">
                Last scan
              </th>
            </tr>
          </thead>
          <tbody>
            {repos.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-6 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  No repos found.
                </td>
              </tr>
            ) : (
              repos.map((repo) => (
                <tr
                  key={repo.id}
                  className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <td className="px-5 py-4 font-medium dark:text-slate-200">
                    {repo.name}
                  </td>
                  <td className="px-5 py-4 text-slate-600 dark:text-slate-400">
                    {repo.provider}
                  </td>
                  <td className="px-5 py-4">
                    <ScoreBar value={repo.healthScore} />
                  </td>
                  <td className="px-5 py-4">
                    <TrendChart values={repo.trend} />
                  </td>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {repo.openIssues}
                    </span>
                    {repo.criticalIssues > 0 ? (
                      <span className="ml-2 text-red-700 dark:text-red-400">
                        {repo.criticalIssues} critical
                      </span>
                    ) : null}
                  </td>
                  <td className="px-5 py-4 text-slate-600 dark:text-slate-400">
                    {repo.lastScanAt ? formatDate(repo.lastScanAt) : "never"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
