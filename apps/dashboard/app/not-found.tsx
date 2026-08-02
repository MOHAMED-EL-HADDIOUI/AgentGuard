import Link from "next/link";

export default function NotFound(): React.ReactElement {
  return (
    <main className="min-h-screen bg-[#f6f7f9] px-6 py-10 text-slate-950 dark:bg-slate-950 dark:text-slate-100">
      <section className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">404</p>
        <h1 className="mt-2 text-2xl font-semibold dark:text-slate-100">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          This page does not exist.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
        >
          Go to dashboard
        </Link>
      </section>
    </main>
  );
}
