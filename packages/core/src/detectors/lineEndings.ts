import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { isLockfile, isTextLike, readTextFile } from "../utils.js";

const CRLF_SENSITIVE_EXTENSIONS = [
  ".bash",
  ".cjs",
  ".env",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
  ".py",
  ".sh",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml"
];

export const lineEndingsDetector: Detector = {
  code: "line-endings",
  name: "Line-ending consistency",
  description: "Checks for mixed CRLF and LF line endings in text files.",
  async run(context) {
    const issues: ScanIssue[] = [];
    let sawCrlf = false;
    let sawLf = false;

    for (const entry of context.entries) {
      if (!isTextLike(entry) || isLockfile(entry)) {
        continue;
      }

      const content = await readTextFile(entry, context.maxFileBytes);

      if (!content) {
        continue;
      }

      const hasCrlf = content.includes("\r\n");
      const hasLf = /(^|[^\r])\n/.test(content);

      sawCrlf = sawCrlf || hasCrlf;
      sawLf = sawLf || hasLf;

      if (hasCrlf && isCrlfSensitive(entry.relativePath)) {
        issues.push(
          createIssue({
            code: "LINE_ENDING_CRLF",
            detectorCode: "line-endings",
            title: "CRLF line endings in script or config",
            message:
              "This script or configuration file uses CRLF line endings, which can break shells, hooks, or agent-run commands.",
            severity: "medium",
            filePath: entry.relativePath,
            recommendation: "Normalize this file to LF line endings."
          })
        );
      }
    }

    if (sawCrlf && sawLf) {
      issues.unshift(
        createIssue({
          code: "LINE_ENDING_MIXED_REPO",
          detectorCode: "line-endings",
          title: "Repository has mixed line endings",
          message: "Both CRLF and LF line endings were detected across text files.",
          severity: "medium",
          recommendation:
            "Add or update .gitattributes and normalize text files consistently."
        })
      );
    }

    return issues;
  }
};

function isCrlfSensitive(relativePath: string): boolean {
  if (relativePath.startsWith(".git/hooks/") || relativePath.startsWith(".husky/")) {
    return true;
  }

  return CRLF_SENSITIVE_EXTENSIONS.some((extension) =>
    relativePath.toLowerCase().endsWith(extension)
  );
}
