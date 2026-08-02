#!/usr/bin/env node
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout, stderr } from "node:process";
import { fileURLToPath } from "node:url";

import chokidar from "chokidar";
import pc from "picocolors";

import {
  applyFixes,
  createFixPlan,
  hasBlockingIssue,
  runScan,
  severityRank,
  type AppliedFix,
  type FixAction,
  type ScanIssue,
  type ScanResult,
  type Severity
} from "@agentguard/core";
import { Command } from "commander";

export function buildCli(): Command {
  const program = new Command();

  program
    .name("agentguard")
    .description("Environment hygiene for AI coding agents.")
    .version("0.0.0")
    .addHelpText(
      "after",
      `
Examples:
  agentguard scan                                 Run a scan on the current directory
  agentguard scan --ci --fail-on=high             CI mode, exit 1 if high+ issues found
  agentguard fix --dry-run                        Preview fixes without applying
  agentguard doctor                               Interactive fix mode
  agentguard watch                                Watch for changes and re-scan

Severity levels (from lowest to highest): info, low, medium, high, critical`
    );

  program
    .command("scan")
    .description("Run an AgentGuard scan for the current repository.")
    .option("-r, --root <path>", "Directory to scan.", process.cwd())
    .option(
      "--repo-name <name>",
      "Repository name to use when uploading scan metadata."
    )
    .option("--json", "Print the scan result as JSON.", false)
    .option("--ci", "Use CI-friendly exit-code behavior.", false)
    .option(
      "--fail-on <severity>",
      "When --ci is set, fail if this severity or higher is present.",
      "critical"
    )
    .option("--api-url <url>", "Upload scan metadata to an AgentGuard API URL.")
    .option("--api-key <key>", "API key used with --api-url.")
    .option("--no-io-benchmark", "Skip the project-path disk I/O benchmark.")
    .action(
      async (options: {
        root: string;
        json?: boolean;
        ci?: boolean;
        failOn: Severity;
        repoName?: string;
        apiUrl?: string;
        apiKey?: string;
        ioBenchmark?: boolean;
      }) => {
        const result = await runScan({
          root: options.root,
          enableIoBenchmark: options.ioBenchmark ?? true
        });

        if (options.apiUrl) {
          const uploadMetadata: UploadMetadata = {
            source: options.ci ? "ci" : "cli"
          };

          if (options.repoName) {
            uploadMetadata.repoName = options.repoName;
          }

          try {
            stderr.write("Uploading scan metadata...\n");
            await uploadScanResult(
              result,
              options.apiUrl,
              options.apiKey,
              uploadMetadata
            );
            stderr.write(pc.green("Upload complete.\n"));
          } catch (err) {
            stderr.write(
              pc.yellow(
                `Warning: scan upload failed: ${err instanceof Error ? err.message : String(err)}\n`
              )
            );
          }
        }

        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          console.log(formatScanResult(result));
        }

        if (options.ci && hasBlockingIssue(result, options.failOn)) {
          process.exitCode = 1;
        }
      }
    );

  program
    .command("fix")
    .description("Plan and apply safe AgentGuard repair actions.")
    .option("-r, --root <path>", "Directory to scan.", process.cwd())
    .option("--yes", "Apply confirmation-required fixes without prompting.", false)
    .option("--dry-run", "Show what would be applied without changing files.", false)
    .option("--json", "Print the fix result as JSON.", false)
    .option("--no-io-benchmark", "Skip the project-path disk I/O benchmark.")
    .action(
      async (options: {
        root: string;
        yes?: boolean;
        dryRun?: boolean;
        json?: boolean;
        ioBenchmark?: boolean;
      }) => {
        const result = await runScan({
          root: options.root,
          enableIoBenchmark: options.ioBenchmark ?? true
        });
        const plan = createFixPlan(result);
        const fixes = await applyFixes({
          root: result.root,
          actions: plan.actions,
          confirm: options.yes ?? false,
          dryRun: options.dryRun ?? false
        });

        if (options.json) {
          console.log(JSON.stringify({ scan: result, plan, fixes }, null, 2));
          return;
        }

        console.log(formatFixPlan(plan.actions));
        console.log(formatAppliedFixes(fixes));
      }
    );

  program
    .command("doctor")
    .description("Walk through failing checks and apply selected fixes.")
    .option("-r, --root <path>", "Directory to scan.", process.cwd())
    .option("--no-io-benchmark", "Skip the project-path disk I/O benchmark.")
    .action(async (options: { root: string; ioBenchmark?: boolean }) => {
      const result = await runScan({
        root: options.root,
        enableIoBenchmark: options.ioBenchmark ?? true
      });
      const plan = createFixPlan(result);

      console.log(formatScanResult(result));

      if (plan.actions.length === 0) {
        console.log("\nNo repair actions are available for the current issues.");
        return;
      }

      const selected = await promptForActions(plan.actions);
      const fixes = await applyFixes({
        root: result.root,
        actions: selected,
        confirm: true
      });

      console.log(formatAppliedFixes(fixes));
    });

  program
    .command("watch")
    .description("Watch the repository and rerun scans when files change.")
    .option("-r, --root <path>", "Directory to watch.", process.cwd())
    .option("--interval <ms>", "Debounce interval in milliseconds.", "1000")
    .option("--webhook-url <url>", "Send JSON alerts to a webhook endpoint.")
    .option(
      "--webhook-min-severity <severity>",
      "Minimum severity that triggers webhook alerts.",
      "high"
    )
    .option("--no-io-benchmark", "Skip the project-path disk I/O benchmark.")
    .action(
      async (options: {
        root: string;
        interval: string;
        webhookUrl?: string;
        webhookMinSeverity: Severity;
        ioBenchmark?: boolean;
      }) => {
        const watchOptions: WatchOptions = {
          enableIoBenchmark: options.ioBenchmark ?? true,
          webhookMinSeverity: options.webhookMinSeverity
        };

        if (options.webhookUrl) {
          watchOptions.webhookUrl = options.webhookUrl;
        }

        await runWatch(
          options.root,
          Number.parseInt(options.interval, 10),
          watchOptions
        );
      }
    );

  return program;
}

