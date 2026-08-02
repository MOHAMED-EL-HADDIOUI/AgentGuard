import { describe, expect, it } from "vitest";

import { formatMarkdownReport } from "../src/index.js";
import type { ScanResult } from "@agentguard/core";

describe("CI action smoke tests", () => {
  it("formats a markdown report with issues", () => {
    const result: ScanResult = {
      root: "/repo",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 70,
      issues: [
        {
          code: "WSL_WINDOWS_MOUNT",
          detectorCode: "wsl-boundary",
          title: "WSL mount detected",
          message: "Repo on /mnt/c",
          severity: "high",
          filePath: ".",
          recommendation: "Move to native WSL path."
        }
      ]
    };

    const report = formatMarkdownReport(result);

    expect(report).toContain("Health score: **70/100**");
    expect(report).toContain("| high | `WSL_WINDOWS_MOUNT`");
    expect(report).toContain("Move to native WSL path.");
  });

  it("formats a markdown report with no issues", () => {
    const result: ScanResult = {
      root: "/repo",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 100,
      issues: []
    };

    const report = formatMarkdownReport(result);

    expect(report).toContain("Health score: **100/100**");
    expect(report).toContain("No environment hygiene issues found.");
  });

  it("truncates at 25 issues", () => {
    const issues = Array.from({ length: 30 }, (_, i) => ({
      code: `ISSUE_${i}`,
      detectorCode: "wsl-boundary" as const,
      title: `Issue ${i}`,
      message: `Test issue ${i}`,
      severity: "medium" as const,
      filePath: `file${i}.txt`,
      recommendation: `Fix ${i}.`
    }));
    const result: ScanResult = {
      root: "/repo",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 0,
      issues
    };

    const report = formatMarkdownReport(result);
    expect(report).toContain("Showing 25 of 30 issues.");
  });
});
