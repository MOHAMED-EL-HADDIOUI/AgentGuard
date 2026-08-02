import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  createApiKey: vi.fn()
}));

import {
  authenticateApiKey,
  createApiKey,
  listApiKeys
} from "../../../../../lib/store";
import { GET, POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockListKeys = listApiKeys as ReturnType<typeof vi.fn>;
const mockCreateKey = createApiKey as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  method: "GET" | "POST",
  body?: unknown,
  token = "ag_test_key"
): Request {
  return new Request(`http://localhost/api/orgs/org_1/api-keys`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "content-type": "application/json" } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

function mockParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/orgs/:id/api-keys", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/orgs/org_1/api-keys", {
      method: "GET"
    });

    const res = await GET(req, mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 403 when accessing another org's keys", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });

    const res = await GET(requestWithAuth("GET"), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("returns list of API keys", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockListKeys.mockResolvedValue([
      { id: "key_1", orgId: "org_1", keyPreview: "ag_...xyz" }
    ]);

    const res = await GET(requestWithAuth("GET"), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["apiKeys"]).toHaveLength(1);
    expect(
      (body["apiKeys"] as Array<Record<string, unknown>>)?.[0]?.["keyPreview"]
    ).toBe("ag_...xyz");
  });
});

describe("POST /api/orgs/:id/api-keys", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/orgs/org_1/api-keys", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "CI key" })
    });

    const res = await POST(req, mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 403 when creating key for another org", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });

    const res = await POST(
      requestWithAuth("POST", { name: "CI key" }),
      mockParams("org_1")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("creates an API key with name", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCreateKey.mockResolvedValue({
      apiKey: {
        id: "key_new",
        orgId: "org_1",
        name: "CI key",
        keyPreview: "ag_...abc"
      },
      token: "ag_test_token_full"
    });

    const res = await POST(
      requestWithAuth("POST", { name: "CI key" }),
      mockParams("org_1")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(201);
    expect((body["apiKey"] as Record<string, unknown>)["name"]).toBe("CI key");
    expect(body["token"]).toBe("ag_test_token_full");
    expect(mockCreateKey).toHaveBeenCalledWith("org_1", "CI key");
  });

  it("creates an API key without name", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCreateKey.mockResolvedValue({
      apiKey: { id: "key_new", orgId: "org_1", keyPreview: "ag_...def" },
      token: "ag_token_no_name"
    });

    const res = await POST(requestWithAuth("POST", {}), mockParams("org_1"));

    expect(res.status).toBe(201);
    expect(mockCreateKey).toHaveBeenCalledWith("org_1", undefined);
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCreateKey.mockRejectedValue(new Error("DB error"));

    const res = await POST(requestWithAuth("POST", {}), mockParams("org_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB error");
  });
});
