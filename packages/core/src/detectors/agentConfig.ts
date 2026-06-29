import { promises as fs } from "node:fs";
import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
import { getEntry, readTextFile } from "../utils.js";

const AGENT_RULE_FILES = ["CLAUDE.md", ".clauderc", ".cursorrules", ".windsurfrules"];
const JSON_CONFIG_FILES = [
  ".clauderc",
  ".mcp.json",
  "mcp.json",
  ".cursor/mcp.json",
  ".cursor/settings.json",
  ".windsurf/mcp.json"
];

export const agentConfigDetector: Detector = {
  code: "agent-config",
  name: "AI-agent config sanity checker",
  description:
    "Validates common AI-agent config files for syntax errors and broken local paths.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const presentRuleFiles = AGENT_RULE_FILES.map((name) =>
      getEntry(context, name)
    ).filter((entry): entry is FileEntry => Boolean(entry));

    if (presentRuleFiles.length > 2) {
      issues.push(
        createIssue({
          code: "AGENT_CONFIG_MULTIPLE_RULE_FILES",
          detectorCode: "agent-config",
          title: "Multiple AI-agent rule files found",
          message:
            "Several agent instruction files exist, which can create conflicting guidance across tools.",
          severity: "low",
          recommendation:
            "Keep tool-specific files aligned or consolidate shared instructions in one canonical document.",
          metadata: {
            files: presentRuleFiles.map((entry) => entry.relativePath).join(", ")
          }
        })
      );
    }

    for (const entry of JSON_CONFIG_FILES.map((name) => getEntry(context, name)).filter(
      (candidate): candidate is FileEntry => Boolean(candidate)
    )) {
      const content = await readTextFile(entry, context.maxFileBytes);

      if (!content) {
        continue;
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(content);
      } catch {
        issues.push(
          createIssue({
            code: "AGENT_CONFIG_INVALID_JSON",
            detectorCode: "agent-config",
            title: "AI-agent JSON config is invalid",
            message: "This agent configuration file could not be parsed as JSON.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation: "Fix the JSON syntax before relying on this agent config."
          })
        );
        continue;
      }

      for (const brokenPath of await brokenPathReferences(context.root, parsed)) {
        issues.push(
          createIssue({
            code: "AGENT_CONFIG_BROKEN_PATH",
            detectorCode: "agent-config",
            title: "AI-agent config references a missing path",
            message:
              "A path-like value in an agent configuration file does not exist from the repository root.",
            severity: "medium",
            filePath: entry.relativePath,
            recommendation:
              "Update the config path or restore the referenced file/directory.",
            metadata: {
              path: brokenPath
            }
          })
        );
      }
    }

    return issues;
  }
};

async function brokenPathReferences(root: string, value: unknown): Promise<string[]> {
  const candidates = pathCandidates(value);
  const broken: string[] = [];

  for (const candidate of candidates) {
    const absolutePath = path.resolve(root, candidate);

    if (!isInsideRoot(root, absolutePath)) {
      continue;
    }

    try {
      await fs.access(absolutePath);
    } catch {
      broken.push(candidate);
    }
  }

  return broken;
}

function pathCandidates(value: unknown, key = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => pathCandidates(item, key));
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  const candidates: string[] = [];

  for (const [childKey, childValue] of Object.entries(value)) {
    if (
      typeof childValue === "string" &&
      isPathKey(childKey) &&
      isLocalPath(childValue)
    ) {
      candidates.push(childValue);
    } else {
      candidates.push(...pathCandidates(childValue, childKey));
    }
  }

  return candidates.filter((candidate) => candidate.length > 0 && key !== "env");
}

function isPathKey(key: string): boolean {
  const lowerKey = key.toLowerCase();
  return (
    lowerKey === "path" ||
    lowerKey === "cwd" ||
    lowerKey.endsWith("path") ||
    lowerKey.endsWith("dir") ||
    lowerKey.endsWith("file")
  );
}

function isLocalPath(value: string): boolean {
  return (
    value.startsWith("./") ||
    value.startsWith("../") ||
    value.startsWith("/") ||
    value.startsWith(".\\") ||
    value.startsWith("..\\")
  );
}

function isInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}
