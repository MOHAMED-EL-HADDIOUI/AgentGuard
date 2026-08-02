import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/billing", () => ({
  handleStripeWebhook: vi.fn()
}));

import { handleStripeWebhook } from "../../../../lib/billing";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockWebhook = handleStripeWebhook as ReturnType<typeof vi.fn>;

const originalEnv = process.env;

afterEach(() => {
  vi.resetAllMocks();
  process.env = { ...originalEnv };
});

function stripeWebhookRequest(
  payload: string,
  signatureHeader: string | null
): Request {
  return new Request("http://localhost/api/billing/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signatureHeader ? { "stripe-signature": signatureHeader } : {})
    },
    body: payload
  });
}

describe("POST /api/billing/webhook", () => {
  it("returns 400 when webhook handler throws", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test";
    mockWebhook.mockRejectedValue(new Error("STRIPE_WEBHOOK_SECRET is not configured"));

    const res = await POST(
      stripeWebhookRequest(JSON.stringify({ type: "test" }), null)
    );
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toContain("STRIPE_WEBHOOK_SECRET");
  });

  it("returns 200 for a valid webhook event", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test";
    mockWebhook.mockResolvedValue({
      received: true,
      type: "checkout.session.completed",
      org: { id: "org_demo", plan: "team" }
    });

    const res = await POST(
      stripeWebhookRequest(
        JSON.stringify({
          type: "checkout.session.completed",
          data: { object: { metadata: { orgId: "org_demo" } } }
        }),
        "t=123,v1=valid_sig"
      )
    );
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["received"]).toBe(true);
    expect(body["type"]).toBe("checkout.session.completed");
    expect(mockWebhook).toHaveBeenCalledWith(
      expect.stringContaining("checkout.session.completed"),
      "t=123,v1=valid_sig"
    );
  });

  it("returns the webhook result for unhandled event types", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test";
    mockWebhook.mockResolvedValue({
      received: true,
      type: "invoice.paid"
    });

    const res = await POST(
      stripeWebhookRequest(
        JSON.stringify({ type: "invoice.paid", data: {} }),
        "t=123,v1=sig"
      )
    );
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["type"]).toBe("invoice.paid");
  });

  it("returns 400 for invalid webhook signature", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test";
    mockWebhook.mockRejectedValue(new Error("Invalid Stripe webhook signature."));

    const res = await POST(
      stripeWebhookRequest(JSON.stringify({ type: "test" }), "invalid_signature")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(400);
    expect(body["error"]).toBe("Invalid Stripe webhook signature.");
  });

  it("returns 200 when STRIPE_WEBHOOK_SECRET is not configured", async () => {
    delete process.env["STRIPE_WEBHOOK_SECRET"];

    const res = await POST(
      stripeWebhookRequest(JSON.stringify({ type: "test" }), "sig")
    );
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["received"]).toBe(true);
  });
});
