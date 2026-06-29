import { createHash, randomBytes } from "node:crypto";
import path from "node:path";

import type { ScanIssue, ScanResult } from "@agentguard/core";

export type RepoProvider = "github" | "gitlab" | "manual";
export type ScanSource = "cli" | "ci" | "daemon" | "ide";
export type IssueStatus = "open" | "fixed" | "ignored";
export type Plan = "free" | "pro" | "team" | "enterprise";

export interface OrgRecord {
  id: string;
  name: string;
  plan: Plan;
  stripeCustomerId?: string;
}

export interface RepoRecord {
  id: string;
  orgId: string;
  name: string;
  provider: RepoProvider;
  remoteUrl?: string;
  lastScanAt?: string;
}

export interface ScanRecord {
  id: string;
  repoId: string;
  source: ScanSource;
  triggeredBy?: string;
  startedAt: string;
  finishedAt: string;
  healthScore: number;
}

export interface IssueRecord {
  id: string;
  scanId: string;
  detectorCode: string;
  code: string;
  severity: ScanIssue["severity"];
  filePath?: string;
  message: string;
  recommendation?: string;
  status: IssueStatus;
}

export interface ApiKeyRecord {
  id: string;
  orgId: string;
  name?: string;
  keyPreview: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  orgId: string;
  actor?: string;
  action: string;
  target?: string;
  createdAt: string;
}

export interface DashboardData {
  org: OrgRecord;
  repos: Array<
    RepoRecord & {
      healthScore: number;
      openIssues: number;
      criticalIssues: number;
      trend: number[];
    }
  >;
  recentScans: ScanRecord[];
  openIssues: IssueRecord[];
  apiKeys: ApiKeyRecord[];
  auditLog: AuditLogRecord[];
}

export interface ScanUpload extends ScanResult {
  orgId?: string;
  repoName?: string;
  provider?: RepoProvider;
  remoteUrl?: string;
  source?: ScanSource;
  triggeredBy?: string;
}

interface StoredApiKeyRecord extends ApiKeyRecord {
  keyHash: string;
}

interface StoreState {
  orgs: OrgRecord[];
  repos: RepoRecord[];
  scans: ScanRecord[];
  issues: IssueRecord[];
  apiKeys: StoredApiKeyRecord[];
  auditLog: AuditLogRecord[];
}

interface AuditInput {
  orgId: string;
  actor?: string;
  action: string;
  target?: string;
}

interface StoreAdapter {
  getDashboardData(orgId: string): Promise<DashboardData | undefined>;
  registerRepo(input: RegisterRepoInput): Promise<RepoRecord>;
  createScan(upload: ScanUpload): Promise<{
    repo: RepoRecord;
    scan: ScanRecord;
    issues: IssueRecord[];
  }>;
  getRepoScans(repoId: string): Promise<ScanRecord[]>;
  getRepoHealth(repoId: string): Promise<{
    score: number;
    trend: number[];
    openIssues: number;
  }>;
  resolveIssue(
    issueId: string,
    status: IssueStatus
  ): Promise<IssueRecord | undefined>;
  createApiKey(orgId: string, name?: string): Promise<{
    apiKey: ApiKeyRecord;
    token: string;
  }>;
  listApiKeys(orgId: string): Promise<ApiKeyRecord[]>;
  authenticateApiKey(token: string): Promise<ApiKeyAuth | undefined>;
  updateOrgPlan(input: {
    orgId: string;
    plan: Plan;
    stripeCustomerId?: string;
    actor?: string;
  }): Promise<OrgRecord | undefined>;
  recordAudit(input: AuditInput): Promise<AuditLogRecord>;
}

interface RegisterRepoInput {
  orgId?: string;
  name: string;
  provider?: RepoProvider;
  remoteUrl?: string;
}

export interface ApiKeyAuth {
  orgId: string;
  apiKeyId: string;
}

const DEFAULT_ORG: OrgRecord = {
  id: "org_demo",
  name: "AgentGuard Demo",
  plan: "free"
};

const globalStore = globalThis as typeof globalThis & {
  __agentguardStore?: StoreState;
  __agentguardAdapter?: Promise<StoreAdapter>;
};

