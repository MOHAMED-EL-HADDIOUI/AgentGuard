import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  getRepoOrgId: vi.fn(),
  getRepoHealth: vi.fn()
}));

import {
  authenticateApiKey,
  getRepoHealth,
  getRepoOrgId
} from "../../../../../lib/store";
import { GET } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockGetRepoOrgId = getRepoOrgId as ReturnType<typeof vi.fn>;
const mockGetRepoHealth = getRepoHealth as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  url = "http://localhost/api/repos/repo_1/health",
  token = "ag_test_key"
): Request {
  return new Request(url, {
    method: "GET",
    headers: { authorization: `Bearer ${token}` }
  });
}

function mockParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/repos/:id/health", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/repos/repo_1/health", {
      method: "GET"
    });

    const res = await GET(req, mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 404 when repo does not exist", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetRepoOrgId.mockResolvedValue(undefined);

    const res = await GET(requestWithAuth(), mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(404);
    expect(body["error"]).toBe("Repo not found");
  });

  it("returns 403 when accessing another org's repo", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });
    mockGetRepoOrgId.mockResolvedValue("org_1");

    const res = await GET(requestWithAuth(), mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("returns health data for authorized repo", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetRepoOrgId.mockResolvedValue("org_1");
    mockGetRepoHealth.mockResolvedValue({
      score: 85,
      trend: [80, 82, 85],
      openIssues: 3
    });

    const res = await GET(requestWithAuth(), mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["score"]).toBe(85);
    expect(body["trend"]).toEqual([80, 82, 85]);
    expect(body["openIssues"]).toBe(3);
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetRepoOrgId.mockRejectedValue(new Error("DB error"));

    const res = await GET(requestWithAuth(), mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB error");
  });
});
