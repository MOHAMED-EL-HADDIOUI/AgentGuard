"use client";

import { useEffect, useRef } from "react";

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main className="min-h-screen bg-[#f6f7f9] px-6 py-10 text-slate-950 dark:bg-slate-950 dark:text-slate-100">
      <section
        className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900"
        role="alert"
      >
        <p className="text-sm font-medium text-red-700 dark:text-red-400">Error</p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 text-2xl font-semibold dark:text-slate-100 outline-none"
        >
          Something went wrong
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          AgentGuard encountered an error while loading the dashboard.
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
  );
}
