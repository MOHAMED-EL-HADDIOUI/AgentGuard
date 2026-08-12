import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn()
}));

vi.mock("../../../../lib/digest", () => ({
  sendWeeklyDigest: vi.fn()
}));

import { sendWeeklyDigest } from "../../../../lib/digest";
import { authenticateApiKey } from "../../../../lib/store";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockDigest = sendWeeklyDigest as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  body: unknown = {},
  token = "ag_test_key"
): Request {
  return new Request("http://localhost/api/notifications/digest", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/notifications/digest", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/notifications/digest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    });

    const res = await POST(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("sends the weekly digest for the authenticated org", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDigest.mockResolvedValue({ delivered: false, provider: "local" });

    const res = await POST(requestWithAuth({}));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(mockDigest).toHaveBeenCalledWith({});
    expect(body["provider"]).toBe("local");
  });

  it("passes orgId and target through to the digest service", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDigest.mockResolvedValue({ delivered: true, provider: "resend" });

    const res = await POST(
      requestWithAuth({ orgId: "org_1", target: "ops@example.com" })
    );

    expect(res.status).toBe(200);
    expect(mockDigest).toHaveBeenCalledWith({
      orgId: "org_1",
      target: "ops@example.com"
    });
  });

  it("returns 403 when orgId does not belong to the caller", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(requestWithAuth({ orgId: "org_2" }));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
    expect(mockDigest).not.toHaveBeenCalled();
  });

  it("returns 500 when the digest service fails", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDigest.mockRejectedValue(new Error("Organization org_1 not found"));

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("Organization org_1 not found");
  });

  it("returns a full result on a successful digest", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDigest.mockResolvedValue({
      delivered: true,
      provider: "resend",
      summary: {
        orgName: "Acme",
        repoCount: 3,
        averageScore: 76,
        openIssues: 12,
        criticalIssues: 2,
        subject: "AgentGuard digest for Acme — 76/100",
        text: "AgentGuard digest for Acme"
      },
      message: "Notification delivered."
    });

    const res = await POST(requestWithAuth({}));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["delivered"]).toBe(true);
    expect(body["provider"]).toBe("resend");
    expect((body["summary"] as Record<string, unknown>)["averageScore"]).toBe(76);
  });
});