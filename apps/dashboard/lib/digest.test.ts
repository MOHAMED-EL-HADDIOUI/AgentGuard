import { afterEach, describe, expect, it, type Mock, vi } from "vitest";

vi.mock("./store", () => ({
  defaultOrgId: () => "org_demo",
  getDashboardData: vi.fn()
}));

vi.mock("./notifications", () => ({
  sendEmailMessage: vi.fn()
}));

import type { NotificationResult } from "./notifications";
import { sendEmailMessage } from "./notifications";
import { getDashboardData } from "./store";
import { buildDigestSummary, sendWeeklyDigest } from "./digest";
import type { DashboardData } from "./store-types";

const sampleData: DashboardData = {
  org: { id: "org_demo", name: "AgentGuard Demo", plan: "free" },
  repos: [
    {
      id: "repo_1",
      orgId: "org_demo",
      name: "web-app",
      provider: "github",
      healthScore: 83,
      openIssues: 4,
      criticalIssues: 1,
      trend: [80, 83]
    },
    {
      id: "repo_2",
      orgId: "org_demo",
      name: "core-engine",
      provider: "manual",
      healthScore: 100,
      openIssues: 0,
      criticalIssues: 0,
      trend: [100]
    }
  ],
  recentScans: [
    {
      id: "scan_1",
      repoId: "repo_1",
      source: "cli",
      startedAt: "2026-08-01T00:00:00.000Z",
      finishedAt: "2026-08-01T00:00:01.000Z",
      healthScore: 83
    }
  ],
  openIssues: [
    {
      id: "issue_1",
      scanId: "scan_1",
      detectorCode: "cloud-sync",
      code: "CLOUD_SYNC_REPO",
      severity: "critical",
      filePath: "C:/Users/demo/web-app",
      message: "Repo is in a synced folder.",
      status: "open"
    },
    {
      id: "issue_2",
      scanId: "scan_1",
      detectorCode: "line-endings",
      code: "LINE_ENDINGS",
      severity: "low",
      message: "Mixed line endings detected.",
      status: "open"
    }
  ],
  apiKeys: [],
  auditLog: []
};

const mockGetData = getDashboardData as Mock<
  () => Promise<DashboardData | undefined>
>;
const mockSendEmail = sendEmailMessage as Mock<
  (input: {
    to: string;
    subject: string;
    text: string;
  }) => Promise<NotificationResult>
>;

afterEach(() => {
  vi.resetAllMocks();
});

describe("buildDigestSummary", () => {
  it("computes averages and counts from dashboard data", () => {
    const summary = buildDigestSummary(sampleData);

    expect(summary.repoCount).toBe(2);
    expect(summary.averageScore).toBe(92);
    expect(summary.openIssues).toBe(2);
    expect(summary.criticalIssues).toBe(1);
    expect(summary.subject).toContain("AgentGuard Demo");
    expect(summary.subject).toContain("92/100");
  });

  it("renders a per-repo table and headline issues", () => {
    const summary = buildDigestSummary(sampleData);

    expect(summary.text).toContain("- web-app");
    expect(summary.text).toContain("83/100");
    expect(summary.text).toContain("Issues needing attention:");
    expect(summary.text).toContain("[critical] cloud-sync: Repo is in a synced folder.");
  });

  it("sorts headline issues by severity descending", () => {
    const summary = buildDigestSummary(sampleData);
    const criticalLine = summary.text.indexOf("[critical]");
    const lowLine = summary.text.indexOf("[low]");

    expect(criticalLine).toBeGreaterThan(-1);
    expect(lowLine).toBeGreaterThan(criticalLine);
  });

  it("handles an org with no repos", () => {
    const empty: DashboardData = {
      ...sampleData,
      repos: [],
      recentScans: [],
      openIssues: []
    };

    const summary = buildDigestSummary(empty);

    expect(summary.averageScore).toBe(100);
    expect(summary.repoCount).toBe(0);
    expect(summary.text).toContain("No open issues");
  });
});

describe("sendWeeklyDigest", () => {
  it("builds a summary and sends it via email", async () => {
    mockGetData.mockResolvedValue(sampleData);
    mockSendEmail.mockResolvedValue({
      delivered: true,
      channel: "email",
      target: "ops@example.com",
      provider: "resend",
      message: "Notification delivered."
    });

    const result = await sendWeeklyDigest({});

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const sent = mockSendEmail.mock.calls[0]?.[0];
    expect(sent?.subject).toContain("92/100");
    expect(sent?.text).toContain("- web-app");
    expect(result.delivered).toBe(true);
    expect(result.provider).toBe("resend");
    expect(result.summary.averageScore).toBe(92);
  });

  it("throws when the org does not exist", async () => {
    mockGetData.mockResolvedValue(undefined);

    await expect(sendWeeklyDigest({})).rejects.toThrow("not found");
  });

  it("surfaces provider failures without throwing", async () => {
    mockGetData.mockResolvedValue(sampleData);
    mockSendEmail.mockResolvedValue({
      delivered: false,
      channel: "email",
      target: "local",
      provider: "local",
      message: "Set RESEND_API_KEY and a target email."
    });

    const result = await sendWeeklyDigest({});

    expect(result.delivered).toBe(false);
    expect(result.provider).toBe("local");
  });
});