import { expect, test } from "@playwright/test";

test("dashboard loads seeded data", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Repositories" })
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "local-workspace" })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Health score 100" })
  ).toBeVisible();
  await expect(page.getByText("AgentGuard Demo")).toBeVisible();
});

test("scan upload creates a repo row in the dashboard", async ({ page, request }) => {
  const repoName = `e2e-project-${Date.now()}`;

  const response = await request.post("/api/scans", {
    data: {
      root: "/tmp/e2e-workspace",
      repoName,
      provider: "github",
      remoteUrl: `https://github.com/example/${repoName}`,
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: 1_200,
      healthScore: 72,
      issues: [
        {
          detectorCode: "line-endings",
          code: "LINE_ENDINGS",
          severity: "high",
          message: "Mixed line endings detected.",
          filePath: "src/index.ts",
          recommendation: "Normalize line endings to LF."
        }
      ]
    }
  });

  expect(response.status()).toBe(201);

  await page.goto("/");
  await expect(page.getByRole("cell", { name: repoName })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Health score 72" })
  ).toBeVisible();
  await expect(page.getByText("Mixed line endings detected.")).toBeVisible();
});

test("invalid scan payload is rejected with 400", async ({ request }) => {
  const response = await request.post("/api/scans", {
    data: { root: "/tmp" }
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: "Invalid scan payload" });
});