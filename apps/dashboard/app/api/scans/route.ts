import { NextResponse } from "next/server";

import { authenticateRequest, isHttpResponse } from "../../../lib/http";
import { createScan, type ScanUpload } from "../../../lib/store";

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await authenticateRequest(request);

  if (isHttpResponse(auth)) {
    return auth;
  }

  const payload = (await request.json()) as unknown;

  if (!isScanUpload(payload)) {
    return NextResponse.json({ error: "invalid scan payload" }, { status: 400 });
  }

  const upload: ScanUpload = auth ? { ...payload, orgId: auth.orgId } : payload;
  const { repo, scan, issues } = await createScan(upload);

  return NextResponse.json(
    {
      repo,
      scan,
      issuesCreated: issues.length
    },
    { status: 201 }
  );
}

function isScanUpload(payload: unknown): payload is ScanUpload {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const candidate = payload as Record<string, unknown>;

  return (
    typeof candidate["root"] === "string" &&
    typeof candidate["startedAt"] === "string" &&
    typeof candidate["finishedAt"] === "string" &&
    typeof candidate["healthScore"] === "number" &&
    Array.isArray(candidate["issues"])
  );
}
