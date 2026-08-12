import { randomUUID } from "node:crypto";

import type { NextResponse } from "next/server";

import { beginOAuth } from "../../../../lib/oauth-handler";

export function GET(request: Request): NextResponse {
  return beginOAuth("gitlab", request, randomUUID());
}