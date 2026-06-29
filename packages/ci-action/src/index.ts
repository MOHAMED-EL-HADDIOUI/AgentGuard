import { appendFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { runScan, type ScanResult, type Severity } from "@agentguard/core";

export function runCiScan(workingDirectory = process.cwd()): Promise<ScanResult> {
  return runScan({ root: resolve(workingDirectory) });
}

export function formatMarkdownReport(result: ScanResult): string {
  const lines = [
    "## AgentGuard scan",
    "",
    `- Root: \`${result.root}\``,
    `- Health score: **${result.healthScore}/100**`,
    `- Issues: **${result.issues.length}**`
  ];

  if (result.issues.length === 0) {
    lines.push("", "No environment hygiene issues found.");
    return lines.join("\n");
  }

  lines.push(
    "",
    "| Severity | Code | File | Recommendation |",
    "| --- | --- | --- | --- |"
  );

  for (const issue of result.issues.slice(0, 25)) {
    lines.push(
      `| ${issue.severity} | \`${issue.code}\` | ${issue.filePath ?? "repo"} | ${
        issue.recommendation ?? issue.title
      } |`
    );
  }

  if (result.issues.length > 25) {
    lines.push("", `Showing 25 of ${result.issues.length} issues.`);
  }

  return lines.join("\n");
}

if (process.env["GITHUB_ACTIONS"] === "true") {
  const result = await runCiScan(
    input("working-directory") ?? process.env["GITHUB_WORKSPACE"]
  );
  const apiUrl = input("api-url");
  const apiKey = input("api-key");
  const mode = input("mode") ?? "warning";
  const failOn = (input("fail-on") ?? "critical") as Severity;
  const report = formatMarkdownReport(result);

  console.log(`AgentGuard health score: ${result.healthScore}`);
  console.log(`AgentGuard issues: ${result.issues.length}`);

  if (apiUrl) {
    await uploadScanResult(result, apiUrl, apiKey);
  }

  if (process.env["GITHUB_STEP_SUMMARY"]) {
    await appendFile(process.env["GITHUB_STEP_SUMMARY"], `${report}\n`);
  }

  if (input("comment-pr") === "true") {
    await upsertPullRequestComment(report, input("github-token"));
  }

  if (mode === "blocking" && hasBlockingIssue(result, failOn)) {
    process.exitCode = 1;
  }
}

function input(name: string): string | undefined {
  const value = process.env[`INPUT_${name.toUpperCase().replaceAll("-", "_")}`];
  return value && value.length > 0 ? value : undefined;
}

async function upsertPullRequestComment(
  report: string,
  token = process.env["GITHUB_TOKEN"]
): Promise<void> {
  const eventPath = process.env["GITHUB_EVENT_PATH"];
  const repository = process.env["GITHUB_REPOSITORY"];

  if (!token || !eventPath || !repository) {
    console.log(
      "AgentGuard skipped PR comment because GitHub context or token is missing."
    );
    return;
  }

  const event = JSON.parse(await readFile(eventPath, "utf8")) as {
    pull_request?: {
      number?: number;
    };
  };
  const pullNumber = event.pull_request?.number;

  if (!pullNumber) {
    console.log(
      "AgentGuard skipped PR comment because this event is not a pull request."
    );
    return;
  }

  const marker = "<!-- agentguard-report -->";
  const body = `${marker}\n${report}`;
  const apiBase = process.env["GITHUB_API_URL"] ?? "https://api.github.com";
  const commentsUrl = `${apiBase}/repos/${repository}/issues/${pullNumber}/comments`;
  const headers = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    "x-github-api-version": "2022-11-28"
  };
  const existingResponse = await fetch(`${commentsUrl}?per_page=100`, { headers });

  if (!existingResponse.ok) {
    throw new Error(`Failed to list PR comments with HTTP ${existingResponse.status}.`);
  }

  const comments = (await existingResponse.json()) as Array<{
    id: number;
    body?: string;
  }>;
  const existing = comments.find((comment) => comment.body?.includes(marker));
  const response = await fetch(
    existing ? `${commentsUrl}/${existing.id}` : commentsUrl,
    {
      method: existing ? "PATCH" : "POST",
      headers,
      body: JSON.stringify({ body })
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to write PR comment with HTTP ${response.status}.`);
  }
}

async function uploadScanResult(
  result: ScanResult,
  apiUrl: string,
  apiKey?: string
): Promise<void> {
  const response = await fetch(new URL("/api/scans", apiUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {})
    },
    body: JSON.stringify(result)
  });

  if (!response.ok) {
    throw new Error(`AgentGuard scan upload failed with HTTP ${response.status}.`);
  }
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
