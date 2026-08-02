import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  createScan: vi.fn()
}));

import { authenticateApiKey, createScan } from "../../../lib/store";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockCreateScan = createScan as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(body: unknown, token = "ag_test_key"): Request {
  return new Request("http://localhost/api/scans", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

const validScanPayload = {
  root: "/workspace/my-repo",
  startedAt: "2026-01-01T00:00:00.000Z",
  finishedAt: "2026-01-01T00:00:01.000Z",
  healthScore: 85,
  issues: [
    {
      code: "CLOUD_SYNC_REPO",
      detectorCode: "cloud-sync",
      title: "Cloud sync detected",
      message: "Repo is in a synced folder.",
      severity: "high",
      recommendation: "Move the repo."
    }
  ]
};

describe("POST /api/scans", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validScanPayload)
    });

    const res = await POST(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth(validScanPayload));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns 400 for missing required fields", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(requestWithAuth({ root: "/test" }));
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toBe("Invalid scan payload");
  });

  it("returns 400 for non-array issues", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(
      requestWithAuth({
        root: "/test",
        startedAt: "2026-01-01T00:00:00.000Z",
        finishedAt: "2026-01-01T00:00:01.000Z",
        healthScore: 100,
        issues: "not-an-array"
      })
    );
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toBe("Invalid scan payload");
  });

  it("creates a scan and returns 201 with counts", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCreateScan.mockResolvedValue({
      repo: { id: "repo_1", orgId: "org_1", name: "my-repo", provider: "github" },
      scan: {
        id: "scan_1",
        repoId: "repo_1",
        source: "cli",
        startedAt: validScanPayload.startedAt,
        finishedAt: validScanPayload.finishedAt,
        healthScore: 85
      },
      issues: [
        { id: "issue_1", scanId: "scan_1", code: "CLOUD_SYNC_REPO", severity: "high" }
      ]
    });

    const res = await POST(requestWithAuth(validScanPayload));
    const body = await parseBody(res);

    expect(res.status).toBe(201);
    expect(body["issuesCreated"]).toBe(1);
    expect((body["scan"] as Record<string, unknown>)["healthScore"]).toBe(85);
    expect(mockCreateScan).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_1" })
    );
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCreateScan.mockRejectedValue(new Error("DB timeout"));

    const res = await POST(requestWithAuth(validScanPayload));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB timeout");
  });
});
