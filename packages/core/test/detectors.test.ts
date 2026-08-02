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
      await fixture.write(".gitignore", "node_modules/\n");
      await fixture.write(".git/hooks/pre-commit", "#!/bin/sh\r\necho hi\r\n");
      await fixture.chmod(".git/hooks/pre-commit", 0o644);

      const result = await runScan({ root: fixture.root, platform: "linux" });
      const codes = issueCodes(result);

      expect(codes).toContain("GIT_HOOK_NOT_EXECUTABLE");
      expect(codes).toContain("GIT_HOOK_CRLF");
    });
  });

  it("detects Git LFS hook missing when LFS is configured", async () => {
    await withFixtureRepo("git-lfs", async (fixture) => {
      await fixture.write(
        ".gitattributes",
        "*.psd filter=lfs diff=lfs merge=lfs -text\n"
      );
      await fixture.write(".gitignore", "node_modules/\n");
      await fixture.mkdir(".git/hooks");
      await fixture.write(
        ".gitignore",
        "node_modules/\n.env\n.next\n.turbo\ndist\nbuild\n.cache\n.vscode\n.idea\n*.pyc\n__pycache__\n.DS_Store\nThumbs.db\n*.log\n.pnpm-store\n"
      );
      await fixture.write(".git/hooks/pre-commit.sample", "# sample\n");

      const result = await runScan({ root: fixture.root, platform: "linux" });
      const codes = issueCodes(result);

      expect(codes).toContain("GIT_LFS_HOOK_MISSING");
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

describe("large-files detector", () => {
  it("flags large text files", async () => {
    await withFixtureRepo("large-files-text", async (fixture) => {
      await fixture.write(".gitignore", "node_modules/\n");
      const largeContent = "// " + "x".repeat(6 * 1024 * 1024);
      await fixture.write("large.ts", largeContent);

      const result = await runScan({ root: fixture.root });
      const codes = issueCodes(result);

      expect(codes).toContain("LARGE_FILE");
    });
  });

  it("does not flag small files", async () => {
    await withFixtureRepo("large-files-small", async (fixture) => {
      await fixture.write(".gitignore", "node_modules/\n");
      await fixture.write("src/index.ts", "export const ok = true;\n");

      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).not.toContain("LARGE_FILE");
    });
  });
});

describe("gitignore detector", () => {
  it("flags missing .gitignore", async () => {
    await withFixtureRepo("gitignore-missing", async (fixture) => {
      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).toContain("GITIGNORE_MISSING");
    });
  });

  it("detects uncommitted changes via index newer than HEAD", async () => {
    await withFixtureRepo("git-uncommitted", async (fixture) => {
      await fixture.write(
        ".gitignore",
        "node_modules/\n.env\n.next\n.turbo\ndist\nbuild\n.cache\n.vscode\n.idea\n*.pyc\n__pycache__\n.DS_Store\nThumbs.db\n*.log\n.pnpm-store\n"
      );
      await fixture.write(".git/HEAD", "ref: refs/heads/main\n");
      await fixture.write(".git/index", "dummy-index-content\n");
      await fixture.write("src/index.ts", "export const ok = true;\n");

      const oldDate = new Date(Date.now() - 120_000);
      const newDate = new Date();
      await fixture.setMtime(".git/HEAD", oldDate);
      await fixture.setMtime(".git/index", newDate);

      const result = await runScan({ root: fixture.root });
      const codes = issueCodes(result);

      expect(codes).toContain("GIT_UNCOMMITTED_CHANGES");
    });
  });

  it("does not flag a well-configured .gitignore", async () => {
    await withFixtureRepo("gitignore-ok", async (fixture) => {
      await fixture.write(".gitignore", "node_modules/\n.env\n");

      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).not.toContain("GITIGNORE_MISSING");
    });
  });
});

describe("filePermissions detector", () => {
  it("flags scripts missing executable bit on Linux", async () => {
    await withFixtureRepo("perm-script", async (fixture) => {
      await fixture.write(".gitignore", "node_modules/\n");
      await fixture.write("scripts/deploy.sh", "#!/bin/sh\necho deploy\n");

      const result = await runScan({ root: fixture.root, platform: "linux" });
      const codes = issueCodes(result);

      expect(codes).toContain("SCRIPT_NOT_EXECUTABLE");
    });
  });

  it.skipIf(process.platform === "win32")(
    "flags config files with unexpected executable bit",
    async () => {
      await withFixtureRepo("perm-config", async (fixture) => {
        await fixture.write(".gitignore", "node_modules/\n");
        await fixture.write(".env", "KEY=value\n");
        await fixture.chmod(".env", 0o755);

        const result = await runScan({ root: fixture.root, platform: "linux" });
        const codes = issueCodes(result);

        expect(codes).toContain("CONFIG_UNEXPECTED_EXECUTABLE");
      });
    }
  );

  it("skips on Windows", async () => {
    await withFixtureRepo("perm-win", async (fixture) => {
      await fixture.write("deploy.sh", "#!/bin/sh\n");
      const result = await runScan({ root: fixture.root, platform: "win32" });
      expect(issueCodes(result)).not.toContain("SCRIPT_NOT_EXECUTABLE");
    });
  });
});

describe("pathSafety detector", () => {
  it("flags long paths", async () => {
    await withFixtureRepo("path-long", async (fixture) => {
      const deepDir = "a".repeat(250);
      await fixture.mkdir(deepDir);
      await fixture.write(`${deepDir}/file.ts`, "const x = 1;\n");

      const result = await runScan({
        root: fixture.root,
        detectionRoot: fixture.root,
        enableIoBenchmark: false,
        platform: "win32"
      });
      const codes = issueCodes(result);

      expect(codes).toContain("PATH_TOO_LONG");
    });
  });

  it.skipIf(process.platform === "win32")(
    "flags paths with reserved characters",
    async () => {
      await withFixtureRepo("path-chars", async (fixture) => {
        await fixture.write("file:name.ts", "const x = 1;\n");
        await fixture.write("src/util.ts", "export const ok = true;\n");

        const result = await runScan({
          root: fixture.root,
          enableIoBenchmark: false
        });

        expect(issueCodes(result)).toContain("PATH_RESERVED_CHARACTER");
      });
    }
  );

  it("flags paths with reserved Windows names", async () => {
    await withFixtureRepo("path-reserved", async (fixture) => {
      await fixture.write("nul.txt", "");
      await fixture.write("aux.txt", "");

      const result = await runScan({
        root: fixture.root,
        detectionRoot: fixture.root,
        enableIoBenchmark: false,
        platform: "win32"
      });

      expect(issueCodes(result)).toContain("PATH_RESERVED_WINDOWS_NAME");
    });
  });
});

describe("caseSensitivity detector", () => {
  it.skipIf(process.platform === "win32")("flags case collisions", async () => {
    await withFixtureRepo("case-collision", async (fixture) => {
      await fixture.write("readme.md", "readme\n");
      await fixture.write("README.md", "README\n");

      const result = await runScan({ root: fixture.root });

      expect(issueCodes(result)).toContain("CASE_COLLISION");
    });
  });

  it("does not flag unique paths", async () => {
    await withFixtureRepo("case-unique", async (fixture) => {
      await fixture.write("readme.md", "readme\n");
      await fixture.write("license.md", "license\n");

      const result = await runScan({ root: fixture.root, platform: "linux" });

      expect(issueCodes(result)).not.toContain("CASE_COLLISION");
    });
  });
});

describe("diskIo detector", () => {
  it("skips when io benchmark is disabled", async () => {
    await withFixtureRepo("disk-disable", async (fixture) => {
      const result = await runScan({
        root: fixture.root,
        enableIoBenchmark: false,
        platform: "linux"
      });

      expect(issueCodes(result)).not.toContain("DISK_IO_SLOW_PATH");
    });
  });
});

function issueCodes(result: Awaited<ReturnType<typeof runScan>>): string[] {
  return result.issues.map((issue) => issue.code);
}