export function defaultOrgId(): string {
  return DEFAULT_ORG.id;
}

export async function getDashboardData(
  orgId = DEFAULT_ORG.id
): Promise<DashboardData | undefined> {
  return (await adapter()).getDashboardData(orgId);
}

export async function registerRepo(input: RegisterRepoInput): Promise<RepoRecord> {
  return (await adapter()).registerRepo(input);
}

export async function createScan(upload: ScanUpload): Promise<{
  repo: RepoRecord;
  scan: ScanRecord;
  issues: IssueRecord[];
}> {
  return (await adapter()).createScan(upload);
}

export async function getRepoScans(repoId: string): Promise<ScanRecord[]> {
  return (await adapter()).getRepoScans(repoId);
}

export async function getRepoHealth(repoId: string): Promise<{
  score: number;
  trend: number[];
  openIssues: number;
}> {
  return (await adapter()).getRepoHealth(repoId);
}

export async function resolveIssue(
  issueId: string,
  status: IssueStatus
): Promise<IssueRecord | undefined> {
  return (await adapter()).resolveIssue(issueId, status);
}

export async function createApiKey(
  orgId: string,
  name?: string
): Promise<{ apiKey: ApiKeyRecord; token: string }> {
  return (await adapter()).createApiKey(orgId, name);
}

export async function listApiKeys(orgId: string): Promise<ApiKeyRecord[]> {
  return (await adapter()).listApiKeys(orgId);
}

export async function authenticateApiKey(
  token: string
): Promise<ApiKeyAuth | undefined> {
  return (await adapter()).authenticateApiKey(token);
}

export async function updateOrgPlan(input: {
  orgId: string;
  plan: Plan;
  stripeCustomerId?: string;
  actor?: string;
}): Promise<OrgRecord | undefined> {
  return (await adapter()).updateOrgPlan(input);
}

export async function recordAudit(input: AuditInput): Promise<AuditLogRecord> {
  return (await adapter()).recordAudit(input);
}

export function apiKeyRequired(): boolean {
  return process.env["AGENTGUARD_REQUIRE_API_KEY"] === "true";
}

function adapter(): Promise<StoreAdapter> {
  globalStore.__agentguardAdapter ??= createAdapter();
  return globalStore.__agentguardAdapter;
}

async function createAdapter(): Promise<StoreAdapter> {
  if (process.env["DATABASE_URL"] && process.env["AGENTGUARD_USE_PRISMA"] !== "false") {
    const prisma = await loadPrismaClient();

    if (prisma) {
      return new PrismaStoreAdapter(prisma);
    }

    console.warn(
      "AgentGuard dashboard could not load @prisma/client; falling back to the in-memory development store."
    );
  }

  globalStore.__agentguardStore ??= seedState();
  return new MemoryStoreAdapter(globalStore.__agentguardStore);
}

class MemoryStoreAdapter implements StoreAdapter {
  constructor(private readonly current: StoreState) {}

  getDashboardData(orgId: string): Promise<DashboardData | undefined> {
    const org = this.org(orgId);

    if (!org) {
      return Promise.resolve(undefined);
    }

    return Promise.resolve(dashboardData(this.current, org));
  }

  registerRepo(input: RegisterRepoInput): Promise<RepoRecord> {
    const orgId = input.orgId ?? DEFAULT_ORG.id;
    ensureOrg(this.current, orgId);

    const existing = this.current.repos.find(
      (repo) => repo.orgId === orgId && repo.name === input.name
    );

    if (existing) {
      return Promise.resolve(existing);
    }

    const repo: RepoRecord = {
      id: createId("repo"),
      orgId,
      name: input.name,
      provider: input.provider ?? "manual"
    };

    if (input.remoteUrl) {
      repo.remoteUrl = input.remoteUrl;
    }

    this.current.repos.push(repo);
    return Promise.resolve(repo);
  }

