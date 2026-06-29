import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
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
  description: "Checks hook installation, executable bit, and line endings.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const hookEntries = context.entries.filter((entry) => isHookScript(entry));
    const hasHuskyConfig = Boolean(getEntry(context, ".husky"));
    const hasGitHooksDir = context.entries.some((entry) =>
      entry.relativePath.startsWith(".git/hooks/")
    );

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
