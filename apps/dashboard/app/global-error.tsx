"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  useEffect(() => {
    console.error("[AgentGuard] Global layout error:", error);
  }, [error]);

  return (
    <html lang="en-US" dir="ltr">
      <body>
        <main className="flex min-h-screen items-center justify-center bg-[#f6f7f9] px-6 dark:bg-slate-950">
          <section
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900"
            role="alert"
          >
            <p className="text-sm font-medium text-red-700 dark:text-red-400">Error</p>
            <h1 className="mt-2 text-xl font-semibold dark:text-slate-100">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              AgentGuard encountered an error loading the page.
              {error.digest ? (
                <span className="ml-1 font-mono text-xs text-slate-400 dark:text-slate-500">
                  (ref: {error.digest})
                </span>
              ) : null}
            </p>
            <button
              onClick={() => reset()}
              className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              Try again
            </button>
          </section>
        </main>
      </body>
    </html>
  );
}
