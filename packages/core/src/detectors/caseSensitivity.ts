import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";

export const caseSensitivityDetector: Detector = {
  code: "case-sensitivity",
  name: "Case-sensitivity mismatch detector",
  description: "Finds files that differ only by case.",
  run(context) {
    const byLowerPath = new Map<string, string[]>();

    for (const entry of context.entries) {
      const key = entry.relativePath.toLowerCase();
      const matches = byLowerPath.get(key) ?? [];
      matches.push(entry.relativePath);
      byLowerPath.set(key, matches);
    }

    const issues: ScanIssue[] = [];

    for (const matches of byLowerPath.values()) {
      const unique = [...new Set(matches)];

      if (unique.length < 2) {
        continue;
      }

      const filePath = unique[0] ?? "repository";

      issues.push(
        createIssue({
          code: "CASE_COLLISION",
          detectorCode: "case-sensitivity",
          title: "Files differ only by case",
          message:
            "Case-only path differences can collapse on case-insensitive filesystems and confuse agents, CI, or package resolution.",
          severity: "high",
          filePath,
          recommendation:
            "Rename one side of the collision so every path is unique when lowercased.",
          metadata: {
            paths: unique.join(", ")
          }
        })
      );
    }

    return issues;
  }
};
