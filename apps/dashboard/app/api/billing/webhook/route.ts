import { NextResponse } from "next/server";

import { logger } from "../../../../lib/logger";
import { handleStripeWebhook } from "../../../../lib/billing";

export async function POST(request: Request): Promise<NextResponse> {
  if (!process.env["STRIPE_WEBHOOK_SECRET"]) {
    logger.warn("Stripe webhook received but STRIPE_WEBHOOK_SECRET is not configured.");
    return NextResponse.json({ received: true });
  }

  try {
    const payload = await request.text();
    const result = await handleStripeWebhook(
      payload,
      request.headers.get("stripe-signature")
    );
    return NextResponse.json(result);
  } catch (error) {
    logger.error("Route error", {
      route: "POST /api/billing/webhook",
      error: error instanceof Error ? error.message : String(error)
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid webhook" },
      { status: 400 }
    );
  }
}
