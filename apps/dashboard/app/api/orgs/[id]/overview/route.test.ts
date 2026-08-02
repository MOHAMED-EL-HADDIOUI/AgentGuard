import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  getDashboardData: vi.fn()
}));

import { authenticateApiKey, getDashboardData } from "../../../../../lib/store";
import { GET } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockGetDashboard = getDashboardData as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  url = "http://localhost/api/orgs/org_1/overview",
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

describe("GET /api/orgs/:id/overview", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/orgs/org_1/overview", {
      method: "GET"
    });

    const res = await GET(req, mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await GET(requestWithAuth(), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns 403 when accessing another org's data", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });

    const res = await GET(requestWithAuth(), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("returns 404 when org has no dashboard data", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetDashboard.mockResolvedValue(undefined);

    const res = await GET(requestWithAuth(), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(404);
    expect(body["error"]).toBe("Org not found");
  });

  it("returns dashboard data for authorized org", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetDashboard.mockResolvedValue({
      org: { id: "org_1", name: "Test Org", plan: "pro" },
      repos: [],
      recentScans: [],
      openIssues: [],
      apiKeys: [],
      auditLog: []
    });

    const res = await GET(requestWithAuth(), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect((body["org"] as Record<string, unknown>)["id"]).toBe("org_1");
    expect((body["org"] as Record<string, unknown>)["plan"]).toBe("pro");
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetDashboard.mockRejectedValue(new Error("DB error"));

    const res = await GET(requestWithAuth(), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB error");
  });
});
