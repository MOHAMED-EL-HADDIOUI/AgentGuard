import { describe, expect, it } from "vitest";

import { buildCli, formatScanResult } from "../src/index.js";
import type { ScanResult } from "@agentguard/core";

const stripAnsi = (s: string) =>
  s.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "");

describe("CLI smoke tests", () => {
  it("builds the CLI with all expected commands", () => {
    const cli = buildCli();
    const names = cli.commands.map((entry) => entry.name());

    expect(cli.name()).toBe("agentguard");
    expect(names).toContain("scan");
    expect(names).toContain("fix");
    expect(names).toContain("doctor");
    expect(names).toContain("watch");
  });

  it("formats a scan result with issues", () => {
    const result: ScanResult = {
      root: "/test",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 70,
      issues: [
        {
          code: "CLOUD_SYNC_REPO",
          detectorCode: "cloud-sync",
          title: "Cloud sync detected",
          message: "Repo is in a synced folder.",
          severity: "high",
          recommendation: "Move the repo."
        }
      ]
    };

    const output = formatScanResult(result);

    const clean = stripAnsi(output);
    expect(clean).toContain("Health score: 70/100");
    expect(clean).toContain("[HIGH]");
    expect(clean).toContain("CLOUD_SYNC_REPO");
    expect(clean).toContain("Move the repo.");
  });

  it("formats a healthy scan result", () => {
    const result: ScanResult = {
      root: "/test",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 100,
      issues: []
    };

    const output = formatScanResult(result);
    const clean = stripAnsi(output);
    expect(clean).toContain("Health score: 100/100");
    expect(clean).toContain("No environment hygiene issues found.");
  });
});
