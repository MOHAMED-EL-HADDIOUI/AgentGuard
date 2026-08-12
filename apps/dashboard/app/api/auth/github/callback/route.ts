import type { NextResponse } from "next/server";

import { completeOAuth } from "../../../../../lib/oauth-handler";

export function GET(request: Request): Promise<NextResponse> {
  return completeOAuth("github", request);
}