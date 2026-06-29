#!/usr/bin/env node
import { watch } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

import {
  applyFixes,
  createFixPlan,
  runScan,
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
    .version("0.0.0");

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

          await uploadScanResult(
            result,
            options.apiUrl,
            options.apiKey,
            uploadMetadata
          );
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
  const lines = [
    "AgentGuard scan",
    `Root: ${result.root}`,
    `Health score: ${result.healthScore}/100`,
    `Issues found: ${result.issues.length}`
  ];

  if (result.issues.length === 0) {
    lines.push("", "No environment hygiene issues found.");
    return lines.join("\n");
  }

  lines.push("", "Issues:");

  for (const issue of result.issues) {
    lines.push(formatIssue(issue));
  }

  return lines.join("\n");
}

function formatIssue(issue: ScanIssue): string {
  const lines = [
    `- [${issue.severity.toUpperCase()}] ${issue.code}: ${issue.title}`,
    `  ${issue.message}`
  ];

  if (issue.filePath) {
    lines.push(`  File: ${issue.filePath}`);
  }

  if (issue.recommendation) {
    lines.push(`  Fix: ${issue.recommendation}`);
  }

  return lines.join("\n");
}

function formatFixPlan(actions: FixAction[]): string {
  if (actions.length === 0) {
    return "No repair actions are available.";
  }

  return [
    "Repair plan",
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
    "Fix results",
    ...fixes.map((fix) => `- [${fix.status}] ${fix.actionId}: ${fix.message}`)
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

  async function scanNow(): Promise<void> {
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
      await sendWatchWebhook(options.webhookUrl, result, newIssues);
    }

    previousIssueKeys = currentIssueKeys;
  }

  await scanNow();
  console.log(`Watching ${root}`);

  watch(root, { recursive: true }, () => {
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

  await new Promise(() => undefined);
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
    })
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
    })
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

function hasBlockingIssue(result: ScanResult, failOn: Severity): boolean {
  const minimum = severityRank(failOn);
  return result.issues.some((issue) => severityRank(issue.severity) >= minimum);
}

function severityRank(severity: Severity): number {
  const ranks: Record<Severity, number> = {
    info: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4
  };

  return ranks[severity] ?? ranks.critical;
}

function isEntrypoint(): boolean {
  return process.argv[1] === fileURLToPath(import.meta.url);
}

if (isEntrypoint()) {
  await buildCli().parseAsync(process.argv);
}
