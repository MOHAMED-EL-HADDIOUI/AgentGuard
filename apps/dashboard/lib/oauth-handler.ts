import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import type { AuthProvider } from "./store-types";
import { createOrg, ensureMembership, findOrCreateUser, getMemberships } from "./store";
import { OAUTH_STATE_COOKIE, parseCookie, sessionCookie, signSession, stateCookie } from "./auth";
import { authorizeUrl, exchangeCode, fetchProfile, oauthEnabled } from "./oauth";

export function beginOAuth(
  provider: AuthProvider,
  request: Request,
  state: string
): NextResponse {
  if (!oauthEnabled(provider)) {
    return NextResponse.json(
      { error: `${provider} OAuth is not configured.` },
      { status: 503 }
    );
  }

  const redirectUri = callbackUri(provider, request);
  const response = NextResponse.redirect(authorizeUrl(provider, redirectUri, state));
  response.cookies.set(stateCookie(state));
  return response;
}

export async function completeOAuth(
  provider: AuthProvider,
  request: Request
): Promise<NextResponse> {
  if (!oauthEnabled(provider)) {
    return NextResponse.json(
      { error: `${provider} OAuth is not configured.` },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const authError = url.searchParams.get("error");

  if (!code) {
    return NextResponse.json(
      { error: authError ?? "Missing OAuth code" },
      { status: authError ? 401 : 400 }
    );
  }

  if (!stateMatches(request, state)) {
    return NextResponse.json({ error: "OAuth state mismatch" }, { status: 400 });
  }

  const redirectUri = callbackUri(provider, request);

  let accessToken: string;

  try {
    accessToken = await exchangeCode(provider, code, redirectUri);
  } catch {
    return NextResponse.json(
      { error: "OAuth token exchange failed" },
      { status: 502 }
    );
  }

  let profile;
  let user;

  try {
    profile = await fetchProfile(provider, accessToken);
    const userInput: {
      provider: AuthProvider;
      providerId: string;
      email: string;
      name?: string;
      avatarUrl?: string;
    } = {
      provider,
      providerId: profile.id,
      email: profile.email
    };

    if (profile.name) {
      userInput.name = profile.name;
    }

    if (profile.avatarUrl) {
      userInput.avatarUrl = profile.avatarUrl;
    }

    user = await findOrCreateUser(userInput);
  } catch {
    return NextResponse.json(
      { error: "OAuth profile lookup failed" },
      { status: 502 }
    );
  }

  let memberships = await getMemberships(user.id);

  if (memberships.length === 0) {
    const org = await createOrg(`${user.email.split("@")[0] ?? "user"}'s workspace`);
    await ensureMembership({ userId: user.id, orgId: org.id, role: "admin" });
    memberships = await getMemberships(user.id);
  }

  const membership = memberships[0];

  if (!membership) {
    return NextResponse.json({ error: "No org membership found" }, { status: 500 });
  }

  const claims: {
    sub: string;
    orgId: string;
    role: "admin" | "member" | "viewer";
    name?: string;
    email?: string;
  } = {
    sub: user.id,
    orgId: membership.orgId,
    role: membership.role
  };

  if (user.name) {
    claims.name = user.name;
  }

  if (user.email) {
    claims.email = user.email;
  }

  const token = await signSession(claims);
  const response = NextResponse.redirect(`${url.origin}/`);
  response.cookies.set(sessionCookie(token));
  return response;
}

function stateMatches(request: Request, state: string | null): boolean {
  if (!state) {
    return false;
  }

  const stored = parseCookie(request.headers.get("cookie") ?? "")[OAUTH_STATE_COOKIE];

  if (!stored || stored.length !== state.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(state), Buffer.from(stored));
}

function callbackUri(provider: AuthProvider, request: Request): string {
  const origin = new URL(request.url).origin;
  return `${origin}/api/auth/${provider}/callback`;
}