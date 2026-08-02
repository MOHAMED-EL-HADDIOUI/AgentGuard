import { describe, expect, it } from "vitest";

import { calculateHealthScore } from "../src/scoring.js";
import type { ScanIssue, DetectorCode } from "../src/types.js";

function issue(
  overrides: Partial<ScanIssue> & { severity: ScanIssue["severity"] }
): ScanIssue {
  return {
    code: "TEST",
    detectorCode: "line-endings",
    title: "Test issue",
    message: "Test message",
    ...overrides
  };
}

describe("calculateHealthScore", () => {
  it("returns 100 for no issues", () => {
    expect(calculateHealthScore([])).toBe(100);
  });

  it("deducts points based on severity", () => {
    const score = calculateHealthScore([
      issue({ severity: "high", detectorCode: "secrets" })
    ]);
    expect(score).toBe(85);
  });

  it("aggregates penalties per detector", () => {
    const score = calculateHealthScore([
      issue({ severity: "low", detectorCode: "line-endings" }),
      issue({ severity: "low", detectorCode: "line-endings" }),
      issue({ severity: "low", detectorCode: "line-endings" })
    ]);
    expect(score).toBe(91);
  });

  it("caps per-detector penalty at 30", () => {
    const issues: ScanIssue[] = [];
    for (let index = 0; index < 10; index += 1) {
      issues.push(issue({ severity: "critical", detectorCode: "secrets" }));
    }
    const score = calculateHealthScore(issues);
    expect(score).toBe(70);
  });

  it("handles multiple detectors independently", () => {
    const score = calculateHealthScore([
      issue({ severity: "high", detectorCode: "secrets" }),
      issue({ severity: "high", detectorCode: "line-endings" }),
      issue({ severity: "info", detectorCode: "git-hooks" })
    ]);
    expect(score).toBe(69);
  });

  it("clamps at 0", () => {
    const codes: DetectorCode[] = [
      "secrets",
      "line-endings",
      "git-hooks",
      "lockfile-drift",
      "python-env",
      "cloud-sync",
      "broken-symlinks",
      "env-drift",
      "disk-io",
      "antivirus"
    ];
    const issues: ScanIssue[] = codes.map((code) =>
      issue({ severity: "critical", detectorCode: code })
    );
    const score = calculateHealthScore(issues);
    expect(score).toBe(0);
  });
});
