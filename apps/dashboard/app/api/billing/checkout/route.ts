import { NextResponse } from "next/server";

import { logger } from "../../../../lib/logger";
import { createCheckoutSession, type CheckoutInput } from "../../../../lib/billing";
import {
  authenticateRequest,
  isHttpResponse,
  requireAuth,
  requireOrgAccess
} from "../../../../lib/http";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = requireAuth(await authenticateRequest(request));
    if (isHttpResponse(auth)) return auth;

    const payload = checkoutInput((await request.json().catch(() => null)) as unknown);

    if (payload.orgId) {
      const forbidden = requireOrgAccess(auth, payload.orgId);
      if (forbidden) return forbidden;
    } else {
      payload.orgId = auth.orgId;
    }

    return NextResponse.json(await createCheckoutSession(payload));
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/billing/checkout",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Checkout failed" },
      { status: 502 }
    );
  }
}

function checkoutInput(payload: unknown): CheckoutInput {
  if (!payload || typeof payload !== "object") {
    return { plan: "pro", seats: 1 };
  }

  const candidate = payload as Record<string, unknown>;
  const seats =
    typeof candidate["seats"] === "number"
      ? Math.min(1000, Math.max(1, Math.floor(candidate["seats"])))
      : 1;
  const input: CheckoutInput = {
    seats
  };
  const plan = planInput(candidate["plan"]);
  const orgId = stringInput(candidate["orgId"]);
  const successUrl = stringInput(candidate["successUrl"]);
  const cancelUrl = stringInput(candidate["cancelUrl"]);

  if (plan) {
    input.plan = plan;
  }

  if (orgId) {
    input.orgId = orgId;
  }

  if (successUrl && isSafeUrl(successUrl)) {
    input.successUrl = successUrl;
  }

  if (cancelUrl && isSafeUrl(cancelUrl)) {
    input.cancelUrl = cancelUrl;
  }

  return input;
}

function isSafeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.hostname === "localhost" ||
      url.hostname.endsWith(".agentguard.dev") ||
      url.hostname === "agentguard.dev"
    );
  } catch {
    return false;
  }
}

function planInput(value: unknown): CheckoutInput["plan"] {
  return value === "team" ||
    value === "enterprise" ||
    value === "free" ||
    value === "pro"
    ? value
    : undefined;
}

function stringInput(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
