import { createHmac, timingSafeEqual } from "node:crypto";

import {
  defaultOrgId,
  updateOrgPlan,
  type OrgRecord,
  type Plan
} from "./store";

export interface CheckoutInput {
  orgId?: string;
  plan?: Plan;
  seats?: number;
  successUrl?: string;
  cancelUrl?: string;
}

export interface CheckoutResult {
  mode: "stripe" | "local";
  plan: Plan;
  seats: number;
  checkoutUrl: string | null;
  sessionId?: string;
  message?: string;
}

export interface BillingWebhookResult {
  received: boolean;
  type: string;
  org?: OrgRecord;
}

export async function createCheckoutSession(
  input: CheckoutInput
): Promise<CheckoutResult> {
  const plan = input.plan ?? "pro";
  const seats = Math.max(1, Math.floor(input.seats ?? 1));
  const stripeSecret = process.env["STRIPE_SECRET_KEY"];
  const priceId = stripePriceId(plan);

  if (!stripeSecret || !priceId) {
    return {
      mode: "local",
      plan,
      seats,
      checkoutUrl: process.env["STRIPE_CHECKOUT_URL"] ?? null,
      message:
        "Set STRIPE_SECRET_KEY and a matching STRIPE_PRICE_* environment variable to create live checkout sessions."
    };
  }

  const body = new URLSearchParams({
    mode: "subscription",
    success_url:
      input.successUrl ??
      process.env["STRIPE_SUCCESS_URL"] ??
      "http://localhost:3000?checkout=success",
    cancel_url:
      input.cancelUrl ??
      process.env["STRIPE_CANCEL_URL"] ??
      "http://localhost:3000?checkout=cancel",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": String(seats),
    "metadata[orgId]": input.orgId ?? defaultOrgId(),
    "metadata[plan]": plan,
    "subscription_data[metadata][orgId]": input.orgId ?? defaultOrgId(),
    "subscription_data[metadata][plan]": plan
  });

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${stripeSecret}`,
      "content-type": "application/x-www-form-urlencoded"
    },
    body
  });
  const payload = (await response.json()) as unknown;

  if (!response.ok) {
    throw new Error(`Stripe checkout failed with HTTP ${response.status}.`);
  }

  const record = objectRecord(payload);
  const checkoutUrl = optionalString(record?.["url"]);
  const sessionId = optionalString(record?.["id"]);
  const result: CheckoutResult = {
    mode: "stripe",
    plan,
    seats,
    checkoutUrl: checkoutUrl ?? null
  };

  if (sessionId) {
    result.sessionId = sessionId;
  }

  return result;
}

export async function handleStripeWebhook(
  payload: string,
  signature: string | null
): Promise<BillingWebhookResult> {
  const signingSecret = process.env["STRIPE_WEBHOOK_SECRET"];

  if (signingSecret && !verifyStripeSignature(payload, signature, signingSecret)) {
    throw new Error("Invalid Stripe webhook signature.");
  }

  const event = JSON.parse(payload) as unknown;
  const eventRecord = objectRecord(event);
  const type = optionalString(eventRecord?.["type"]) ?? "unknown";
  const dataObject = objectRecord(objectRecord(eventRecord?.["data"])?.["object"]);
  const metadata = objectRecord(dataObject?.["metadata"]);
  const orgId = optionalString(metadata?.["orgId"]) ?? defaultOrgId();
  const customer = optionalString(dataObject?.["customer"]);
  const metadataPlan = planValue(metadata?.["plan"]);
  const plan = type === "customer.subscription.deleted" ? "free" : metadataPlan;
  let org: OrgRecord | undefined;

  if (
    type === "checkout.session.completed" ||
    type === "customer.subscription.updated" ||
    type === "customer.subscription.deleted"
  ) {
    const updateInput: Parameters<typeof updateOrgPlan>[0] = {
      orgId,
      plan,
      actor: "stripe"
    };

    if (customer) {
      updateInput.stripeCustomerId = customer;
    }

    org = await updateOrgPlan(updateInput);
  }

  const result: BillingWebhookResult = { received: true, type };

  if (org) {
    result.org = org;
  }

  return result;
}

function stripePriceId(plan: Plan): string | undefined {
  if (plan === "team") {
    return process.env["STRIPE_PRICE_TEAM"] ?? process.env["STRIPE_TEAM_PRICE_ID"];
  }

  if (plan === "pro") {
    return process.env["STRIPE_PRICE_PRO"] ?? process.env["STRIPE_PRO_PRICE_ID"];
  }

  return undefined;
}

function verifyStripeSignature(
  payload: string,
  signature: string | null,
  secret: string
): boolean {
  if (!signature) {
    return false;
  }

  let timestamp: string | undefined;
  const signatures: string[] = [];

  for (const part of signature.split(",")) {
    const [key, value] = part.split("=", 2);

    if (key === "t" && value) {
      timestamp = value;
    }

    if (key === "v1" && value) {
      signatures.push(value);
    }
  }

  if (!timestamp || signatures.length === 0) {
    return false;
  }

  const ageSeconds = Math.abs(Date.now() / 1000 - Number.parseInt(timestamp, 10));

  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");

  return signatures.some((candidate) => secureCompareHex(candidate, expected));
}

function secureCompareHex(left: string, right: string): boolean {
  if (!/^[a-f0-9]+$/i.test(left) || left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

function planValue(value: unknown): Plan {
  return value === "team" || value === "enterprise" || value === "free"
    ? value
    : "pro";
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
