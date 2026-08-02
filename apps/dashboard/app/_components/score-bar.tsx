export function ScoreBar({ value }: { value: number }): React.ReactElement {
  const color =
    value >= 90
      ? "bg-emerald-600 dark:bg-emerald-500"
      : value >= 70
        ? "bg-amber-500 dark:bg-amber-400"
        : "bg-red-600 dark:bg-red-500";

  return (
    <div className="flex min-w-28 items-center gap-3">
      <span className="w-8 font-medium dark:text-slate-200">{value}</span>
      <div
        className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Health score ${value}`}
      >
        <div
          className={`h-2 rounded-full ${color}`}
          style={{ width: `${value}%`, minWidth: value > 0 ? "4px" : "0" }}
        />
      </div>
    </div>
  );
}
