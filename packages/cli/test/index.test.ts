import { describe, expect, it } from "vitest";

import { buildCli, formatScanResult } from "../src/index.js";

const stripAnsi = (s: string) =>
  s.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "");

describe("buildCli", () => {
  it("registers the scan command", () => {
    const command = buildCli();

    expect(command.name()).toBe("agentguard");
    expect(command.commands.map((entry) => entry.name())).toContain("scan");
  });
});

describe("formatScanResult", () => {
  it("formats issues for human-readable scan output", () => {
    const output = formatScanResult({
      root: "/repo",
      startedAt: "2026-06-28T00:00:00.000Z",
      finishedAt: "2026-06-28T00:00:01.000Z",
      healthScore: 85,
      issues: [
        {
          code: "CLOUD_SYNC_REPO",
          detectorCode: "cloud-sync",
          title: "Repository is inside a cloud-sync folder",
          message: "Cloud sync can interfere with writes.",
          severity: "high",
          recommendation: "Move the repository."
        }
      ]
    });

    const clean = stripAnsi(output);
    expect(clean).toContain("Health score: 85/100");
    expect(clean).toContain("[HIGH] CLOUD_SYNC_REPO");
    expect(clean).toContain("Move the repository.");
  });
});
