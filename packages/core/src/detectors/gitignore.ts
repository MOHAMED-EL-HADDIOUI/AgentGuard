import { promises as fs } from "node:fs";

import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { getEntry } from "../utils.js";

const COMMON_AGENT_ARTIFACTS = [
  ".env",
  ".env.local",
  ".env.*.local",
  "node_modules/",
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
];

export const gitignoreDetector: Detector = {
  code: "gitignore",
  name: ".gitignore analysis",
  description:
    "Checks that .gitignore exists and covers common agent-artifact and platform patterns.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const gitignore = getEntry(context, ".gitignore");

    if (!gitignore) {
      issues.push(
        createIssue({
          code: "GITIGNORE_MISSING",
          detectorCode: "gitignore",
          title: "No .gitignore file found",
          message:
            "The repository lacks a .gitignore file, making accidental commits of agent artifacts and secrets more likely.",
          severity: "high",
          recommendation:
            "Create a .gitignore that covers environment files, build outputs, cache directories, and platform artifacts."
        })
      );
      return issues;
    }

    const content = await fs.readFile(gitignore.absolutePath, "utf8");

    if (isGitignoreTooPermissive(content)) {
      issues.push(
        createIssue({
          code: "GITIGNORE_TOO_PERMISSIVE",
          detectorCode: "gitignore",
          title: ".gitignore may be too permissive",
          message:
            "The .gitignore file appears to blanket-ignore many file types without project-specific entries.",
          severity: "low",
          filePath: ".gitignore",
          recommendation:
            "Review the .gitignore to ensure it is specific to the project's needs."
        })
      );
    }

    const missing = COMMON_AGENT_ARTIFACTS.filter(
      (pattern) => !isPatternPresent(content, pattern)
    );

    if (missing.length > 3) {
      issues.push(
        createIssue({
          code: "GITIGNORE_MISSING_AGENT_PATTERNS",
          detectorCode: "gitignore",
          title: ".gitignore is missing several common agent-artifact patterns",
          message: `Several patterns that could impact AI-agent security or performance are not ignored: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ` and ${missing.length - 6} more` : ""}.`,
          severity: "medium",
          filePath: ".gitignore",
          recommendation:
            "Add entries for environment files, build outputs, and cache directories commonly accessed by AI agents.",
          metadata: {
            missingPatterns: missing.join(", ")
          }
        })
      );
    }

    return issues;
  }
};

function isPatternPresent(content: string, pattern: string): boolean {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`^${escaped.replace(/\\\*/g, ".*")}$`, "m");
  return regex.test(content);
}

function isGitignoreTooPermissive(content: string): boolean {
  const wildcardLines = content
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("*") && !line.startsWith("#"));

  return wildcardLines.length > 3;
}
