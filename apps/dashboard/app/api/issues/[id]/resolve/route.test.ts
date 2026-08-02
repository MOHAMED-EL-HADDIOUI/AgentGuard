import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  getIssueOrgId: vi.fn(),
  resolveIssue: vi.fn()
}));

import {
  authenticateApiKey,
  getIssueOrgId,
  resolveIssue
} from "../../../../../lib/store";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockGetIssueOrgId = getIssueOrgId as ReturnType<typeof vi.fn>;
const mockResolveIssue = resolveIssue as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  body: unknown,
  url = "http://localhost/api/issues/issue_1/resolve"
): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      authorization: "Bearer ag_test_key",
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

function mockParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe("POST /api/issues/:id/resolve", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/issues/issue_1/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "fixed" })
    });

    const res = await POST(req, mockParams("issue_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 404 when issue does not exist", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth({ status: "fixed" }), mockParams("issue_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(404);
    expect(body["error"]).toBe("Issue not found");
  });

  it("returns 403 when accessing another org's issue", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue("org_1");

    const res = await POST(requestWithAuth({ status: "fixed" }), mockParams("issue_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("returns 400 for invalid status value", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue("org_1");

    const res = await POST(
      requestWithAuth({ status: "invalid" }),
      mockParams("issue_1")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toBe("Invalid status");
  });

  it("defaults to fixed status when body is empty", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue("org_1");
    mockResolveIssue.mockResolvedValue({
      id: "issue_1",
      status: "fixed",
      scanId: "scan_1"
    });

    const res = await POST(requestWithAuth({}), mockParams("issue_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["status"]).toBe("fixed");
    expect(mockResolveIssue).toHaveBeenCalledWith("issue_1", "fixed");
  });

  it("resolves an issue with ignored status", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue("org_1");
    mockResolveIssue.mockResolvedValue({
      id: "issue_1",
      status: "ignored",
      scanId: "scan_1"
    });

    const res = await POST(
      requestWithAuth({ status: "ignored" }),
      mockParams("issue_1")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["status"]).toBe("ignored");
    expect(mockResolveIssue).toHaveBeenCalledWith("issue_1", "ignored");
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockGetIssueOrgId.mockResolvedValue("org_1");
    mockResolveIssue.mockRejectedValue(new Error("DB error"));

    const res = await POST(requestWithAuth({ status: "fixed" }), mockParams("issue_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB error");
  });
});
