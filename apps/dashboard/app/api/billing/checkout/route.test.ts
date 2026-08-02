import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/store", () => ({
  apiKeyRequired: () => true,
  authenticateApiKey: vi.fn()
}));

vi.mock("../../../../lib/billing", () => ({
  createCheckoutSession: vi.fn()
}));

import { authenticateApiKey } from "../../../../lib/store";
import { createCheckoutSession } from "../../../../lib/billing";
import { POST } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

const mockAuth = authenticateApiKey as ReturnType<typeof vi.fn>;
const mockCheckout = createCheckoutSession as ReturnType<typeof vi.fn>;

afterEach(() => {
  vi.resetAllMocks();
});

function requestWithAuth(body: unknown = {}, token = "ag_test_key"): Request {
  return new Request("http://localhost/api/billing/checkout", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/billing/checkout", () => {
  it("returns 401 when no API key is provided", async () => {
    const req = new Request("http://localhost/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    });

    const res = await POST(req);
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Missing API key");
  });

  it("returns 401 for invalid API key", async () => {
    mockAuth.mockResolvedValue(undefined);

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(401);
    expect(body["error"]).toBe("Invalid API key");
  });

  it("returns 403 when accessing another org's checkout", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_other", keyId: "key_1" });

    const res = await POST(requestWithAuth({ orgId: "org_1", plan: "pro" }));
    const body = await parseBody(res);

    expect(res.status).toBe(403);
    expect(body["error"]).toBe("Forbidden");
  });

  it("defaults to current org when orgId is omitted", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCheckout.mockResolvedValue({
      mode: "local",
      plan: "pro",
      seats: 1
    });

    const res = await POST(requestWithAuth({ plan: "pro" }));

    expect(res.status).toBe(200);
    expect(mockCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_1", plan: "pro" })
    );
  });

  it("returns checkout result for valid request", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCheckout.mockResolvedValue({
      mode: "stripe",
      plan: "team",
      seats: 3,
      checkoutUrl: "https://checkout.stripe.com/test",
      sessionId: "cs_test"
    });

    const res = await POST(requestWithAuth({ plan: "team", seats: 3 }));
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["mode"]).toBe("stripe");
    expect(body["plan"]).toBe("team");
    expect(body["seats"]).toBe(3);
  });

  it("returns 502 when checkout fails", async () => {
    mockAuth.mockResolvedValue({ orgId: "org_1", keyId: "key_1" });
    mockCheckout.mockRejectedValue(new Error("Stripe API error"));

    const res = await POST(requestWithAuth());
    const body = await parseBody(res);

    expect(res.status).toBe(502);
    expect(body["error"]).toBe("Stripe API error");
  });
});
