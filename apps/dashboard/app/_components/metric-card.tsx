const tones = {
  green: "text-emerald-700 dark:text-emerald-400",
  amber: "text-amber-700 dark:text-amber-400",
  blue: "text-sky-700 dark:text-sky-400",
  slate: "text-slate-700 dark:text-slate-300"
} as const;

export function MetricCard({
  label,
  value,
  detail,
  tone
}: {
  label: string;
  value: string;
  detail: string;
  tone: keyof typeof tones;
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <div className="mt-3 flex items-end gap-2">
        <span className={`text-3xl font-semibold ${tones[tone]}`}>{value}</span>
        <span className="pb-1 text-sm text-slate-500 dark:text-slate-400">
          {detail}
        </span>
      </div>
    </div>
  );
}
