import type { ScanIssue, Severity } from "./types.js";

const PENALTY_BY_SEVERITY: Record<Severity, number> = {
  critical: 25,
  high: 15,
  medium: 8,
  low: 3,
  info: 1
};

export function calculateHealthScore(issues: ScanIssue[]): number {
  const penalty = issues.reduce(
    (sum, issue) => sum + PENALTY_BY_SEVERITY[issue.severity],
    0
  );

  return Math.max(0, 100 - penalty);
}
