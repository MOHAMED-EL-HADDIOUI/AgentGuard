import { redirect } from "next/navigation";

import { getSession } from "../../lib/auth";
import { oauthEnabled } from "../../lib/oauth";

export default async function LoginPage(): Promise<React.ReactElement> {
  const session = await getSession();

  if (session) {
    redirect("/");
  }

  const githubConfigured = oauthEnabled("github");
  const gitlabConfigured = oauthEnabled("gitlab");
  const noneConfigured = !githubConfigured && !gitlabConfigured;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7f9] px-6 dark:bg-slate-950">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          AgentGuard
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-100">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Connect your GitHub or GitLab account to manage your organization&apos;s
          repositories and scan history.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {githubConfigured ? (
            <a
              href="/api/auth/github"
              className="rounded-md bg-slate-950 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              Continue with GitHub
            </a>
          ) : (
            <div className="rounded-md border border-slate-200 px-4 py-2.5 text-center text-sm text-slate-400 dark:border-slate-700">
              GitHub sign-in unavailable
            </div>
          )}
          {gitlabConfigured ? (
            <a
              href="/api/auth/gitlab"
              className="rounded-md bg-orange-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-orange-700"
            >
              Continue with GitLab
            </a>
          ) : (
            <div className="rounded-md border border-slate-200 px-4 py-2.5 text-center text-sm text-slate-400 dark:border-slate-700">
              GitLab sign-in unavailable
            </div>
          )}
        </div>

        {noneConfigured ? (
          <p className="mt-6 rounded-md bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            OAuth is not configured. Set <code>AUTH_SECRET</code> plus{" "}
            <code>AGENTGUARD_GITHUB_CLIENT_ID</code>/<code>SECRET</code> or the{" "}
            <code>AGENTGUARD_GITLAB_CLIENT_ID</code>/<code>SECRET</code> pair to
            enable sign-in. Without them the dashboard runs in demo mode.
          </p>
        ) : null}

        <p className="mt-6 text-xs text-slate-500 dark:text-slate-500">
          <a className="hover:underline" href="/">
            Back to dashboard
          </a>
        </p>
      </section>
    </main>
  );
}