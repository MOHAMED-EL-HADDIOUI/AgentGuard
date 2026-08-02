import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  getRepoOrgId: vi.fn(),
  getRepoScans: vi.fn()
}));

import {
  authenticateApiKey,
  getRepoOrgId,
  getRepoScans
} from "../../../../../lib/store";
import { GET } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockGetRepoOrgId = getRepoOrgId as ReturnType<typeof vi.fn>;
const mockGetScans = getRepoScans as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  url = "http://localhost/api/repos/repo_1/scans",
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

describe("GET /api/repos/:id/scans", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/repos/repo_1/scans", {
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

  it("returns scans for authorized repo", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetRepoOrgId.mockResolvedValue("org_1");
    mockGetScans.mockResolvedValue([
      { id: "scan_1", repoId: "repo_1", healthScore: 90 }
    ]);

    const res = await GET(requestWithAuth(), mockParams("repo_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["scans"]).toHaveLength(1);
    expect(
      (body["scans"] as Array<Record<string, unknown>>)?.[0]?.["healthScore"]
    ).toBe(90);
  });
});
