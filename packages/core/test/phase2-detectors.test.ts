import { describe, expect, it } from "vitest";

import { runScan } from "../src/index.js";
import { withFixtureRepo } from "./helpers.js";

describe("Phase 2 detectors", () => {
  it("detects agent config, env drift, and antivirus interference", async () => {
    await withFixtureRepo("phase2-config", async (fixture) => {
      await fixture.write(".env.example", "API_URL=\nTOKEN=\n");
      await fixture.write(".env", "API_URL=http://localhost\nEXTRA_FLAG=1\n");
      await fixture.write(
        ".mcp.json",
        JSON.stringify({ servers: { local: { cwd: "./missing-tools" } } }, null, 2)
      );
      await fixture.write(".agentguard-av-lock", "locked\n");

      const result = await runScan({
        root: fixture.root,
        enableIoBenchmark: false,
        env: { AGENTGUARD_AV_INTERFERENCE: "true" }
      });
      const codes = issueCodes(result);

      expect(codes).toContain("AGENT_CONFIG_BROKEN_PATH");
      expect(codes).toContain("ENV_MISSING_KEYS");
      expect(codes).toContain("ENV_UNDOCUMENTED_KEYS");
      expect(codes).toContain("ANTIVIRUS_INTERFERENCE_SIGNAL");
      expect(codes).toContain("ANTIVIRUS_LOCK_MARKER");
    });
  });

  it("detects Python, monorepo, and tooling version conflicts", async () => {
    await withFixtureRepo("phase2-runtime", async (fixture) => {
      await fixture.write("requirements.txt", "requests==2.32.0\n");
      await fixture.write(".venv/pyvenv.cfg", "home = /usr/bin\n");
      await fixture.write("venv/pyvenv.cfg", "home = /usr/local/bin\n");
      await fixture.write(".python-version", "3.12.0\n");
      await fixture.write("runtime.txt", "python-3.11.9\n");
      await fixture.write(
        "package.json",
        JSON.stringify(
          {
            name: "root",
            engines: { node: "<1.0.0" },
            dependencies: { react: "19.0.0" }
          },
          null,
          2
        )
      );
      await fixture.write(
        "packages/a/package.json",
        JSON.stringify(
          {
            name: "duplicate",
            dependencies: { react: "18.0.0" }
          },
          null,
          2
        )
      );
      await fixture.write(
        "packages/b/package.json",
        JSON.stringify({ name: "duplicate" }, null, 2)
      );

      const result = await runScan({
        root: fixture.root,
        enableIoBenchmark: false
      });
      const codes = issueCodes(result);

      expect(codes).toContain("PYTHON_MULTIPLE_VENVS");
      expect(codes).toContain("PYTHON_VERSION_CONFLICT");
      expect(codes).toContain("MONOREPO_DUPLICATE_PACKAGE_NAME");
      expect(codes).toContain("MONOREPO_DEPENDENCY_VERSION_CONFLICT");
      expect(codes).toContain("TOOLING_NODE_VERSION_MISMATCH");
    });
  });
});

function issueCodes(result: Awaited<ReturnType<typeof runScan>>): string[] {
  return result.issues.map((issue) => issue.code);
}
