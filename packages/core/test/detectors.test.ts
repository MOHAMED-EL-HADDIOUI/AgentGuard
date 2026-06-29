import { describe, expect, it } from "vitest";

import { runScan } from "../src/index.js";
import { withFixtureRepo } from "./helpers.js";

describe("Phase 1 detectors", () => {
  it("detects cloud-sync managed roots and artifacts", async () => {
    await withFixtureRepo(
      "cloud-sync",
      async (fixture) => {
        await fixture.write("src/index.ts", "export const ok = true;\n");
        await fixture.write("notes.conflicted copy.md", "conflict\n");

        const result = await runScan({ root: fixture.root });
        const codes = issueCodes(result);

        expect(codes).toContain("CLOUD_SYNC_REPO");
        expect(codes).toContain("CLOUD_SYNC_ARTIFACT");
      },
      ["OneDrive - Personal", "project"]
    );
  });

  it("detects WSL repos on Windows-mounted paths", async () => {
    await withFixtureRepo("wsl-boundary", async (fixture) => {
      const result = await runScan({
        root: fixture.root,
        detectionRoot: "/mnt/c/Users/dev/project",
        platform: "linux"
      });

      expect(issueCodes(result)).toContain("WSL_WINDOWS_MOUNT");
    });
  });

  it("detects damaged Git hook setup", async () => {
    await withFixtureRepo("git-hooks", async (fixture) => {
      await fixture.write(".git/hooks/pre-commit", "#!/bin/sh\r\necho hi\r\n");
      await fixture.chmod(".git/hooks/pre-commit", 0o644);

      const result = await runScan({ root: fixture.root, platform: "linux" });
      const codes = issueCodes(result);

      expect(codes).toContain("GIT_HOOK_NOT_EXECUTABLE");
      expect(codes).toContain("GIT_HOOK_CRLF");
    });
  });

  it("detects mixed and unsafe line endings", async () => {
    await withFixtureRepo("line-endings", async (fixture) => {
      await fixture.write("scripts/run.sh", "#!/bin/sh\r\necho hi\r\n");
      await fixture.write("src/index.ts", "export const value = 1;\n");

      const result = await runScan({ root: fixture.root });
      const codes = issueCodes(result);

      expect(codes).toContain("LINE_ENDING_MIXED_REPO");
      expect(codes).toContain("LINE_ENDING_CRLF");
    });
  });

  it("detects lockfile and package drift", async () => {
    await withFixtureRepo("lockfile-drift", async (fixture) => {
      await fixture.write(
        "package.json",
        JSON.stringify({ dependencies: { "left-pad": "1.3.0" } }, null, 2)
      );
      await fixture.write("package-lock.json", "{}\n");
      await fixture.write("yarn.lock", "# empty\n");

      const result = await runScan({ root: fixture.root });
      const codes = issueCodes(result);

      expect(codes).toContain("LOCKFILE_MULTIPLE");
      expect(codes).toContain("LOCKFILE_PACKAGE_DRIFT");
    });
  });

  it("detects environment files and common secret patterns", async () => {
    await withFixtureRepo("secrets", async (fixture) => {
      await fixture.write(".env", "TOKEN=do-not-commit\n");
      await fixture.write(
        "src/config.ts",
        `export const token = "${"sk-" + "proj-" + "abcdefghijklmnopqrstuvwxyz123456"}";\n`
      );

      const result = await runScan({ root: fixture.root });
      const codes = issueCodes(result);

      expect(codes).toContain("SECRET_ENV_FILE");
      expect(codes).toContain("SECRET_PATTERN");
    });
  });

  it("detects broken symlinks", async () => {
    await withFixtureRepo("broken-symlink", async (fixture) => {
      await fixture.symlink("missing-target.txt", "links/missing.txt");

      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).toContain("BROKEN_SYMLINK");
    });
  });

  it("detects stale build caches", async () => {
    await withFixtureRepo("stale-cache", async (fixture) => {
      const oldDate = new Date(Date.now() - 120_000);
      const newDate = new Date();

      await fixture.mkdir(".next");
      await fixture.write("src/index.ts", "export const fresh = true;\n");
      await fixture.setMtime(".next", oldDate);
      await fixture.setMtime("src/index.ts", newDate);

      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).toContain("STALE_BUILD_CACHE");
    });
  });
});

function issueCodes(result: Awaited<ReturnType<typeof runScan>>): string[] {
  return result.issues.map((issue) => issue.code);
}
