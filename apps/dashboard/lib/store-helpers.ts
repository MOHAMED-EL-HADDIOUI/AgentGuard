import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { ScanIssue } from "@agentguard/core";

import type {
  ApiKeyRecord,
  AuditLogRecord,
  AuthProvider,
  IssueRecord,
  IssueStatus,
  OrgMemberRecord,
  OrgRecord,
  OrgRole,
  Plan,
  RepoProvider,
  RepoRecord,
  ScanRecord,
  ScanSource,
  StoredApiKeyRecord,
  UserRecord
} from "./store-types";

export function createId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export function createApiToken(): string {
  return `ag_${randomBytes(32).toString("base64url")}`;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function previewToken(token: string): string {
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

export function publicApiKey(key: StoredApiKeyRecord): ApiKeyRecord {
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

export function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

export function requiredRecord(value: unknown): Record<string, unknown> {
  const record = objectRecord(value);

  if (!record) {
    throw new Error("Expected database record object.");
  }

  return record;
}

export function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];

  if (typeof value !== "string") {
    throw new Error(`Expected ${key} to be a string.`);
  }

  return value;
}

export function stringField(record: unknown, key: string): string | undefined {
  const value = objectRecord(record)?.[key];
  return optionalString(value);
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function numberField(
  record: Record<string, unknown>,
  key: string,
  fallback: number
): number {
  const value = record[key];
  return typeof value === "number" ? value : fallback;
}

export function dateString(value: unknown): string | undefined {
  if (value instanceof Date) {
    return value.toISOString();
  }

  return optionalString(value);
}

export function planValue(value: unknown): Plan {
  return value === "pro" || value === "team" || value === "enterprise" ? value : "free";
}

export function providerValue(value: unknown): RepoProvider {
  return value === "github" || value === "gitlab" || value === "manual"
    ? value
    : "manual";
}

export function sourceValue(value: unknown): ScanSource {
  return value === "ci" || value === "daemon" || value === "ide" || value === "cli"
    ? value
    : "cli";
}

export function authProviderValue(value: unknown): AuthProvider {
  return value === "github" || value === "gitlab" ? value : "github";
}

export function roleValue(value: unknown): OrgRole {
  return value === "member" || value === "viewer" ? value : "admin";
}

export function statusValue(value: unknown): IssueStatus {
  return value === "fixed" || value === "ignored" || value === "open" ? value : "open";
}

export function severityValue(value: unknown): ScanIssue["severity"] {
  return value === "critical" ||
    value === "high" ||
    value === "medium" ||
    value === "low" ||
    value === "info"
    ? value
    : "info";
}

export function toOrgRecord(value: unknown): OrgRecord {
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

export function toRepoRecord(value: unknown): RepoRecord {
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

export function toScanRecord(value: unknown): ScanRecord {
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

export function toIssueRecordFromDb(value: unknown): IssueRecord {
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

export function toApiKeyRecord(value: unknown): ApiKeyRecord {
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

export function toUserRecord(value: unknown): UserRecord {
  const record = requiredRecord(value);
  const user: UserRecord = {
    id: requiredString(record, "id"),
    provider: authProviderValue(record["provider"]),
    providerId: requiredString(record, "providerId"),
    email: requiredString(record, "email"),
    createdAt: dateString(record["createdAt"]) ?? new Date().toISOString()
  };
  const name = optionalString(record["name"]);
  const avatarUrl = optionalString(record["avatarUrl"]);

  if (name) {
    user.name = name;
  }

  if (avatarUrl) {
    user.avatarUrl = avatarUrl;
  }

  return user;
}

export function toOrgMemberRecord(value: unknown): OrgMemberRecord {
  const record = requiredRecord(value);
  return {
    orgId: requiredString(record, "orgId"),
    userId: requiredString(record, "userId"),
    role: roleValue(record["role"])
  };
}

export function toAuditLogRecord(value: unknown): AuditLogRecord {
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
