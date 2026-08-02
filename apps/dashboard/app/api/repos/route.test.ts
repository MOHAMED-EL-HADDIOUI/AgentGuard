import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn(),
  registerRepo: vi.fn(),
  listRepos: vi.fn()
}));

import { authenticateApiKey, listRepos, registerRepo } from "../../../lib/store";
import { GET, POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockRegister = registerRepo as ReturnType<typeof vi.fn>;
const mockListRepos = listRepos as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(
  method: "GET" | "POST",
  body?: unknown,
  token = "ag_test_key"
): Request {
  return new Request("http://localhost/api/repos", {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "content-type": "application/json" } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

describe("GET /api/repos", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/repos", { method: "GET" });

    const res = await GET(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await GET(requestWithAuth("GET"));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns list of repos for authenticated org", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockListRepos.mockResolvedValue([
      { id: "repo_1", orgId: "org_1", name: "my-repo", provider: "github" }
    ]);

    const res = await GET(requestWithAuth("GET"));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["repos"]).toHaveLength(1);
    expect((body["repos"] as Array<Record<string, unknown>>)?.[0]?.["name"]).toBe(
      "my-repo"
    );
    expect(mockListRepos).toHaveBeenCalledWith("org_1");
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockListRepos.mockRejectedValue(new Error("DB connection failed"));

    const res = await GET(requestWithAuth("GET"));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB connection failed");
  });
});

describe("POST /api/repos", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/repos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "test" })
    });

    const res = await POST(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth("POST", { name: "test" }));
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns 400 when name is missing", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(requestWithAuth("POST", {}));
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toContain("name is required");
  });

  it("returns 400 when name is empty string", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(requestWithAuth("POST", { name: "  " }));
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toContain("name is required");
  });

  it("returns 400 for invalid provider", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });

    const res = await POST(
      requestWithAuth("POST", { name: "test", provider: "invalid" })
    );
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toContain("provider");
  });

  it("creates a repo and returns 201", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockRegister.mockResolvedValue({
      id: "repo_1",
      orgId: "org_1",
      name: "my-repo",
      provider: "github",
      remoteUrl: "https://github.com/test/repo"
    });

    const res = await POST(
      requestWithAuth("POST", {
        name: "my-repo",
        provider: "github",
        remoteUrl: "https://github.com/test/repo"
      })
    );
    const body = await parseBody(res);

    expect(res.status).toBe(201);
    expect(body["name"]).toBe("my-repo");
    expect(body["provider"]).toBe("github");
    expect(mockRegister).toHaveBeenCalledWith({
      name: "my-repo",
      provider: "github",
      remoteUrl: "https://github.com/test/repo",
      orgId: "org_1"
    });
  });

  it("returns 500 when store throws", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockRegister.mockRejectedValue(new Error("DB connection failed"));

    const res = await POST(requestWithAuth("POST", { name: "test" }));
    const body = await parseBody(res);

    expect(res.status).toBe(500);
    expect(body["error"]).toBe("DB connection failed");
  });
});