  async createScan(upload: ScanUpload): Promise<{
    repo: RepoRecord;
    scan: ScanRecord;
    issues: IssueRecord[];
  }> {
    const orgId = upload.orgId ?? DEFAULT_ORG.id;
    const repoInput: RegisterRepoInput = {
      orgId,
      name: (upload.repoName ?? path.basename(upload.root)) || "local-repository"
    };

    if (upload.provider) {
      repoInput.provider = upload.provider;
    }

    if (upload.remoteUrl) {
      repoInput.remoteUrl = upload.remoteUrl;
    }

    const repo = await this.registerRepo(repoInput);
    const scan: ScanRecord = {
      id: createId("scan"),
      repoId: repo.id,
      source: upload.source ?? "cli",
      startedAt: upload.startedAt,
      finishedAt: upload.finishedAt,
      healthScore: upload.healthScore
    };

    if (upload.triggeredBy) {
      scan.triggeredBy = upload.triggeredBy;
    }

    const issues = upload.issues.map((issue) => toIssueRecord(scan.id, issue));

    repo.lastScanAt = scan.finishedAt;
    this.current.scans.push(scan);
    this.current.issues.push(...issues);

    const auditInput: AuditInput = {
      orgId,
      action: "scan.created",
      target: repo.id
    };

    if (upload.triggeredBy) {
      auditInput.actor = upload.triggeredBy;
    }

    await this.recordAudit(auditInput);

    return { repo, scan, issues };
  }

  getRepoScans(repoId: string): Promise<ScanRecord[]> {
    return Promise.resolve(
      scansForRepo(this.current, repoId)
        .slice()
        .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
    );
  }

  getRepoHealth(repoId: string): Promise<{
    score: number;
    trend: number[];
    openIssues: number;
  }> {
    return Promise.resolve(repoHealth(this.current, repoId));
  }

  async resolveIssue(
    issueId: string,
    status: IssueStatus
  ): Promise<IssueRecord | undefined> {
    const issue = this.current.issues.find((entry) => entry.id === issueId);

    if (!issue) {
      return undefined;
    }

    issue.status = status;
    await this.recordAudit({
      orgId: issueOrgId(this.current, issue) ?? DEFAULT_ORG.id,
      action: `issue.${status}`,
      target: issue.id
    });
    return issue;
  }

  async createApiKey(
    orgId: string,
    name?: string
  ): Promise<{ apiKey: ApiKeyRecord; token: string }> {
    ensureOrg(this.current, orgId);

    const token = createApiToken();
    const stored: StoredApiKeyRecord = {
      id: createId("key"),
      orgId,
      keyHash: hashToken(token),
      keyPreview: previewToken(token),
      createdAt: new Date().toISOString()
    };

    if (name) {
      stored.name = name;
    }

    this.current.apiKeys.push(stored);
    await this.recordAudit({
      orgId,
      action: "api_key.created",
      target: stored.id
    });

    return { apiKey: publicApiKey(stored), token };
  }

  listApiKeys(orgId: string): Promise<ApiKeyRecord[]> {
    return Promise.resolve(
      this.current.apiKeys
        .filter((key) => key.orgId === orgId)
        .map(publicApiKey)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    );
  }

  authenticateApiKey(token: string): Promise<ApiKeyAuth | undefined> {
    const keyHash = hashToken(token);
    const key = this.current.apiKeys.find((entry) => entry.keyHash === keyHash);

    if (!key) {
      return Promise.resolve(undefined);
    }

    key.lastUsedAt = new Date().toISOString();
    return Promise.resolve({ orgId: key.orgId, apiKeyId: key.id });
  }

  async updateOrgPlan(input: {
    orgId: string;
    plan: Plan;
    stripeCustomerId?: string;
    actor?: string;
  }): Promise<OrgRecord | undefined> {
    const org = ensureOrg(this.current, input.orgId);
    org.plan = input.plan;

    if (input.stripeCustomerId) {
      org.stripeCustomerId = input.stripeCustomerId;
    }

    const auditInput: AuditInput = {
      orgId: input.orgId,
      action: "org.plan_updated",
      target: input.plan
    };

    if (input.actor) {
      auditInput.actor = input.actor;
    }

    await this.recordAudit(auditInput);

    return org;
  }

