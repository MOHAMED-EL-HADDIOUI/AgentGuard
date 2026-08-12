import type { Session } from "../../lib/auth";
import type { Plan } from "../../lib/store-types";
import { ThemeToggle } from "./theme-toggle";

export function DashboardHeader({
  plan,
  session
}: {
  plan: Plan;
  session: Session | undefined;
}): React.ReactElement {
  return (
    <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
            AgentGuard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal dark:text-slate-100">
            Repository Health
          </h1>
        </div>
        <nav
          className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400"
          aria-label="Dashboard sections"
        >
          <a
            className="rounded-md px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            href="#repos"
          >
            Repos
          </a>
          <a
            className="rounded-md px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            href="#issues"
          >
            Issues
          </a>
          <a
            className="rounded-md px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            href="#integrations"
          >
            Integrations
          </a>
          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
            {plan}
          </span>
          {session ? (
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="rounded-md px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Sign out
              </button>
            </form>
          ) : (
            <a
              className="rounded-md px-3 py-2 font-medium text-emerald-700 hover:bg-slate-100 dark:text-emerald-400 dark:hover:bg-slate-800"
              href="/login"
            >
              Sign in
            </a>
          )}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
