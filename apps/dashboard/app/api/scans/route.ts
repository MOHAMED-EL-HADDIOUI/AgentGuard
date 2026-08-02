import { NextResponse } from "next/server";

import { logger } from "../../../lib/logger";
import { authenticateRequest, isHttpResponse, requireAuth } from "../../../lib/http";
import { createScan, type ScanUpload } from "../../../lib/store";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const payload = (await request.json().catch(() => null)) as unknown;

    if (!isScanUpload(payload)) {
      return NextResponse.json({ error: "Invalid scan payload" }, { status: 400 });
    }

    const upload: ScanUpload = { ...payload, orgId: auth.orgId };
    const { repo, scan, issues } = await createScan(upload);

    return NextResponse.json(
      {
        repo,
        scan,
        issuesCreated: issues.length
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/scans",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    );
  }
}

function isScanUpload(payload: unknown): payload is ScanUpload {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const candidate = payload as Record<string, unknown>;

  if (
    typeof candidate["root"] !== "string" ||
    candidate["root"].length > 1024 ||
    typeof candidate["startedAt"] !== "string" ||
    !Number.isFinite(Date.parse(candidate["startedAt"])) ||
    typeof candidate["finishedAt"] !== "string" ||
    !Number.isFinite(Date.parse(candidate["finishedAt"])) ||
    typeof candidate["healthScore"] !== "number" ||
    candidate["healthScore"] < 0 ||
    candidate["healthScore"] > 100 ||
    !Array.isArray(candidate["issues"]) ||
    candidate["issues"].length > 10000
  ) {
    return false;
  }

  for (const issue of candidate["issues"]) {
    if (!issue || typeof issue !== "object") {
      return false;
    }

    const i = issue as Record<string, unknown>;

    if (
      typeof i["detectorCode"] !== "string" ||
      typeof i["code"] !== "string" ||
      typeof i["severity"] !== "string" ||
      typeof i["message"] !== "string"
    ) {
      return false;
    }
  }

  return true;
}