  recordAudit(input: AuditInput): Promise<AuditLogRecord> {
    const entry: AuditLogRecord = {
      id: createId("audit"),
      orgId: input.orgId,
      action: input.action,
      createdAt: new Date().toISOString()
    };

    if (input.actor) {
      entry.actor = input.actor;
    }

    if (input.target) {
      entry.target = input.target;
    }

    this.current.auditLog.push(entry);
    return Promise.resolve(entry);
  }

  private org(orgId: string): OrgRecord | undefined {
    return this.current.orgs.find((org) => org.id === orgId);
  }
}

class PrismaStoreAdapter implements StoreAdapter {
  constructor(private readonly client: PrismaClientLike) {}

  async getDashboardData(orgId: string): Promise<DashboardData | undefined> {
    const org = await this.ensureOrg(orgId, false);

    if (!org) {
      return undefined;
    }

    const repos = (await this.client.repo.findMany({
      where: { orgId }
    })).map(toRepoRecord);
    const repoIds = repos.map((repo) => repo.id);
    const scans = (await this.client.scan.findMany({
      where: { repoId: { in: repoIds } }
    })).map(toScanRecord);
    const scanIds = scans.map((scan) => scan.id);
    const issues = (await this.client.issue.findMany({
      where: { scanId: { in: scanIds } }
    })).map(toIssueRecordFromDb);
    const apiKeys = await this.listApiKeys(orgId);
    const auditLog = (await this.client.auditLog.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
      take: 25
    })).map(toAuditLogRecord);

    return dashboardData(
      { orgs: [org], repos, scans, issues, apiKeys: [], auditLog },
      org,
      apiKeys
    );
  }

  async registerRepo(input: RegisterRepoInput): Promise<RepoRecord> {
    const orgId = input.orgId ?? DEFAULT_ORG.id;
    await this.ensureOrg(orgId, true);

    const existing = await this.client.repo.findFirst({
      where: { orgId, name: input.name }
    });

    if (existing) {
      return toRepoRecord(existing);
    }

    const data: Record<string, unknown> = {
      orgId,
      name: input.name,
      provider: input.provider ?? "manual"
    };

    if (input.remoteUrl) {
      data["remoteUrl"] = input.remoteUrl;
    }

    return toRepoRecord(await this.client.repo.create({ data }));
  }

  async createScan(upload: ScanUpload): Promise<{
    repo: RepoRecord;
    scan: ScanRecord;
    issues: IssueRecord[];
  }> {
    const orgId = upload.orgId ?? DEFAULT_ORG.id;
    const repoInput: RegisterRepoInput = {
      orgId,
      name: (upload.repoName ?? path.basename(upload.root)) || "local-repository"
    };

    if (upload.provider) {
      repoInput.provider = upload.provider;
    }

    if (upload.remoteUrl) {
      repoInput.remoteUrl = upload.remoteUrl;
    }

    const repo = await this.registerRepo(repoInput);
    const scanData: Record<string, unknown> = {
      repoId: repo.id,
      source: upload.source ?? "cli",
      startedAt: new Date(upload.startedAt),
      finishedAt: new Date(upload.finishedAt),
      healthScore: upload.healthScore
    };

    if (upload.triggeredBy) {
      scanData["triggeredBy"] = upload.triggeredBy;
    }

    const scan = toScanRecord(await this.client.scan.create({ data: scanData }));
    const issues: IssueRecord[] = [];

    for (const issue of upload.issues) {
      issues.push(
        toIssueRecordFromDb(
          await this.client.issue.create({ data: issueCreateData(scan.id, issue) })
        )
      );
    }

    await this.client.repo.update({
      where: { id: repo.id },
      data: { lastScanAt: new Date(upload.finishedAt) }
    });
    const auditInput: AuditInput = {
      orgId,
      action: "scan.created",
      target: repo.id
    };

    if (upload.triggeredBy) {
      auditInput.actor = upload.triggeredBy;
    }

    await this.recordAudit(auditInput);

    const updatedRepo: RepoRecord = { ...repo, lastScanAt: scan.finishedAt };
    return { repo: updatedRepo, scan, issues };
  }

  async getRepoScans(repoId: string): Promise<ScanRecord[]> {
    return (await this.client.scan.findMany({
      where: { repoId },
      orderBy: { startedAt: "desc" }
    })).map(toScanRecord);
  }

  async getRepoHealth(repoId: string): Promise<{
    score: number;
    trend: number[];
    openIssues: number;
  }> {
    const scans = (await this.client.scan.findMany({
      where: { repoId },
      orderBy: { startedAt: "asc" }
    })).map(toScanRecord);
    const latest = scans[scans.length - 1];

    if (!latest) {
      return { score: 100, trend: [], openIssues: 0 };
    }

    const openIssues = await this.client.issue.findMany({
      where: { scanId: latest.id, status: "open" }
    });

    return {
      score: latest.healthScore,
      trend: scans.slice(-12).map((scan) => scan.healthScore),
      openIssues: openIssues.length
    };
  }

  async resolveIssue(
    issueId: string,
    status: IssueStatus
  ): Promise<IssueRecord | undefined> {
    try {
      const issue = toIssueRecordFromDb(
        await this.client.issue.update({
          where: { id: issueId },
          data: { status }
        })
      );
      const orgId = await this.orgIdForIssue(issue);
      await this.recordAudit({
        orgId: orgId ?? DEFAULT_ORG.id,
        action: `issue.${status}`,
        target: issue.id
      });

      return issue;
    } catch {
      return undefined;
    }
  }

  async createApiKey(
    orgId: string,
    name?: string
  ): Promise<{ apiKey: ApiKeyRecord; token: string }> {
    await this.ensureOrg(orgId, true);

    const token = createApiToken();
    const data: Record<string, unknown> = {
      orgId,
      keyHash: hashToken(token),
      keyPreview: previewToken(token)
    };

    if (name) {
      data["name"] = name;
    }

    const apiKey = toApiKeyRecord(await this.client.apiKey.create({ data }));
    await this.recordAudit({
      orgId,
      action: "api_key.created",
      target: apiKey.id
    });

    return { apiKey, token };
  }

  async listApiKeys(orgId: string): Promise<ApiKeyRecord[]> {
    return (await this.client.apiKey.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" }
    })).map(toApiKeyRecord);
  }

  async authenticateApiKey(token: string): Promise<ApiKeyAuth | undefined> {
    const key = await this.client.apiKey.findFirst({
      where: { keyHash: hashToken(token) }
    });

    if (!key) {
      return undefined;
    }

    const record = toApiKeyRecord(key);
    await this.client.apiKey.update({
      where: { id: record.id },
      data: { lastUsedAt: new Date() }
    });

    return { orgId: record.orgId, apiKeyId: record.id };
  }

  async updateOrgPlan(input: {
    orgId: string;
    plan: Plan;
    stripeCustomerId?: string;
    actor?: string;
  }): Promise<OrgRecord | undefined> {
    const data: Record<string, unknown> = { plan: input.plan };

    if (input.stripeCustomerId) {
      data["stripeCustomerId"] = input.stripeCustomerId;
    }

    try {
      const org = toOrgRecord(
        await this.client.org.update({
          where: { id: input.orgId },
          data
        })
      );
      const auditInput: AuditInput = {
        orgId: input.orgId,
        action: "org.plan_updated",
        target: input.plan
      };

      if (input.actor) {
        auditInput.actor = input.actor;
      }

      await this.recordAudit(auditInput);

      return org;
    } catch {
      return undefined;
    }
  }

  async recordAudit(input: {
    orgId: string;
    actor?: string;
    action: string;
    target?: string;
  }): Promise<AuditLogRecord> {
    const data: Record<string, unknown> = {
      orgId: input.orgId,
      action: input.action
    };

    if (input.actor) {
      data["actor"] = input.actor;
    }

    if (input.target) {
      data["target"] = input.target;
    }

    return toAuditLogRecord(await this.client.auditLog.create({ data }));
  }

  private async ensureOrg(
    orgId: string,
    createWhenMissing: boolean
  ): Promise<OrgRecord | undefined> {
    const existing = await this.client.org.findUnique({ where: { id: orgId } });

    if (existing) {
      return toOrgRecord(existing);
    }

    if (!createWhenMissing && orgId !== DEFAULT_ORG.id) {
      return undefined;
    }

    const org = orgId === DEFAULT_ORG.id ? DEFAULT_ORG : { ...DEFAULT_ORG, id: orgId };
    return toOrgRecord(await this.client.org.create({ data: org }));
  }

  private async orgIdForIssue(issue: IssueRecord): Promise<string | undefined> {
    const scan = await this.client.scan.findUnique({ where: { id: issue.scanId } });

    if (!scan) {
      return undefined;
    }

    const repoId = stringField(scan, "repoId");

    if (!repoId) {
      return undefined;
    }

    const repo = await this.client.repo.findUnique({ where: { id: repoId } });
    return repo ? stringField(repo, "orgId") : undefined;
  }
}

