import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  deleteApiKey: vi.fn()
}));

import { authenticateApiKey, deleteApiKey } from "../../../../../../lib/store";
import { DELETE } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockDeleteApiKey = deleteApiKey as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(token = "ag_test_key"): Request {
  return new Request("http://localhost/api/orgs/org_1/api-keys/key_1", {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` }
  });
}

function mockParams(
  id: string,
  keyId: string
): { params: Promise<{ id: string; keyId: string }> } {
  return { params: Promise.resolve({ id, keyId }) };
}

describe("DELETE /api/orgs/:id/api-keys/:keyId", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/orgs/org_1/api-keys/key_1", {
      method: "DELETE"
    });

    const res = await DELETE(req, mockParams("org_1", "key_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 403 when accessing another org's key", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });

    const res = await DELETE(requestWithAuth(), mockParams("org_1", "key_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("returns 404 when API key does not exist", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDeleteApiKey.mockResolvedValue(false);

    const res = await DELETE(requestWithAuth(), mockParams("org_1", "key_nonexistent"));
    const body = await parseBody(res);

    expect(res.status).toBe(404);
    expect(body["error"]).toBe("API key not found");
    expect(mockDeleteApiKey).toHaveBeenCalledWith("org_1", "key_nonexistent");
  });

  it("deletes an API key and returns success", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDeleteApiKey.mockResolvedValue(true);

    const res = await DELETE(requestWithAuth(), mockParams("org_1", "key_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["deleted"]).toBe(true);
    expect(mockDeleteApiKey).toHaveBeenCalledWith("org_1", "key_1");
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockDeleteApiKey.mockRejectedValue(new Error("DB error"));

    const res = await DELETE(requestWithAuth(), mockParams("org_1", "key_1"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB error");
  });
});
