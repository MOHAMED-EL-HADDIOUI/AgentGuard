import { describe, expect, it } from "vitest";

import { GET } from "./route";

async function parseBody(res: Response): Promise<Record<string, unknown>> {
  return res.json() as Promise<Record<string, unknown>>;
}

describe("GET /api/health", () => {
  it("returns 200 with ok status", async () => {
    const res = await GET();
    const body = await parseBody(res);

    expect(res.status).toBe(200);
    expect(body["status"]).toBe("ok");
    expect(body["version"]).toBeDefined();
    expect(body["timestamp"]).toBeDefined();
  });

  it("returns a valid ISO timestamp", async () => {
    const res = await GET();
    const body = await parseBody(res);

    expect(Number.isFinite(Date.parse(body["timestamp"] as string))).toBe(true);
  });
});