function dashboardData(
  current: StoreState,
  org: OrgRecord,
  apiKeys = current.apiKeys
    .filter((key) => key.orgId === org.id)
    .map(publicApiKey)
): DashboardData {
  const latestScanIds = new Set(
    current.repos
      .filter((repo) => repo.orgId === org.id)
      .map((repo) => latestScanForRepo(current, repo.id)?.id)
      .filter((id): id is string => Boolean(id))
  );
  const repos = current.repos
    .filter((repo) => repo.orgId === org.id)
    .map((repo) => {
      const scans = scansForRepo(current, repo.id);
      const latestScan = scans[scans.length - 1];
      const latestIssues = latestScan
        ? current.issues.filter(
            (issue) => issue.scanId === latestScan.id && issue.status === "open"
          )
        : [];

      return {
        ...repo,
        healthScore: latestScan?.healthScore ?? 100,
        openIssues: latestIssues.length,
        criticalIssues: latestIssues.filter((issue) => issue.severity === "critical")
          .length,
        trend: scans.slice(-8).map((scan) => scan.healthScore)
      };
    });

  return {
    org,
    repos,
    recentScans: current.scans
      .filter((scan) => repos.some((repo) => repo.id === scan.repoId))
      .slice()
      .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
      .slice(0, 10),
    openIssues: current.issues
      .filter((issue) => issue.status === "open" && latestScanIds.has(issue.scanId))
      .slice()
      .sort((left, right) => severityRank(right.severity) - severityRank(left.severity))
      .slice(0, 20),
    apiKeys,
    auditLog: current.auditLog
      .filter((entry) => entry.orgId === org.id)
      .slice()
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 25)
  };
}

