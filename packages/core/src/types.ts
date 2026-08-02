import type { Stats } from "node:fs";

export type Severity = "info" | "low" | "medium" | "high" | "critical";

export function severityRank(severity: Severity): number {
  const ranks: Record<Severity, number> = {
    info: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4
  };

  return ranks[severity] ?? ranks.critical;
}

export function hasBlockingIssue(result: ScanResult, failOn: Severity): boolean {
  const minimum = severityRank(failOn);
  return result.issues.some((issue) => severityRank(issue.severity) >= minimum);
}

export type DetectorCode =
  | "cloud-sync"
  | "wsl-boundary"
  | "git-hooks"
  | "line-endings"
  | "lockfile-drift"
  | "python-env"
  | "secrets"
  | "broken-symlinks"
  | "file-permissions"
  | "path-safety"
  | "monorepo-structure"
  | "agent-config"
  | "disk-io"
  | "case-sensitivity"
  | "antivirus"
  | "stale-build-cache"
  | "env-drift"
  | "tooling-version"
  | "large-files"
  | "gitignore"
  | "detector-runtime-error";

export interface ScanIssue {
  code: string;
  detectorCode: DetectorCode;
  title: string;
  message: string;
  severity: Severity;
  filePath?: string;
  recommendation?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface ScanOptions {
  root: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  detectionRoot?: string;
  maxFileBytes?: number;
  enableIoBenchmark?: boolean;
}

export interface ScanResult {
  root: string;
  startedAt: string;
  finishedAt: string;
  healthScore: number;
  issues: ScanIssue[];
}

export type FileKind = "file" | "directory" | "symlink" | "other";

export interface FileEntry {
  absolutePath: string;
  relativePath: string;
  name: string;
  kind: FileKind;
  lstat: Stats;
  stat?: Stats;
  isBrokenSymlink: boolean;
}

export interface ScanContext {
  root: string;
  displayRoot: string;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  entries: FileEntry[];
  maxFileBytes: number;
  enableIoBenchmark: boolean;
}

export interface Detector {
  code: DetectorCode;
  name: string;
  description: string;
  run(context: ScanContext): ScanIssue[] | Promise<ScanIssue[]>;
}

export type FixSafety = "safe" | "confirmation-required" | "manual";

export type FixOperation =
  | "write-file"
  | "normalize-line-endings"
  | "chmod-executable"
  | "clear-cache"
  | "remove-file"
  | "run-command"
  | "manual";

export interface FixAction {
  id: string;
  issueCode: string;
  title: string;
  description: string;
  operation: FixOperation;
  safety: FixSafety;
  filePath?: string;
  command?: string;
  content?: string;
}

export interface FixPlan {
  root: string;
  actions: FixAction[];
}

export interface ApplyFixOptions {
  root: string;
  actions: FixAction[];
  confirm?: boolean;
  dryRun?: boolean;
}

export interface AppliedFix {
  actionId: string;
  status: "applied" | "skipped" | "manual" | "dry-run" | "failed";
  message: string;
}
