import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { createCheckoutSession, handleStripeWebhook } from "./billing";

const ORIGINAL_STRIPE_SECRET = process.env["STRIPE_SECRET_KEY"];
const ORIGINAL_STRIPE_PRICE = process.env["STRIPE_PRICE_PRO"];
const ORIGINAL_WEBHOOK_SECRET = process.env["STRIPE_WEBHOOK_SECRET"];
const ORIGINAL_USE_PRISMA = process.env["AGENTGUARD_USE_PRISMA"];

afterEach(() => {
  restoreEnv("STRIPE_SECRET_KEY", ORIGINAL_STRIPE_SECRET);
  restoreEnv("STRIPE_PRICE_PRO", ORIGINAL_STRIPE_PRICE);
  restoreEnv("STRIPE_WEBHOOK_SECRET", ORIGINAL_WEBHOOK_SECRET);
  restoreEnv("AGENTGUARD_USE_PRISMA", ORIGINAL_USE_PRISMA);
});

describe("billing", () => {
  it("returns a local checkout response without Stripe credentials", async () => {
    delete process.env["STRIPE_SECRET_KEY"];
    delete process.env["STRIPE_PRICE_PRO"];

    const result = await createCheckoutSession({ plan: "pro", seats: 2 });

    expect(result.mode).toBe("local");
    expect(result.plan).toBe("pro");
    expect(result.seats).toBe(2);
  });

  it("rejects webhooks when STRIPE_WEBHOOK_SECRET is not configured", async () => {
    delete process.env["STRIPE_WEBHOOK_SECRET"];

    await expect(
      handleStripeWebhook(JSON.stringify({ type: "test" }), null)
    ).rejects.toThrow("STRIPE_WEBHOOK_SECRET is not configured");
  });

  it("records supported Stripe webhook events", async () => {
    process.env["AGENTGUARD_USE_PRISMA"] = "false";
    const secret = "whsec_test_secret";
    process.env["STRIPE_WEBHOOK_SECRET"] = secret;

    const payload = JSON.stringify({
      type: "checkout.session.completed",
      data: {
        object: {
          customer: "cus_test",
          metadata: {
            orgId: "org_demo",
            plan: "team"
          }
        }
      }
    });

    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret)
      .update(`${timestamp}.${payload}`)
      .digest("hex");
    const header = `t=${timestamp},v1=${signature}`;

    const result = await handleStripeWebhook(payload, header);

    expect(result.received).toBe(true);
    expect(result.type).toBe("checkout.session.completed");
    expect(result.org?.plan).toBe("team");
  });
});

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  process.env[name] = value;
}
