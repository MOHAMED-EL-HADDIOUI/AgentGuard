import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => ({ get: vi.fn(() => undefined) }))
}));

import { SESSION_COOKIE, getSession, sessionFromRequest, verifySession } from "./auth";
import { signSession } from "./auth";

afterEach(() => {
  vi.unstubAllEnvs();
});

const SECRET = "test-secret-that-is-longer-than-32-characters!";

describe("session tokens", () => {
  it("signs and verifies a session round-trip", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);

    const token = await signSession({ sub: "user_1", orgId: "org_1", role: "admin" });

    expect(token).not.toContain("user_1");
    await expect(verifySession(token)).resolves.toEqual({
      userId: "user_1",
      orgId: "org_1",
      role: "admin"
    });
  });

  it("rejects tokens signed with a different secret", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);
    const token = await signSession({ sub: "user_1", orgId: "org_1", role: "admin" });

    vi.stubEnv("AUTH_SECRET", `${SECRET}-different`);

    await expect(verifySession(token)).resolves.toBeUndefined();
  });

  it("rejects tampered tokens", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);
    const token = await signSession({ sub: "user_1", orgId: "org_1", role: "admin" });
    const parts = token.split(".");

    await expect(verifySession(`${parts[0]}.${parts[1]}.AAAA`)).resolves.toBeUndefined();
  });

  it("returns nothing when AUTH_SECRET is missing", async () => {
    vi.stubEnv("AUTH_SECRET", "");

    await expect(verifySession("some.invalid.token")).resolves.toBeUndefined();
    await expect(getSession()).resolves.toBeUndefined();
  });

  it("carries profile claims through verification", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);

    const token = await signSession({
      sub: "user_2",
      orgId: "org_2",
      role: "viewer",
      name: "Grace",
      email: "grace@example.com"
    });

    await expect(verifySession(token)).resolves.toEqual({
      userId: "user_2",
      orgId: "org_2",
      role: "viewer",
      name: "Grace",
      email: "grace@example.com"
    });
  });

  it("reads the session cookie from a request", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);
    const token = await signSession({ sub: "user_3", orgId: "org_3", role: "admin" });
    const request = new Request("http://localhost/api/scans", {
      headers: { cookie: `${SESSION_COOKIE}=${token}; other=value` }
    });

    await expect(sessionFromRequest(request)).resolves.toEqual({
      userId: "user_3",
      orgId: "org_3",
      role: "admin"
    });
  });

  it("returns undefined for requests without a session cookie", async () => {
    await expect(sessionFromRequest(new Request("http://localhost/api/scans"))).resolves.toBeUndefined();
  });
});