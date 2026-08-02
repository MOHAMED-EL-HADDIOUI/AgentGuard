import { NextResponse } from "next/server";

import { logger } from "../../../lib/logger";
import { authenticateRequest, isHttpResponse, requireAuth } from "../../../lib/http";
import { listRepos, registerRepo, type RepoProvider } from "../../../lib/store";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const repos = await listRepos(auth.orgId);

    return NextResponse.json({ repos });
  } catch (error) {
    logger.error("Route error", {
      route: "GET /api/repos",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const payload = (await request.json().catch(() => null)) as unknown;

    if (!isRepoPayload(payload)) {
      return NextResponse.json(
        {
          error:
            "Invalid repo payload: name is required (max 255 chars), provider must be github|gitlab|manual"
        },
        { status: 400 }
      );
    }

    return NextResponse.json(await registerRepo({ ...payload, orgId: auth.orgId }), {
      status: 201
    });
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/repos",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function isRepoPayload(payload: unknown): payload is {
  name: string;
  provider?: RepoProvider;
  remoteUrl?: string;
} {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const candidate = payload as Record<string, unknown>;

  if (
    typeof candidate["name"] !== "string" ||
    candidate["name"].trim() === "" ||
    candidate["name"].length > 255
  ) {
    return false;
  }

  const provider = candidate["provider"];

  if (
    provider !== undefined &&
    (typeof provider !== "string" || !["github", "gitlab", "manual"].includes(provider))
  ) {
    return false;
  }

  return (
    candidate["remoteUrl"] === undefined || typeof candidate["remoteUrl"] === "string"
  );
}