export function formatScanResult(result: ScanResult): string {
  const scoreColor =
    result.healthScore >= 90 ? pc.green : result.healthScore >= 50 ? pc.yellow : pc.red;
  const lines = [
    pc.bold("AgentGuard scan"),
    `Root: ${result.root}`,
    `Health score: ${pc.bold(scoreColor(String(result.healthScore)))}/100`,
    `Issues found: ${result.issues.length}`
  ];

  if (result.issues.length === 0) {
    lines.push("", pc.green("No environment hygiene issues found."));
    return lines.join("\n");
  }

  lines.push("", "Issues:");

  for (const issue of result.issues) {
    lines.push(formatIssue(issue));
  }

  return lines.join("\n");
}

function formatIssue(issue: ScanIssue): string {
  const severityColor: Record<string, (s: string) => string> = {
    critical: pc.red,
    high: pc.yellow,
    medium: (s: string) => pc.yellow(pc.dim(s)),
    low: pc.cyan,
    info: pc.dim
  };

  const color = severityColor[issue.severity] ?? ((s: string) => s);
  const lines = [
    `- [${color(issue.severity.toUpperCase())}] ${issue.code}: ${issue.title}`,
    `  ${issue.message}`
  ];

  if (issue.filePath) {
    lines.push(`  ${pc.dim(`File: ${issue.filePath}`)}`);
  }

  if (issue.recommendation) {
    lines.push(`  ${pc.dim(`Fix: ${issue.recommendation}`)}`);
  }

  return lines.join("\n");
}

function formatFixPlan(actions: FixAction[]): string {
  if (actions.length === 0) {
    return pc.green("No repair actions are available.");
  }

  return [
    pc.bold("Repair plan"),
    ...actions.map(
      (action) => `- [${action.safety}] ${action.title}: ${action.description}`
    )
  ].join("\n");
}

function formatAppliedFixes(fixes: AppliedFix[]): string {
  if (fixes.length === 0) {
    return "No fixes were applied.";
  }

  return [
    "",
    pc.bold("Fix results"),
    ...fixes.map((fix) => {
      const statusColor =
        fix.status === "applied"
          ? pc.green
          : fix.status === "failed"
            ? pc.red
            : pc.yellow;
      return `- [${statusColor(fix.status)}] ${fix.actionId}: ${fix.message}`;
    })
  ].join("\n");
}

async function promptForActions(actions: FixAction[]): Promise<FixAction[]> {
  const terminal = createInterface({ input: stdin, output: stdout });
  const selected: FixAction[] = [];

  try {
    for (const action of actions) {
      if (action.safety === "manual") {
        console.log(`\nManual: ${action.title}\n${action.description}`);
        continue;
      }

      const answer = await terminal.question(
        `\nApply ${action.title}? ${action.description} [y/N] `
      );

      if (answer.trim().toLowerCase() === "y") {
        selected.push(action);
      }
    }
  } finally {
    terminal.close();
  }

  return selected;
}

