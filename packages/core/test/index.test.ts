import { describe, expect, it } from "vitest";

import { runScan } from "../src/index.js";
import { withFixtureRepo } from "./helpers.js";

describe("runScan", () => {
  it("returns an empty healthy baseline result", async () => {
    await withFixtureRepo("clean", async (fixture) => {
      await fixture.write("src/index.ts", "export const clean = true;\n");
      await fixture.write(
        ".gitignore",
        [
          "node_modules/",
          ".env",
          ".env.local",
          ".env.*.local",
          ".next/",
          ".turbo/",
          "dist/",
          "build/",
          ".cache/",
          ".vscode/",
          ".idea/",
          "*.pyc",
          "__pycache__/",
          ".DS_Store",
          "Thumbs.db",
          "*.log",
          ".pnpm-store/"
        ].join("\n") + "\n"
      );

      const result = await runScan({
        root: fixture.root,
        enableIoBenchmark: false
      });

      expect(result.healthScore).toBe(100);
      expect(result.issues).toEqual([]);
      expect(result.root).toBe(fixture.root);
    });
  });
});
