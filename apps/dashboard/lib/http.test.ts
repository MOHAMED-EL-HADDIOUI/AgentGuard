import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./store", () => ({
  apiKeyRequired: vi.fn(),
  authenticateApiKey: vi.fn(),
  defaultOrgId: () => "org_demo"
}));

import type { NextResponse } from "next/server";

import { signSession } from "./auth";
import { authenticateApiKey, apiKeyRequired } from "./store";
import { authenticateRequest, isHttpResponse, requireOrgAccess } from "./http";

const mockRequired = apiKeyRequired as ReturnType<typeof vi.fn>;
const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function post(url: string, token?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) {
    headers["authorization"] = `Bearer ${token}`;
  }
  return new Request(url, { method: "POST", headers, body: "{}" });
}

describe("authenticateRequest", () => {
  it("rejects missing tokens when enforcement is on", async () => {
    mockRequired.mockReturnValue(true);

    const res = await authenticateRequest(post("http://localhost/api/scans"));

    expect(isHttpResponse(res)).toBe(true);
    expect((res as NextResponse).status).toBe(401);
  });

  it("allows anonymous access scoped to the default org when enforcement is off", async () => {
    mockRequired.mockReturnValue(false);

    const auth = await authenticateRequest(post("http://localhost/api/scans"));

    expect(isHttpResponse(auth)).toBe(false);
    expect(auth).toEqual({ orgId: "org_demo", apiKeyId: "anonymous" });
  });

  it("rejects invalid tokens", async () => {
    mockRequired.mockReturnValue(true);
    mockAuth.mockResolvedValue(undefined);

    const res = await authenticateRequest(post("http://localhost/api/scans", "bad"));

    expect(isHttpResponse(res)).toBe(true);
    expect((res as NextResponse).status).toBe(401);
  });

  it("resolves valid tokens to the owning org", async () => {
    mockRequired.mockReturnValue(true);
    mockAuth.mockResolvedValue({ orgId: "org_1", apiKeyId: "key_1" });

    const auth = await authenticateRequest(post("http://localhost/api/scans", "ag_ok"));

    expect(auth).toEqual({ orgId: "org_1", apiKeyId: "key_1" });
  });

  it("treats a non-bearer scheme as a missing token", async () => {
    mockRequired.mockReturnValue(false);

    const req = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { authorization: "Basic dXNlcjpwYXNz" }
    });

    const auth = await authenticateRequest(req);

    expect(isHttpResponse(auth)).toBe(false);
    expect(auth).toEqual({ orgId: "org_demo", apiKeyId: "anonymous" });
  });

  it("prefers a valid session cookie over any other auth mode", async () => {
    vi.stubEnv("AUTH_SECRET", "test-secret-that-is-longer-than-32-characters!");
    const token = await signSession({
      sub: "user_1",
      orgId: "org_1",
      role: "admin",
      name: "Ada"
    });
    const req = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { cookie: `agentguard_session=${token}` }
    });

    const auth = await authenticateRequest(req);

    expect(isHttpResponse(auth)).toBe(false);
    expect(auth).toEqual({ orgId: "org_1", userId: "user_1", role: "admin" });
  });

  it("ignores an invalid session cookie and falls back to anonymous mode", async () => {
    mockRequired.mockReturnValue(false);
    const req = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { cookie: "agentguard_session=tampered.invalid.token" }
    });

    const auth = await authenticateRequest(req);

    expect(isHttpResponse(auth)).toBe(false);
    expect(auth).toEqual({ orgId: "org_demo", apiKeyId: "anonymous" });
  });
});

describe("requireOrgAccess", () => {
  it("permits access for the owning org", () => {
    const result = requireOrgAccess({ orgId: "org_1", apiKeyId: "key_1" }, "org_1");

    expect(result).toBeUndefined();
  });

  it("forbids access for other orgs", () => {
    const result = requireOrgAccess({ orgId: "org_1", apiKeyId: "key_1" }, "org_2");

    expect(isHttpResponse(result)).toBe(true);
    expect((result as NextResponse).status).toBe(403);
  });

  it("permits session auth for the owning org", () => {
    const result = requireOrgAccess(
      { orgId: "org_1", userId: "user_1", role: "admin" },
      "org_1"
    );

    expect(result).toBeUndefined();
  });

  it("forbids session auth for other orgs", () => {
    const result = requireOrgAccess(
      { orgId: "org_1", userId: "user_1", role: "member" },
      "org_2"
    );

    expect(isHttpResponse(result)).toBe(true);
    expect((result as NextResponse).status).toBe(403);
  });
});