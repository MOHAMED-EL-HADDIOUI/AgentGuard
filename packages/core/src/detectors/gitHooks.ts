import { promises as fs } from "node:fs";
import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanContext, ScanIssue } from "../types.js";
import { getEntry, readTextFile } from "../utils.js";

const GIT_HOOK_NAMES = new Set([
  "applypatch-msg",
  "commit-msg",
  "fsmonitor-watchman",
  "post-applypatch",
  "post-checkout",
  "post-commit",
  "post-merge",
  "post-receive",
  "post-rewrite",
  "post-update",
  "pre-applypatch",
  "pre-auto-gc",
  "pre-commit",
  "pre-merge-commit",
  "pre-push",
  "pre-rebase",
  "pre-receive",
  "prepare-commit-msg",
  "push-to-checkout",
  "sendemail-validate",
  "update"
]);

export const gitHooksDetector: Detector = {
  code: "git-hooks",
  name: "Git hooks integrity scan",
  description:
    "Checks hook installation, executable bit, line endings, worktree consistency, and LFS hook presence.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const hookEntries = context.entries.filter((entry) => isHookScript(entry));
    const hasHuskyConfig = Boolean(getEntry(context, ".husky"));
    const hasGitHooksDir = context.entries.some((entry) =>
      entry.relativePath.startsWith(".git/hooks/")
    );
    const gitDirEntry = context.entries.find((entry) =>
      entry.relativePath.startsWith(".git/")
    );
    const gitDir = gitDirEntry?.absolutePath
      ? path.dirname(gitDirEntry.absolutePath)
      : path.join(context.root, ".git");

    if (hasHuskyConfig && !hasGitHooksDir) {
      issues.push(
        createIssue({
          code: "GIT_HOOKS_NOT_INSTALLED",
          detectorCode: "git-hooks",
          title: "Husky config exists but Git hooks are not installed",
          message:
            "A .husky directory exists, but no .git/hooks entries were found for this checkout.",
          severity: "medium",
          filePath: ".husky",
          recommendation: "Run the repository hook installation command."
        })
      );
    }

    const hasLfsConfig = getEntry(context, ".gitattributes")
      ? await checkForLfsPatterns(context)
      : false;

    if (hasLfsConfig && hasGitHooksDir) {
      const hasLfsHook = hookEntries.some(
        (entry) =>
          entry.relativePath.startsWith(".git/hooks/") &&
          isHookScript(entry) &&
          entry.name === "pre-push"
      );

      if (!hasLfsHook) {
        issues.push(
          createIssue({
            code: "GIT_LFS_HOOK_MISSING",
            detectorCode: "git-hooks",
            title: "Git LFS hooks may not be installed",
            message:
              "The repository references Git LFS patterns but no LFS pre-push hook was found.",
            severity: "medium",
            recommendation:
              "Run 'git lfs install' to configure LFS hooks for this checkout."
          })
        );
      }
    }

    const gitHeadPath = path.join(gitDir, "HEAD");
    const gitIndexPath = path.join(gitDir, "index");

    try {
      const headStat = await fs.stat(gitHeadPath);
      const indexStat = await fs.stat(gitIndexPath);

      if (headStat.mtimeMs < indexStat.mtimeMs - 1000) {
        issues.push(
          createIssue({
            code: "GIT_UNCOMMITTED_CHANGES",
            detectorCode: "git-hooks",
            title: "Unstaged or uncommitted changes exist",
            message:
              "The Git index is newer than HEAD, indicating uncommitted changes that could affect agent operations.",
            severity: "low",
            recommendation:
              "Stage and commit pending changes before running agent tools on this repository."
          })
        );
      }
    } catch {
      // HEAD or index not available (bare repo, no commits)
    }

    const worktreesDir = path.join(gitDir, "worktrees");

    try {
      const worktreeEntries = await fs.readdir(worktreesDir);

      if (worktreeEntries.length > 0) {
        issues.push(
          createIssue({
            code: "GIT_WORKTREES_PRESENT",
            detectorCode: "git-hooks",
            title: "Git worktrees are present",
            message: `Git worktrees may have independent hook configurations that can cause inconsistent agent behavior across worktrees.`,
            severity: "low",
            recommendation:
              "Verify that hooks are installed and consistent in each worktree."
          })
        );
      }
    } catch {
      // No worktrees directory (no worktrees or not a valid git dir)
    }

    for (const entry of hookEntries) {
      if (context.platform !== "win32" && (entry.lstat.mode & 0o111) === 0) {
        issues.push(
          createIssue({
            code: "GIT_HOOK_NOT_EXECUTABLE",
            detectorCode: "git-hooks",
            title: "Git hook is not executable",
            message: "Git hook scripts need an executable bit on Unix-like systems.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation: "Run chmod +x on this hook script."
          })
        );
      }

      const content = await readTextFile(entry, context.maxFileBytes);

      if (!content) {
        continue;
      }

      if (content.includes("\r\n")) {
        issues.push(
          createIssue({
            code: "GIT_HOOK_CRLF",
            detectorCode: "git-hooks",
            title: "Git hook uses CRLF line endings",
            message:
              "Git hooks with Windows line endings can fail under shells used by CI, WSL, or Unix-like development environments.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation: "Normalize this hook to LF line endings."
          })
        );
      }

      if (content.includes("husky.sh") && !getEntry(context, ".husky/_/husky.sh")) {
        issues.push(
          createIssue({
            code: "GIT_HOOK_MISSING_HUSKY_SH",
            detectorCode: "git-hooks",
            title: "Git hook references missing Husky shim",
            message:
              "A Git hook references .husky/_/husky.sh, but that file does not exist in the repository.",
            severity: "medium",
            filePath: entry.relativePath,
            recommendation: "Reinstall Husky hooks for this checkout."
          })
        );
      }
    }

    return issues;
  }
};

async function checkForLfsPatterns(context: ScanContext): Promise<boolean> {
  const gitattributes = getEntry(context, ".gitattributes");

  if (!gitattributes) {
    return false;
  }

  try {
    const content = await fs.readFile(gitattributes.absolutePath, "utf8");
    return content.includes("filter=lfs");
  } catch {
    return false;
  }
}

function isHookScript(entry: FileEntry): boolean {
  if (entry.kind !== "file" && entry.kind !== "symlink") {
    return false;
  }

  if (entry.name.endsWith(".sample")) {
    return false;
  }

  if (entry.relativePath.startsWith(".husky/")) {
    return !entry.relativePath.startsWith(".husky/_/");
  }

  if (!entry.relativePath.startsWith(".git/hooks/")) {
    return false;
  }

  return GIT_HOOK_NAMES.has(entry.name);
}