async function runWatch(
  root: string,
  intervalMs: number,
  options: WatchOptions
): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  let previousIssueKeys = new Set<string>();
  let isScanning = false;

  async function scanNow(): Promise<void> {
    if (isScanning) {
      return;
    }

    isScanning = true;

    try {
      const result = await runScan({
        root,
        enableIoBenchmark: options.enableIoBenchmark ?? true
      });
      const currentIssueKeys = issueKeys(result);
      const newIssues = result.issues.filter(
        (issue) =>
          !previousIssueKeys.has(issueKey(issue)) &&
          severityRank(issue.severity) >=
            severityRank(options.webhookMinSeverity ?? "high")
      );

      console.log(
        `[${new Date().toISOString()}] health=${result.healthScore} issues=${result.issues.length}`
      );

      if (options.webhookUrl && newIssues.length > 0) {
        try {
          await sendWatchWebhook(options.webhookUrl, result, newIssues);
        } catch (err) {
          console.error(
            "Webhook notification failed:",
            err instanceof Error ? err.message : String(err)
          );
        }
      }

      previousIssueKeys = currentIssueKeys;
    } catch (err) {
      console.error("Scan failed:", err instanceof Error ? err.message : String(err));
    } finally {
      isScanning = false;
    }
  }

  await scanNow();
  console.log(`Watching ${root}`);

  const watcher = chokidar.watch(root, {
    ignored:
      /(^|[/\\])(node_modules|\.git|\.next|\.turbo|dist|build|coverage|out)[/\\]/,
    persistent: true,
    ignoreInitial: true
  });

  watcher.on("all", () => {
    if (timer) {
      clearTimeout(timer);
    }

    timer = setTimeout(
      () => {
        void scanNow();
      },
      Number.isFinite(intervalMs) ? intervalMs : 1000
    );
  });

  const shutdown = new Promise<void>((resolve) => {
    const handler = () => {
      console.log("\nShutting down watcher...");
      watcher.close().then(resolve).catch(resolve);
    };

    process.on("SIGINT", handler);
    process.on("SIGTERM", handler);
  });

  await shutdown;
}

async function uploadScanResult(
  result: ScanResult,
  apiUrl: string,
  apiKey?: string,
  metadata: UploadMetadata = {}
): Promise<void> {
  const response = await fetch(new URL("/api/scans", apiUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {})
    },
    body: JSON.stringify({
      ...result,
      ...definedMetadata(metadata)
    }),
    signal: AbortSignal.timeout(30_000)
  });

  if (!response.ok) {
    throw new Error(`Scan upload failed with HTTP ${response.status}.`);
  }
}

async function sendWatchWebhook(
  webhookUrl: string,
  result: ScanResult,
  issues: ScanIssue[]
): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      text: `AgentGuard detected ${issues.length} new issue(s) in ${result.root}. Health score: ${result.healthScore}.`,
      root: result.root,
      healthScore: result.healthScore,
      issues: issues.map((issue) => ({
        code: issue.code,
        severity: issue.severity,
        filePath: issue.filePath,
        message: issue.message,
        recommendation: issue.recommendation
      }))
    }),
    signal: AbortSignal.timeout(30_000)
  });

  if (!response.ok) {
    throw new Error(`Webhook notification failed with HTTP ${response.status}.`);
  }
}

function issueKeys(result: ScanResult): Set<string> {
  return new Set(result.issues.map((issue) => issueKey(issue)));
}

function issueKey(issue: ScanIssue): string {
  return `${issue.code}:${issue.filePath ?? "repo"}:${issue.message}`;
}

function definedMetadata(metadata: UploadMetadata): Record<string, string> {
  return Object.fromEntries(
    Object.entries(metadata).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

interface UploadMetadata {
  repoName?: string;
  source?: "cli" | "ci" | "daemon" | "ide";
}

interface WatchOptions {
  enableIoBenchmark?: boolean;
  webhookUrl?: string;
  webhookMinSeverity?: Severity;
}

function isEntrypoint(): boolean {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try {
    const scriptPath = fileURLToPath(import.meta.url);
    const resolvedArgv = path.resolve(argv1);
    const resolvedScript = path.resolve(scriptPath);
    return resolvedArgv === resolvedScript;
  } catch {
    return false;
  }
}

if (isEntrypoint()) {
  const args = process.argv.slice(2);
  await buildCli().parseAsync(args, { from: "user" });
}
