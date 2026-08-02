import type { ScanIssue, Severity } from "./types.js";
import { FalsePositiveReducer } from "./ml/index.js";

const PENALTY_BY_SEVERITY: Record<Severity, number> = {
  critical: 25,
  high: 15,
  medium: 8,
  low: 3,
  info: 1
};

const MAX_PENALTY_PER_DETECTOR = 30;

// Initialize false positive reducer (in practice, this would be a singleton)
const fpReducer = new FalsePositiveReducer();

export function calculateHealthScore(issues: ScanIssue[]): number {
  // Adjust issue severities based on false positive feedback
  const adjustedIssues = issues.map((issue) => fpReducer.adjustSeverity(issue));

  const byDetector = new Map<string, number>();

  for (const issue of adjustedIssues) {
    const current = byDetector.get(issue.detectorCode) ?? 0;
    byDetector.set(issue.detectorCode, current + PENALTY_BY_SEVERITY[issue.severity]);
  }

  let totalPenalty = 0;

  for (const penalty of byDetector.values()) {
    totalPenalty += Math.min(penalty, MAX_PENALTY_PER_DETECTOR);
  }

  return Math.max(0, 100 - totalPenalty);
}
