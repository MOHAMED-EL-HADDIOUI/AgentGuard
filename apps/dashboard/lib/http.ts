import { NextResponse } from "next/server";

import { apiKeyRequired, authenticateApiKey, type ApiKeyAuth } from "./store";

export async function authenticateRequest(
  request: Request
): Promise<ApiKeyAuth | NextResponse | undefined> {
  const token = bearerToken(request);

  if (!token) {
    return apiKeyRequired()
      ? NextResponse.json({ error: "missing api key" }, { status: 401 })
      : undefined;
  }

  const auth = await authenticateApiKey(token);

  if (!auth) {
    return NextResponse.json({ error: "invalid api key" }, { status: 401 });
  }

  return auth;
}

export function isHttpResponse(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}

function bearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization");

  if (!header) {
    return undefined;
  }

  const [scheme, token] = header.split(/\s+/, 2);
  return scheme?.toLowerCase() === "bearer" && token ? token : undefined;
}
