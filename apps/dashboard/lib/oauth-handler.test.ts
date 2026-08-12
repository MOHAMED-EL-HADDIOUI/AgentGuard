import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./oauth", () => ({
  oauthEnabled: vi.fn(),
  exchangeCode: vi.fn(),
  fetchProfile: vi.fn(),
  authorizeUrl: vi.fn(() => "https://github.com/login/oauth/authorize?mock=1")
}));

vi.mock("./store", () => ({
  findOrCreateUser: vi.fn(),
  createOrg: vi.fn(),
  ensureMembership: vi.fn(),
  getMemberships: vi.fn()
}));

import { OAUTH_STATE_COOKIE } from "./auth";
import { beginOAuth, completeOAuth } from "./oauth-handler";
import { authorizeUrl, exchangeCode, fetchProfile, oauthEnabled } from "./oauth";
import { createOrg, ensureMembership, findOrCreateUser, getMemberships } from "./store";

const mockEnabled = oauthEnabled as ReturnType<typeof vi.fn>;
const mockExchange = exchangeCode as ReturnType<typeof vi.fn>;
const mockProfile = fetchProfile as ReturnType<typeof vi.fn>;
const mockFindUser = findOrCreateUser as ReturnType<typeof vi.fn>;
const mockCreateOrg = createOrg as ReturnType<typeof vi.fn>;
const mockEnsureMember = ensureMembership as ReturnType<typeof vi.fn>;
const mockMemberships = getMemberships as ReturnType<typeof vi.fn>;

const SECRET = "test-secret-that-is-longer-than-32-characters!";

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

function requestWithState(url: string, state: string): Request {
  return new Request(url, {
    headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}` }
  });
}

describe("beginOAuth", () => {
  it("returns 503 when the provider is not configured", () => {
    mockEnabled.mockReturnValue(false);

    const response = beginOAuth("github", new Request("http://localhost/api/auth/github"), "abc");

    expect(response.status).toBe(503);
  });

  it("redirects to the provider authorize URL and sets the state cookie", () => {
    mockEnabled.mockReturnValue(true);

    const response = beginOAuth("github", new Request("http://localhost/api/auth/github"), "abc");

    expect(response.status).toBe(307);
    expect(authorizeUrl).toHaveBeenCalledWith(
      "github",
      "http://localhost/api/auth/github/callback",
      "abc"
    );
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${OAUTH_STATE_COOKIE}=abc`);
    expect(setCookie).toContain("HttpOnly");
  });
});

describe("completeOAuth", () => {
  it("returns 503 when the provider is not configured", async () => {
    mockEnabled.mockReturnValue(false);

    const response = await completeOAuth(
      "github",
      new Request("http://localhost/api/auth/github/callback?code=x&state=y")
    );

    expect(response.status).toBe(503);
  });

  it("rejects a missing authorization code", async () => {
    mockEnabled.mockReturnValue(true);
    const request = new Request("http://localhost/api/auth/github/callback?error=access_denied");

    const response = await completeOAuth("github", request);

    expect(response.status).toBe(401);
  });

  it("rejects a state mismatch", async () => {
    mockEnabled.mockReturnValue(true);
    const request = new Request(
      "http://localhost/api/auth/github/callback?code=abc&state=attacker",
      { headers: { cookie: `${OAUTH_STATE_COOKIE}=expected` } }
    );

    const response = await completeOAuth("github", request);

    expect(response.status).toBe(400);
    expect(mockExchange).not.toHaveBeenCalled();
  });

  it("creates an org for a first-time user and sets a session cookie", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);
    mockEnabled.mockReturnValue(true);
    mockExchange.mockResolvedValue("token_1");
    mockProfile.mockResolvedValue({
      id: "gh_1",
      email: "ada@example.com",
      name: "Ada"
    });
    mockFindUser.mockResolvedValue({ id: "user_1", email: "ada@example.com" });
    mockMemberships
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ orgId: "org_new", userId: "user_1", role: "admin" }]);
    mockCreateOrg.mockResolvedValue({ id: "org_new", name: "ada's workspace", plan: "free" });

    const response = await completeOAuth(
      "github",
      requestWithState(
        "http://localhost/api/auth/github/callback?code=abc&state=expected",
        "expected"
      )
    );

    expect(response.status).toBe(307);
    expect(mockFindUser).toHaveBeenCalledWith({
      provider: "github",
      providerId: "gh_1",
      email: "ada@example.com",
      name: "Ada"
    });
    expect(mockCreateOrg).toHaveBeenCalledWith("ada's workspace");
    expect(mockEnsureMember).toHaveBeenCalledWith({
      userId: "user_1",
      orgId: "org_new",
      role: "admin"
    });
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("agentguard_session=");
    expect(setCookie).toContain("HttpOnly");
  });

  it("reuses the existing org membership for returning users", async () => {
    vi.stubEnv("AUTH_SECRET", SECRET);
    mockEnabled.mockReturnValue(true);
    mockExchange.mockResolvedValue("token_1");
    mockProfile.mockResolvedValue({ id: "gh_1", email: "ada@example.com", name: "Ada" });
    mockFindUser.mockResolvedValue({ id: "user_1", email: "ada@example.com" });
    mockMemberships.mockResolvedValue([{ orgId: "org_1", userId: "user_1", role: "member" }]);

    const response = await completeOAuth(
      "github",
      requestWithState(
        "http://localhost/api/auth/github/callback?code=abc&state=expected",
        "expected"
      )
    );

    expect(response.status).toBe(307);
    expect(mockCreateOrg).not.toHaveBeenCalled();
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("agentguard_session=");
  });

  it("propagates token exchange failures as 502", async () => {
    mockEnabled.mockReturnValue(true);
    mockExchange.mockRejectedValue(new Error("HTTP 400"));

    const response = await completeOAuth(
      "github",
      requestWithState(
        "http://localhost/api/auth/github/callback?code=abc&state=expected",
        "expected"
      )
    );

    expect(response.status).toBe(502);
  });

  it("propagates profile lookup failures as 502", async () => {
    mockEnabled.mockReturnValue(true);
    mockExchange.mockResolvedValue("token_1");
    mockProfile.mockRejectedValue(new Error("No email"));

    const response = await completeOAuth(
      "github",
      requestWithState(
        "http://localhost/api/auth/github/callback?code=abc&state=expected",
        "expected"
      )
    );

    expect(response.status).toBe(502);
  });
});