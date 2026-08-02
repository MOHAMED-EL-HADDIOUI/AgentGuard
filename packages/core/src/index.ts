import { createScanContext } from "./context.js";
import { allDetectors } from "./detectors/index.js";
import { calculateHealthScore } from "./scoring.js";
import type { ScanOptions, ScanResult } from "./types.js";

export { allDetectors } from "./detectors/index.js";
export {
  agentConfigDetector,
  antivirusDetector,
  brokenSymlinksDetector,
  caseSensitivityDetector,
  cloudSyncDetector,
  diskIoDetector,
  envDriftDetector,
  filePermissionsDetector,
  gitHooksDetector,
  gitignoreDetector,
  largeFilesDetector,
  lineEndingsDetector,
  lockfileDriftDetector,
  monorepoStructureDetector,
  pathSafetyDetector,
  pythonEnvDetector,
  secretsDetector,
  staleBuildCacheDetector,
  toolingVersionDetector,
  wslBoundaryDetector
} from "./detectors/index.js";
export { applyFixes, createFixPlan } from "./fixes.js";
export { hasBlockingIssue, severityRank } from "./types.js";

export type {
  AppliedFix,
  FixAction,
  ScanIssue,
  ScanOptions,
  ScanResult,
  Severity
} from "./types.js";

export async function runScan(options: ScanOptions): Promise<ScanResult> {
  const startedAt = new Date().toISOString();
  const context = await createScanContext(options);
  const issues = (
    await Promise.all(allDetectors.map(async (detector) => detector.run(context)))
  ).flat();
  const finishedAt = new Date().toISOString();

  return {
    root: context.root,
    startedAt,
    finishedAt,
    healthScore: calculateHealthScore(issues),
    issues
  };
}
