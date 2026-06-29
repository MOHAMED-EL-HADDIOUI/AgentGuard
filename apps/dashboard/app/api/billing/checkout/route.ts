import { NextResponse } from "next/server";

import { createCheckoutSession, type CheckoutInput } from "../../../../lib/billing";

export async function POST(request: Request): Promise<NextResponse> {
  const payload = checkoutInput((await request.json().catch(() => null)) as unknown);

  try {
    return NextResponse.json(await createCheckoutSession(payload));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "checkout failed" },
      { status: 502 }
    );
  }
}

function checkoutInput(payload: unknown): CheckoutInput {
  if (!payload || typeof payload !== "object") {
    return { plan: "pro", seats: 1 };
  }

  const candidate = payload as Record<string, unknown>;
  const seats = typeof candidate["seats"] === "number" ? candidate["seats"] : 1;
  const input: CheckoutInput = {
    seats: Math.max(1, Math.floor(seats))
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

  if (successUrl) {
    input.successUrl = successUrl;
  }

  if (cancelUrl) {
    input.cancelUrl = cancelUrl;
  }

  return input;
}

function planInput(value: unknown): CheckoutInput["plan"] {
  return value === "team" || value === "enterprise" || value === "free" || value === "pro"
    ? value
    : undefined;
}

function stringInput(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
