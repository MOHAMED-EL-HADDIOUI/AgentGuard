import type { IssueRecord } from "../../lib/store";

const severityStyles: Record<IssueRecord["severity"], string> = {
  critical:
    "bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800",
  high: "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:ring-orange-800",
  medium:
    "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800",
  low: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-900/30 dark:text-sky-400 dark:ring-sky-800",
  info: "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
};

const severitySymbols: Record<IssueRecord["severity"], string> = {
  critical: "\u26a0\uFE0F",
  high: "\u25B2",
  medium: "\u25A0",
  low: "\u25BC",
  info: "\u2139\uFE0F"
};

export function IssueDrillDown({
  issues
}: {
  issues: IssueRecord[];
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
        <h2 className="text-base font-semibold dark:text-slate-100">
          Issue Drill-Down
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          File paths and detector metadata only. File contents are not uploaded.
        </p>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {issues.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            No open issues in the latest stored scans.
          </p>
        ) : (
          issues.map((issue) => (
            <article key={issue.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ${severityStyles[issue.severity]}`}
                >
                  <span aria-hidden="true">{severitySymbols[issue.severity]} </span>
                  {issue.severity}
                </span>
                <h3 className="font-medium dark:text-slate-200">{issue.code}</h3>
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  {issue.filePath ?? "repository"}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                {issue.message}
              </p>
              {issue.recommendation ? (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  {issue.recommendation}
                </p>
              ) : null}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
