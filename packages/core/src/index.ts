import { createScanContext } from "./context.js";
import { allDetectors } from "./detectors/index.js";
import { calculateHealthScore } from "./scoring.js";
import type { ScanOptions, ScanResult } from "./types.js";

export * from "./detectors/index.js";
export * from "./fixes.js";
export * from "./types.js";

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
