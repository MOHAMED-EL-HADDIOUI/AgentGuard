import { NextResponse } from "next/server";

import { authenticateRequest, isHttpResponse } from "../../../lib/http";
import { registerRepo, type RepoProvider } from "../../../lib/store";

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await authenticateRequest(request);

  if (isHttpResponse(auth)) {
    return auth;
  }

  const payload = (await request.json()) as unknown;

  if (!isRepoPayload(payload)) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  return NextResponse.json(
    await registerRepo(auth ? { ...payload, orgId: auth.orgId } : payload),
    { status: 201 }
  );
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

  if (typeof candidate["name"] !== "string" || candidate["name"].trim() === "") {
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
