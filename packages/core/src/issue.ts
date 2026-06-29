import type { DetectorCode, ScanIssue, Severity } from "./types.js";

interface IssueInput {
  code: string;
  detectorCode: DetectorCode;
  title: string;
  message: string;
  severity: Severity;
  filePath?: string;
  recommendation?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export function createIssue(input: IssueInput): ScanIssue {
  const issue: ScanIssue = {
    code: input.code,
    detectorCode: input.detectorCode,
    title: input.title,
    message: input.message,
    severity: input.severity
  };

  if (input.filePath !== undefined) {
    issue.filePath = input.filePath;
  }

  if (input.recommendation !== undefined) {
    issue.recommendation = input.recommendation;
  }

  if (input.metadata !== undefined) {
    issue.metadata = input.metadata;
  }

  return issue;
}
