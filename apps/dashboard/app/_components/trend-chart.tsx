export function TrendChart({ values }: { values: number[] }): React.ReactElement {
  const trend = values.length > 0 ? values : [100];
  const first = trend[0] as number;
  const last = trend[trend.length - 1] as number;
  const direction =
    trend.length < 2
      ? "stable"
      : last > first
        ? "improving"
        : last < first
          ? "declining"
          : "stable";

  return (
    <div
      className="flex h-8 items-end gap-1"
      role="img"
      aria-label={`Health score trend: ${direction}. Scores: ${trend.join(", ")}`}
    >
      {trend.map((value, index) => (
        <span
          key={`${value}-${index}`}
          className="w-2 rounded-sm bg-sky-500 dark:bg-sky-400"
          style={{ height: `${Math.max(10, value)}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
