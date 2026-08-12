import type { ScanIssue, ScanResult } from "@agentguard/core";

export type RepoProvider = "github" | "gitlab" | "manual";
export type ScanSource = "cli" | "ci" | "daemon" | "ide";
export type IssueStatus = "open" | "fixed" | "ignored";
export type Plan = "free" | "pro" | "team" | "enterprise";
export type AuthProvider = "github" | "gitlab";
export type OrgRole = "admin" | "member" | "viewer";

export interface UserRecord {
  id: string;
  provider: AuthProvider;
  providerId: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface OrgMemberRecord {
  orgId: string;
  userId: string;
  role: OrgRole;
}

export interface FindOrCreateUserInput {
  provider: AuthProvider;
  providerId: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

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

export interface StoredApiKeyRecord extends ApiKeyRecord {
  keyHash: string;
}

export interface StoreState {
  orgs: OrgRecord[];
  repos: RepoRecord[];
  scans: ScanRecord[];
  issues: IssueRecord[];
  apiKeys: StoredApiKeyRecord[];
  auditLog: AuditLogRecord[];
  users: UserRecord[];
  members: OrgMemberRecord[];
}

export interface AuditInput {
  orgId: string;
  actor?: string;
  action: string;
  target?: string;
}

export interface RegisterRepoInput {
  orgId?: string;
  name: string;
  provider?: RepoProvider;
  remoteUrl?: string;
}

export interface StoreAdapter {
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
  resolveIssue(issueId: string, status: IssueStatus): Promise<IssueRecord | undefined>;
  createApiKey(
    orgId: string,
    name?: string
  ): Promise<{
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
  getRepoOrgId(repoId: string): Promise<string | undefined>;
  getIssueOrgId(issueId: string): Promise<string | undefined>;
  listRepos(orgId: string): Promise<RepoRecord[]>;
  deleteApiKey(orgId: string, keyId: string): Promise<boolean>;
  getOrgIssues(orgId: string): Promise<IssueRecord[]>;
  findOrCreateUser(input: FindOrCreateUserInput): Promise<UserRecord>;
  createOrg(name: string): Promise<OrgRecord>;
  ensureMembership(input: {
    userId: string;
    orgId: string;
    role: OrgRole;
  }): Promise<OrgMemberRecord>;
  getMemberships(userId: string): Promise<OrgMemberRecord[]>;
}

export interface ApiKeyAuth {
  orgId: string;
  apiKeyId: string;
}
