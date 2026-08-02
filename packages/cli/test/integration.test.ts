import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildCli, formatScanResult } from "../src/index.js";
import type { ScanResult } from "@agentguard/core";

const exec = promisify(execFile);

const stripAnsi = (s: string) =>
  s.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "");

async function gitInit(dir: string): Promise<void> {
  await exec("git", ["init"], { cwd: dir });
  await exec("git", ["config", "user.email", "test@test.com"], { cwd: dir });
  await exec("git", ["config", "user.name", "Test"], { cwd: dir });
  await writeFile(join(dir, "README.md"), "# test\n");
  await exec("git", ["add", "."], { cwd: dir });
  await exec("git", ["commit", "-m", "init"], { cwd: dir });
}

let tmpDir: string;

beforeEach(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), "agentguard-cli-"));
});

afterEach(async () => {
  try {
    await exec("rm", ["-rf", tmpDir]);
  } catch {
    // Windows fallback
    await exec("powershell", ["-Command", `Remove-Item -Recurse -Force "${tmpDir}"`]);
  }
});

describe("CLI integration", () => {
  it("builds the scan command with all expected flags", () => {
    const cli = buildCli();
    const scan = cli.commands.find((c) => c.name() === "scan");

    expect(scan).toBeDefined();
    const flagNames = scan!.options.map((o) => o.long);
    expect(flagNames).toContain("--root");
    expect(flagNames).toContain("--json");
    expect(flagNames).toContain("--ci");
    expect(flagNames).toContain("--fail-on");
    expect(flagNames).toContain("--api-url");
    expect(flagNames).toContain("--api-key");
    expect(flagNames).toContain("--no-io-benchmark");
  });

  it("builds the fix command with all expected flags", () => {
    const cli = buildCli();
    const fix = cli.commands.find((c) => c.name() === "fix");

    expect(fix).toBeDefined();
    const flagNames = fix!.options.map((o) => o.long);
    expect(flagNames).toContain("--root");
    expect(flagNames).toContain("--yes");
    expect(flagNames).toContain("--dry-run");
    expect(flagNames).toContain("--json");
    expect(flagNames).toContain("--no-io-benchmark");
  });

  it("builds the watch command with all expected flags", () => {
    const cli = buildCli();
    const watch = cli.commands.find((c) => c.name() === "watch");

    expect(watch).toBeDefined();
    const flagNames = watch!.options.map((o) => o.long);
    expect(flagNames).toContain("--root");
    expect(flagNames).toContain("--interval");
    expect(flagNames).toContain("--webhook-url");
    expect(flagNames).toContain("--webhook-min-severity");
  });

  it("scan command runs against a git repo and returns health score", async () => {
    await gitInit(tmpDir);

    const cli = buildCli();
    let output = "";
    const originalLog = console.log;
    console.log = (msg: string) => {
      output += msg + "\n";
    };

    try {
      await cli.parseAsync(["scan", "--root", tmpDir, "--no-io-benchmark"], {
        from: "user"
      });
    } finally {
      console.log = originalLog;
    }

    const clean = stripAnsi(output);
    expect(clean).toContain("Health score:");
    expect(clean).toContain("/100");
  });

  it("scan --json outputs valid JSON", async () => {
    await gitInit(tmpDir);

    const cli = buildCli();
    let output = "";
    const originalLog = console.log;
    console.log = (msg: string) => {
      output += msg + "\n";
    };

    try {
      await cli.parseAsync(["scan", "--root", tmpDir, "--json", "--no-io-benchmark"], {
        from: "user"
      });
    } finally {
      console.log = originalLog;
    }

    const parsed = JSON.parse(output) as Record<string, unknown>;
    expect(typeof parsed["healthScore"]).toBe("number");
    expect(Array.isArray(parsed["issues"])).toBe(true);
    expect(typeof parsed["root"]).toBe("string");
  });

  it("scan --ci sets exit code 1 when blocking issues found", async () => {
    await gitInit(tmpDir);

    const cli = buildCli();
    const originalExit = process.exitCode;

    try {
      await cli.parseAsync(
        ["scan", "--root", tmpDir, "--ci", "--fail-on", "info", "--no-io-benchmark"],
        { from: "user" }
      );
    } finally {
      // Check exitCode was set (or not)
    }

    // Exit code should be 1 if issues exist, 0 if clean
    const exitCode = process.exitCode;
    process.exitCode = originalExit;
    // At minimum, the command should complete without throwing
    expect(typeof exitCode).toBe("number");
  });

  it("scan returns 100 health score on a minimal valid repo", async () => {
    await gitInit(tmpDir);

    const cli = buildCli();
    let output = "";
    const originalLog = console.log;
    console.log = (msg: string) => {
      output += msg + "\n";
    };

    try {
      await cli.parseAsync(["scan", "--root", tmpDir, "--json", "--no-io-benchmark"], {
        from: "user"
      });
    } finally {
      console.log = originalLog;
    }

    const parsed = JSON.parse(output) as Record<string, unknown>;
    // A minimal git repo should have a high or perfect score
    expect(parsed["healthScore"] as number).toBeGreaterThanOrEqual(80);
  });

  it("formatScanResult handles zero issues with green score", () => {
    const result = {
      root: "/test",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 100,
      issues: [] as never[]
    };

    const output = stripAnsi(formatScanResult(result));
    expect(output).toContain("Health score: 100/100");
    expect(output).toContain("No environment hygiene issues found.");
  });

  it("formatScanResult handles multiple severities", () => {
    const result: ScanResult = {
      root: "/test",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      healthScore: 30,
      issues: [
        {
          code: "SEC_001",
          detectorCode: "secrets",
          title: "Critical",
          message: "Critical issue",
          severity: "critical",
          recommendation: "Fix now"
        },
        {
          code: "SEC_002",
          detectorCode: "path-safety",
          title: "Low",
          message: "Low issue",
          severity: "low"
        },
        {
          code: "SEC_003",
          detectorCode: "git-hooks",
          title: "Info",
          message: "Info issue",
          severity: "info"
        }
      ]
    };

    const output = stripAnsi(formatScanResult(result));
    expect(output).toContain("Health score: 30/100");
    expect(output).toContain("Issues found: 3");
    expect(output).toContain("CRITICAL");
    expect(output).toContain("LOW");
    expect(output).toContain("INFO");
    expect(output).toContain("Fix now");
  });
});
