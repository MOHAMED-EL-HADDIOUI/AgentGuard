import { describe, expect, it } from "vitest";

import { createFixPlan, applyFixes } from "../src/fixes.js";
import type { ScanIssue, ScanResult } from "../src/types.js";
import { withFixtureRepo } from "./helpers.js";

function makeResult(overrides?: Partial<ScanResult>): ScanResult {
  return {
    root: "/repo",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    healthScore: 100,
    issues: [],
    ...overrides
  };
}

function issue(overrides: Partial<ScanIssue> & { code: string }): ScanIssue {
  return {
    detectorCode: "line-endings",
    title: "Test issue",
    message: "Test message",
    severity: "medium",
    ...overrides
  };
}

describe("createFixPlan", () => {
  it("returns an empty plan for a clean result", () => {
    const result = makeResult();
    const plan = createFixPlan(result);
    expect(plan.root).toBe("/repo");
    expect(plan.actions).toEqual([]);
  });

  it("maps LINE_ENDING_MIXED_REPO to gitattributes and editorconfig write actions", () => {
    const result = makeResult({
      issues: [issue({ code: "LINE_ENDING_MIXED_REPO" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(2);
    expect(plan.actions[0]?.operation).toBe("write-file");
    expect(plan.actions[0]?.filePath).toBe(".gitattributes");
    expect(plan.actions[1]?.operation).toBe("write-file");
    expect(plan.actions[1]?.filePath).toBe(".editorconfig");
  });

  it("maps LINE_ENDING_CRLF to a normalize action", () => {
    const result = makeResult({
      issues: [issue({ code: "LINE_ENDING_CRLF", filePath: "src/index.ts" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("normalize-line-endings");
    expect(plan.actions[0]?.filePath).toBe("src/index.ts");
  });

  it("maps GIT_HOOK_NOT_EXECUTABLE to chmod action", () => {
    const result = makeResult({
      issues: [
        issue({
          code: "GIT_HOOK_NOT_EXECUTABLE",
          filePath: ".git/hooks/pre-commit"
        })
      ]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("chmod-executable");
    expect(plan.actions[0]?.filePath).toBe(".git/hooks/pre-commit");
  });

  it("maps STALE_BUILD_CACHE to a clear-cache action", () => {
    const result = makeResult({
      issues: [issue({ code: "STALE_BUILD_CACHE", filePath: ".next" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("clear-cache");
    expect(plan.actions[0]?.filePath).toBe(".next");
  });

  it("maps BROKEN_SYMLINK to a remove-file action", () => {
    const result = makeResult({
      issues: [issue({ code: "BROKEN_SYMLINK", filePath: "links/missing.txt" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("remove-file");
  });

  it("maps GIT_HOOKS_NOT_INSTALLED to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "GIT_HOOKS_NOT_INSTALLED" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps SECRET_ENV_FILE to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "SECRET_ENV_FILE" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps CLOUD_SYNC_REPO to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "CLOUD_SYNC_REPO" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps GITIGNORE_MISSING to a write-file action", () => {
    const result = makeResult({
      issues: [issue({ code: "GITIGNORE_MISSING" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("write-file");
    expect(plan.actions[0]?.filePath).toBe(".gitignore");
  });

  it("maps LARGE_FILE to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "LARGE_FILE", filePath: "data.bin" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps LARGE_FILE without filePath to empty actions", () => {
    const result = makeResult({
      issues: [issue({ code: "LARGE_FILE" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toEqual([]);
  });

  it("maps GIT_LFS_HOOK_MISSING to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "GIT_LFS_HOOK_MISSING" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps GIT_UNCOMMITTED_CHANGES to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "GIT_UNCOMMITTED_CHANGES" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps ENV_MISSING_KEYS to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "ENV_MISSING_KEYS" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps ENV_UNDOCUMENTED_KEYS to a manual action", () => {
    const result = makeResult({
      issues: [issue({ code: "ENV_UNDOCUMENTED_KEYS" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
  });

  it("maps unknown issue codes to a manual action from recommendation", () => {
    const result = makeResult({
      issues: [
        issue({
          code: "UNKNOWN_CODE",
          recommendation: "Do something."
        })
      ]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.operation).toBe("manual");
    expect(plan.actions[0]?.description).toBe("Do something.");
  });

  it("returns empty actions for unknown codes without recommendation", () => {
    const result = makeResult({
      issues: [issue({ code: "UNKNOWN_CODE" })]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toEqual([]);
  });

  it("deduplicates actions with the same id", () => {
    const result = makeResult({
      issues: [
        issue({ code: "BROKEN_SYMLINK", filePath: "links/missing.txt" }),
        issue({ code: "BROKEN_SYMLINK", filePath: "links/missing.txt" })
      ]
    });
    const plan = createFixPlan(result);
    expect(plan.actions).toHaveLength(1);
  });
});

describe("applyFixes", () => {
  it("applies a write-file action on a real repo", async () => {
    await withFixtureRepo("fix-write", async (fixture) => {
      const results = await applyFixes({
        root: fixture.root,
        actions: [
          {
            id: "test-write",
            issueCode: "LINE_ENDING_MIXED_REPO",
            title: "Write .gitattributes",
            description: "Write .gitattributes",
            operation: "write-file",
            safety: "safe",
            filePath: ".gitattributes",
            content: "* text=auto\n"
          }
        ],
        confirm: true
      });

      expect(results).toHaveLength(1);
      expect(results[0]?.status).toBe("applied");
    });
  });

  it("skips already-existing files in write-file", async () => {
    await withFixtureRepo("fix-write-skip", async (fixture) => {
      await fixture.write(".gitattributes", "existing\n");

      const results = await applyFixes({
        root: fixture.root,
        actions: [
          {
            id: "test-write",
            issueCode: "LINE_ENDING_MIXED_REPO",
            title: "Write .gitattributes",
            description: "Write .gitattributes",
            operation: "write-file",
            safety: "safe",
            filePath: ".gitattributes",
            content: "* text=auto\n"
          }
        ],
        confirm: true
      });

      expect(results[0]?.status).toBe("skipped");
    });
  });

  it("normalizes line endings from CRLF to LF", async () => {
    await withFixtureRepo("fix-crlf", async (fixture) => {
      await fixture.write("script.sh", "#!/bin/sh\r\necho hi\r\n");

      const results = await applyFixes({
        root: fixture.root,
        actions: [
          {
            id: "normalize",
            issueCode: "LINE_ENDING_CRLF",
            title: "Normalize line endings",
            description: "Convert script.sh to LF.",
            operation: "normalize-line-endings",
            safety: "confirmation-required",
            filePath: "script.sh"
          }
        ],
        confirm: true
      });

      expect(results[0]?.status).toBe("applied");
    });
  });

  it("returns dry-run status without modifying files", async () => {
    await withFixtureRepo("fix-dry-run", async (fixture) => {
      const results = await applyFixes({
        root: fixture.root,
        actions: [
          {
            id: "test-dry",
            issueCode: "LINE_ENDING_MIXED_REPO",
            title: "Write .gitattributes",
            description: "Would write .gitattributes.",
            operation: "write-file",
            safety: "safe",
            filePath: ".gitattributes",
            content: "* text=auto\n"
          }
        ],
        dryRun: true
      });

      expect(results[0]?.status).toBe("dry-run");
    });
  });

  it("skips confirmation-required actions when confirm is false", async () => {
    const results = await applyFixes({
      root: "/tmp",
      actions: [
        {
          id: "test-skip",
          issueCode: "BROKEN_SYMLINK",
          title: "Remove file",
          description: "Remove a file.",
          operation: "remove-file",
          safety: "confirmation-required",
          filePath: "test.txt"
        }
      ],
      confirm: false
    });

    expect(results[0]?.status).toBe("skipped");
  });

  it("returns manual status without executing", async () => {
    const results = await applyFixes({
      root: "/tmp",
      actions: [
        {
          id: "test-manual",
          issueCode: "CLOUD_SYNC_REPO",
          title: "Migrate repository",
          description: "Manual migration needed.",
          operation: "manual",
          safety: "manual"
        }
      ]
    });

    expect(results[0]?.status).toBe("manual");
  });

  it("rejects paths outside the scan root", async () => {
    const results = await applyFixes({
      root: "/tmp/scan-root",
      actions: [
        {
          id: "escape",
          issueCode: "BROKEN_SYMLINK",
          title: "Remove file",
          description: "Remove a file outside root.",
          operation: "remove-file",
          safety: "safe",
          filePath: "../outside.txt"
        }
      ],
      confirm: true
    });

    expect(results[0]?.status).toBe("failed");
    expect(results[0]?.message).toContain("outside");
  });
});
