import type { AuthProvider } from "./store-types";

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userUrl: string;
  scope: string;
}

export interface OAuthProfile {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export function oauthEnabled(provider: AuthProvider): boolean {
  return Boolean(providerConfig(provider));
}

export function providerConfig(provider: AuthProvider): OAuthProviderConfig | undefined {
  if (provider === "github") {
    const clientId = process.env["AGENTGUARD_GITHUB_CLIENT_ID"];
    const clientSecret = process.env["AGENTGUARD_GITHUB_CLIENT_SECRET"];

    if (!clientId || !clientSecret) {
      return undefined;
    }

    return {
      clientId,
      clientSecret,
      authorizeUrl: "https://github.com/login/oauth/authorize",
      tokenUrl: "https://github.com/login/oauth/access_token",
      userUrl: "https://api.github.com/user",
      scope: "read:user user:email"
    };
  }

  const clientId = process.env["AGENTGUARD_GITLAB_CLIENT_ID"];
  const clientSecret = process.env["AGENTGUARD_GITLAB_CLIENT_SECRET"];

  if (!clientId || !clientSecret) {
    return undefined;
  }

  return {
    clientId,
    clientSecret,
    authorizeUrl: "https://gitlab.com/oauth/authorize",
    tokenUrl: "https://gitlab.com/oauth/token",
    userUrl: "https://gitlab.com/api/v4/user",
    scope: "read_user"
  };
}

export function authorizeUrl(
  provider: AuthProvider,
  redirectUri: string,
  state: string
): string {
  const config = providerConfig(provider);

  if (!config) {
    throw new Error(`${provider} OAuth is not configured.`);
  }

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: config.scope,
    state
  });

  return `${config.authorizeUrl}?${params.toString()}`;
}

export async function exchangeCode(
  provider: AuthProvider,
  code: string,
  redirectUri: string
): Promise<string> {
  const config = providerConfig(provider);

  if (!config) {
    throw new Error(`${provider} OAuth is not configured.`);
  }

  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code"
  });

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { accept: "application/json" },
    body,
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new Error(`OAuth token exchange failed with HTTP ${response.status}.`);
  }

  const data = (await response.json()) as { access_token?: string; error?: string };

  if (!data.access_token) {
    throw new Error(data.error ?? "OAuth token exchange returned no access token.");
  }

  return data.access_token;
}

export async function fetchProfile(
  provider: AuthProvider,
  accessToken: string
): Promise<OAuthProfile> {
  const config = providerConfig(provider);

  if (!config) {
    throw new Error(`${provider} OAuth is not configured.`);
  }

  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${accessToken}`,
    "user-agent": "agentguard-dashboard"
  };
  const response = await fetch(config.userUrl, {
    headers,
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new Error(`OAuth profile fetch failed with HTTP ${response.status}.`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const rawId = data["id"];
  const id =
    typeof rawId === "string" || typeof rawId === "number" ? String(rawId) : "";

  if (!id) {
    throw new Error("OAuth profile is missing an id.");
  }

  if (provider === "github") {
    const emailValue = data["email"];
    let email =
      typeof emailValue === "string" && emailValue.length > 0
        ? emailValue
        : undefined;

    if (!email) {
      email = await fetchGitHubPrimaryEmail(accessToken);
    }

    if (!email) {
      throw new Error("OAuth profile has no verified email address.");
    }

    return profileResult(id, email, data);
  }

  const usernameValue = data["username"];
  const username =
    typeof usernameValue === "string" && usernameValue.length > 0
      ? usernameValue
      : undefined;
  const emailValue = data["email"];
  let email =
    typeof emailValue === "string" && emailValue.length > 0
      ? emailValue
      : undefined;

  if (!email && username) {
    email = `${username}@users.noreply.gitlab.com`;
  }

  if (!email) {
    throw new Error("OAuth profile has no email address.");
  }

  return profileResult(id, email, data);
}

function profileResult(
  id: string,
  email: string,
  data: Record<string, unknown>
): OAuthProfile {
  const profile: OAuthProfile = { id, email };
  const name = profileString(data["name"]);
  const avatarUrl = profileString(data["avatar_url"]);

  if (name) {
    profile.name = name;
  }

  if (avatarUrl) {
    profile.avatarUrl = avatarUrl;
  }

  return profile;
}

async function fetchGitHubPrimaryEmail(accessToken: string): Promise<string | undefined> {
  const response = await fetch("https://api.github.com/user/emails", {
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
      "user-agent": "agentguard-dashboard"
    },
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    return undefined;
  }

  const emails = (await response.json()) as Array<{
    email?: string;
    primary?: boolean;
    verified?: boolean;
  }>;
  const primary =
    emails.find((entry) => entry.primary && entry.verified) ??
    emails.find((entry) => entry.primary);
  return primary?.email;
}

function profileString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}