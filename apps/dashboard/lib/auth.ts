import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "agentguard_session";
export const OAUTH_STATE_COOKIE = "agentguard_oauth_state";

export interface SessionClaims {
  sub: string;
  orgId: string;
  role: "admin" | "member" | "viewer";
  name?: string;
  email?: string;
}

export interface Session {
  userId: string;
  orgId: string;
  role: SessionClaims["role"];
  name?: string;
  email?: string;
}

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const STATE_MAX_AGE_SECONDS = 60 * 10;

function secretKey(): Uint8Array | undefined {
  const secret = process.env["AUTH_SECRET"];
  return secret && secret.length >= 32 ? new TextEncoder().encode(secret) : undefined;
}

export function sessionEnabled(): boolean {
  return Boolean(secretKey());
}

export async function signSession(claims: SessionClaims): Promise<string> {
  const secret = secretKey();

  if (!secret) {
    throw new Error("AUTH_SECRET must be set to a value of at least 32 characters.");
  }

  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret);
}

export async function verifySession(token: string): Promise<Session | undefined> {
  const secret = secretKey();

  if (!secret) {
    return undefined;
  }

  try {
    const { payload } = await jwtVerify(token, secret);
    const userId = payload.sub;

    if (!userId) {
      return undefined;
    }

    const session: Session = {
      userId,
      orgId: typeof payload.orgId === "string" ? payload.orgId : "",
      role: payload.role === "member" || payload.role === "viewer" ? payload.role : "admin"
    };

    if (typeof payload.name === "string") {
      session.name = payload.name;
    }

    if (typeof payload.email === "string") {
      session.email = payload.email;
    }

    return session;
  } catch {
    return undefined;
  }
}

export async function getSession(): Promise<Session | undefined> {
  const store = await cookies();

  const token = store.get(SESSION_COOKIE)?.value;

  if (!token) {
    return undefined;
  }

  return verifySession(token);
}

export async function sessionFromRequest(request: Request): Promise<Session | undefined> {
  const header = request.headers.get("cookie");

  if (!header) {
    return undefined;
  }

  const token = parseCookie(header)[SESSION_COOKIE];

  if (!token) {
    return undefined;
  }

  return verifySession(token);
}

export function parseCookie(header: string): Record<string, string> {
  const entries: Record<string, string> = {};

  for (const part of header.split(";")) {
    const index = part.indexOf("=");

    if (index === -1) {
      continue;
    }

    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (name) {
      entries[name] = value;
    }
  }

  return entries;
}

export function sessionCookie(token: string): {
  name: string;
  value: string;
  httpOnly: boolean;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env["NODE_ENV"] === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS
  };
}

export function stateCookie(value: string): {
  name: string;
  value: string;
  httpOnly: boolean;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  return {
    name: OAUTH_STATE_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env["NODE_ENV"] === "production",
    path: "/",
    maxAge: STATE_MAX_AGE_SECONDS
  };
}