function scansForRepo(current: StoreState, repoId: string): ScanRecord[] {
  return current.scans
    .filter((scan) => scan.repoId === repoId)
    .slice()
    .sort((left, right) => left.startedAt.localeCompare(right.startedAt));
}

function latestScanForRepo(
  current: StoreState,
  repoId: string
): ScanRecord | undefined {
  const scans = scansForRepo(current, repoId);
  return scans[scans.length - 1];
}

function repoHealth(current: StoreState, repoId: string): {
  score: number;
  trend: number[];
  openIssues: number;
} {
  const scans = scansForRepo(current, repoId);
  const latest = scans[scans.length - 1];

  return {
    score: latest?.healthScore ?? 100,
    trend: scans.slice(-12).map((scan) => scan.healthScore),
    openIssues: latest
      ? current.issues.filter(
          (issue) => issue.scanId === latest.id && issue.status === "open"
        ).length
      : 0
  };
}

function toIssueRecord(scanId: string, issue: ScanIssue): IssueRecord {
  const record: IssueRecord = {
    id: createId("issue"),
    scanId,
    detectorCode: issue.detectorCode,
    code: issue.code,
    severity: issue.severity,
    message: issue.message,
    status: "open"
  };

  if (issue.filePath) {
    record.filePath = issue.filePath;
  }

  if (issue.recommendation) {
    record.recommendation = issue.recommendation;
  }

  return record;
}

function issueCreateData(scanId: string, issue: ScanIssue): Record<string, unknown> {
  const data: Record<string, unknown> = {
    scanId,
    detectorCode: issue.detectorCode,
    code: issue.code,
    severity: issue.severity,
    message: issue.message,
    status: "open"
  };

  if (issue.filePath) {
    data["filePath"] = issue.filePath;
  }

  if (issue.recommendation) {
    data["recommendation"] = issue.recommendation;
  }

  return data;
}

