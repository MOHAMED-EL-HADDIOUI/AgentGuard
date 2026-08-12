import { severityRank } from "@agentguard/core";

import { sendEmailMessage } from "./notifications";
import { defaultOrgId, getDashboardData, type DashboardData } from "./store";

export interface DigestSummary {
  orgName: string;
  repoCount: number;
  averageScore: number;
  openIssues: number;
  criticalIssues: number;
  subject: string;
  text: string;
}

export interface DigestResult {
  delivered: boolean;
  provider: "resend" | "local";
  summary: DigestSummary;
  message: string;
}

export function buildDigestSummary(data: DashboardData): DigestSummary {
  const repos = data.repos;
  const openIssues = data.openIssues.filter((issue) => issue.status === "open");
  const criticalIssues = openIssues.filter((issue) => issue.severity === "critical");
  const averageScore =
    repos.length === 0
      ? 100
      : Math.round(
          repos.reduce((total, repo) => total + repo.healthScore, 0) / repos.length
        );

  const repoLines = repos
    .map(
      (repo) =>
        `- ${repo.name.padEnd(24)}${String(repo.healthScore).padStart(3)}/100  ${
          repo.openIssues
        } open (${repo.criticalIssues} critical)`
    )
    .join("\n");

  const headlineIssues = openIssues
    .slice()
    .sort((left, right) => severityRank(right.severity) - severityRank(left.severity))
    .slice(0, 5)
    .map(
      (issue) =>
        `- [${issue.severity}] ${issue.detectorCode}: ${issue.message} (${repoNameFor(
          data,
          issue
        )})`
    )
    .join("\n");

  const text = [
    `AgentGuard digest for ${data.org.name}`,
    "",
    `Repositories: ${repos.length}`,
    `Average health score: ${averageScore}/100`,
    `Open issues: ${openIssues.length} (${criticalIssues.length} critical)`,
    "",
    repoLines,
    ...(headlineIssues
      ? ["", "Issues needing attention:", headlineIssues]
      : ["", "No open issues. Keep the ground steady."])
  ].join("\n");

  return {
    orgName: data.org.name,
    repoCount: repos.length,
    averageScore,
    openIssues: openIssues.length,
    criticalIssues: criticalIssues.length,
    subject: `AgentGuard digest for ${data.org.name} — ${averageScore}/100`,
    text
  };
}

export async function sendWeeklyDigest(input: {
  orgId?: string;
  target?: string;
}): Promise<DigestResult> {
  const orgId = input.orgId ?? defaultOrgId();
  const data = await getDashboardData(orgId);

  if (!data) {
    throw new Error(`Organization ${orgId} not found`);
  }

  const summary = buildDigestSummary(data);
  const result = await sendEmailMessage({
    to: input.target ?? process.env["AGENTGUARD_TEST_EMAIL"] ?? "",
    subject: summary.subject,
    text: summary.text
  });

  return {
    delivered: result.delivered,
    provider: result.provider,
    summary,
    message: result.message
  };
}

function repoNameFor(data: DashboardData, issueId: { scanId: string }): string {
  const scan = data.recentScans.find((entry) => entry.id === issueId.scanId);
  return data.repos.find((repo) => repo.id === scan?.repoId)?.name ?? "unknown repo";
}