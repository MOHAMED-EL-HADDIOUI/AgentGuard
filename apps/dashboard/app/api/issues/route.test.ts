import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  getOrgIssues: vi.fn()
}));

import { authenticateApiKey, getOrgIssues } from "../../../lib/store";
import { GET } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockGetOrgIssues = getOrgIssues as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(token = "ag_test_key"): Request {
  return new Request("http://localhost/api/issues", {
    method: "GET",
    headers: { authorization: `Bearer ${token}` }
  });
}

describe("GET /api/issues", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/issues", { method: "GET" });

    const res = await GET(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await GET(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns list of issues for authenticated org", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetOrgIssues.mockResolvedValue([
      {
        id: "issue_1",
        scanId: "scan_1",
        detectorCode: "git-hooks",
        code: "GH-001",
        severity: "high",
        message: "Missing git hook",
        status: "open"
      }
    ]);

    const res = await GET(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["issues"]).toHaveLength(1);
    expect(
      (body["issues"] as Array<Record<string, unknown>>)?.[0]?.["detectorCode"]
    ).toBe("git-hooks");
    expect(mockGetOrgIssues).toHaveBeenCalledWith("org_1");
  });

  it("returns empty issues list", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetOrgIssues.mockResolvedValue([]);

    const res = await GET(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["issues"]).toHaveLength(0);
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetOrgIssues.mockRejectedValue(new Error("DB connection failed"));

    const res = await GET(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB connection failed");
  });
});