function seedState(): StoreState {
  const repo: RepoRecord = {
    id: "repo_demo",
    orgId: DEFAULT_ORG.id,
    name: "local-workspace",
    provider: "manual",
    lastScanAt: new Date().toISOString()
  };
  const scan: ScanRecord = {
    id: "scan_demo",
    repoId: repo.id,
    source: "cli",
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    finishedAt: new Date(Date.now() - 3_599_000).toISOString(),
    healthScore: 100
  };

  return {
    orgs: [DEFAULT_ORG],
    repos: [repo],
    scans: [scan],
    issues: [],
    apiKeys: [],
    auditLog: []
  };
}

function ensureOrg(current: StoreState, orgId: string): OrgRecord {
  let org = current.orgs.find((entry) => entry.id === orgId);

  if (!org) {
    org = orgId === DEFAULT_ORG.id ? { ...DEFAULT_ORG } : { ...DEFAULT_ORG, id: orgId };
    current.orgs.push(org);
  }

  return org;
}

function issueOrgId(
  current: StoreState,
  issue: IssueRecord
): string | undefined {
  const scan = current.scans.find((entry) => entry.id === issue.scanId);
  const repo = scan
    ? current.repos.find((entry) => entry.id === scan.repoId)
    : undefined;
  return repo?.orgId;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function createApiToken(): string {
  return `ag_${randomBytes(32).toString("base64url")}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function previewToken(token: string): string {
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

function publicApiKey(key: StoredApiKeyRecord): ApiKeyRecord {
  const record: ApiKeyRecord = {
    id: key.id,
    orgId: key.orgId,
    keyPreview: key.keyPreview,
    createdAt: key.createdAt
  };

  if (key.name) {
    record.name = key.name;
  }

  if (key.lastUsedAt) {
    record.lastUsedAt = key.lastUsedAt;
  }

  return record;
}

function severityRank(severity: ScanIssue["severity"]): number {
  const ranks: Record<ScanIssue["severity"], number> = {
    info: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4
  };

  return ranks[severity];
}

interface PrismaClientLike {
  org: PrismaModel;
  repo: PrismaModel;
  scan: PrismaModel;
  issue: PrismaModel;
  apiKey: PrismaModel;
  auditLog: PrismaModel;
}

interface PrismaModel {
  findUnique(args: unknown): Promise<unknown>;
  findFirst(args: unknown): Promise<unknown>;
  findMany(args?: unknown): Promise<unknown[]>;
  create(args: unknown): Promise<unknown>;
  update(args: unknown): Promise<unknown>;
}

interface PrismaClientModule {
  PrismaClient: new () => PrismaClientLike;
}

async function loadPrismaClient(): Promise<PrismaClientLike | undefined> {
  try {
    const moduleName = "@prisma/client";
    const imported = (await import(moduleName)) as unknown;

    if (!isPrismaClientModule(imported)) {
      return undefined;
    }

    return new imported.PrismaClient();
  } catch {
    return undefined;
  }
}

function isPrismaClientModule(value: unknown): value is PrismaClientModule {
  const record = objectRecord(value);
  return Boolean(record && typeof record["PrismaClient"] === "function");
}

function toOrgRecord(value: unknown): OrgRecord {
  const record = requiredRecord(value);
  const org: OrgRecord = {
    id: requiredString(record, "id"),
    name: requiredString(record, "name"),
    plan: planValue(record["plan"])
  };
  const stripeCustomerId = optionalString(record["stripeCustomerId"]);

  if (stripeCustomerId) {
    org.stripeCustomerId = stripeCustomerId;
  }

  return org;
}

function toRepoRecord(value: unknown): RepoRecord {
  const record = requiredRecord(value);
  const repo: RepoRecord = {
    id: requiredString(record, "id"),
    orgId: requiredString(record, "orgId"),
    name: requiredString(record, "name"),
    provider: providerValue(record["provider"])
  };
  const remoteUrl = optionalString(record["remoteUrl"]);
  const lastScanAt = dateString(record["lastScanAt"]);

  if (remoteUrl) {
    repo.remoteUrl = remoteUrl;
  }

  if (lastScanAt) {
    repo.lastScanAt = lastScanAt;
  }

  return repo;
}

function toScanRecord(value: unknown): ScanRecord {
  const record = requiredRecord(value);
  const scan: ScanRecord = {
    id: requiredString(record, "id"),
    repoId: requiredString(record, "repoId"),
    source: sourceValue(record["source"]),
    startedAt: dateString(record["startedAt"]) ?? new Date().toISOString(),
    finishedAt: dateString(record["finishedAt"]) ?? new Date().toISOString(),
    healthScore: numberField(record, "healthScore", 100)
  };
  const triggeredBy = optionalString(record["triggeredBy"]);

  if (triggeredBy) {
    scan.triggeredBy = triggeredBy;
  }

  return scan;
}

function toIssueRecordFromDb(value: unknown): IssueRecord {
  const record = requiredRecord(value);
  const issue: IssueRecord = {
    id: requiredString(record, "id"),
    scanId: requiredString(record, "scanId"),
    detectorCode: requiredString(record, "detectorCode"),
    code: requiredString(record, "code"),
    severity: severityValue(record["severity"]),
    message: requiredString(record, "message"),
    status: statusValue(record["status"])
  };
  const filePath = optionalString(record["filePath"]);
  const recommendation = optionalString(record["recommendation"]);

  if (filePath) {
    issue.filePath = filePath;
  }

  if (recommendation) {
    issue.recommendation = recommendation;
  }

  return issue;
}

function toApiKeyRecord(value: unknown): ApiKeyRecord {
  const record = requiredRecord(value);
  const apiKey: ApiKeyRecord = {
    id: requiredString(record, "id"),
    orgId: requiredString(record, "orgId"),
    keyPreview: optionalString(record["keyPreview"]) ?? "ag_...****",
    createdAt: dateString(record["createdAt"]) ?? new Date().toISOString()
  };
  const name = optionalString(record["name"]);
  const lastUsedAt = dateString(record["lastUsedAt"]);

  if (name) {
    apiKey.name = name;
  }

  if (lastUsedAt) {
    apiKey.lastUsedAt = lastUsedAt;
  }

  return apiKey;
}

function toAuditLogRecord(value: unknown): AuditLogRecord {
  const record = requiredRecord(value);
  const audit: AuditLogRecord = {
    id: requiredString(record, "id"),
    orgId: requiredString(record, "orgId"),
    action: requiredString(record, "action"),
    createdAt: dateString(record["createdAt"]) ?? new Date().toISOString()
  };
  const actor = optionalString(record["actor"]);
  const target = optionalString(record["target"]);

  if (actor) {
    audit.actor = actor;
  }

  if (target) {
    audit.target = target;
  }

  return audit;
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

function requiredRecord(value: unknown): Record<string, unknown> {
  const record = objectRecord(value);

  if (!record) {
    throw new Error("Expected database record object.");
  }

  return record;
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];

  if (typeof value !== "string") {
    throw new Error(`Expected ${key} to be a string.`);
  }

  return value;
}

function stringField(record: unknown, key: string): string | undefined {
  const value = objectRecord(record)?.[key];
  return optionalString(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function numberField(
  record: Record<string, unknown>,
  key: string,
  fallback: number
): number {
  const value = record[key];
  return typeof value === "number" ? value : fallback;
}

function dateString(value: unknown): string | undefined {
  if (value instanceof Date) {
    return value.toISOString();
  }

  return optionalString(value);
}

function planValue(value: unknown): Plan {
  return value === "pro" || value === "team" || value === "enterprise"
    ? value
    : "free";
}

function providerValue(value: unknown): RepoProvider {
  return value === "github" || value === "gitlab" || value === "manual"
    ? value
    : "manual";
}

function sourceValue(value: unknown): ScanSource {
  return value === "ci" || value === "daemon" || value === "ide" || value === "cli"
    ? value
    : "cli";
}

function statusValue(value: unknown): IssueStatus {
  return value === "fixed" || value === "ignored" || value === "open"
    ? value
    : "open";
}

function severityValue(value: unknown): ScanIssue["severity"] {
  return value === "critical" ||
    value === "high" ||
    value === "medium" ||
    value === "low" ||
    value === "info"
    ? value
    : "info";
}
