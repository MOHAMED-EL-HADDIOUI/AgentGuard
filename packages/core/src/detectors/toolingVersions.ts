import { promises as fs } from "node:fs";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
import { getEntry, readTextFile } from "../utils.js";

interface PackageEngines {
  engines?: {
    node?: string;
    pnpm?: string;
  };
}

export const toolingVersionDetector: Detector = {
  code: "tooling-version",
  name: "Dependency and tooling version check",
  description: "Checks local Node and package-manager versions against project hints.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const packageJson = getEntry(context, "package.json");

    if (packageJson) {
      issues.push(...(await packageEngineIssues(packageJson, context.maxFileBytes)));
    }

    issues.push(
      ...(await versionFileIssues(
        [getEntry(context, ".node-version"), getEntry(context, ".nvmrc")].filter(
          (entry): entry is FileEntry => Boolean(entry)
        ),
        context.maxFileBytes
      ))
    );

    const toolVersions = getEntry(context, ".tool-versions");

    if (toolVersions) {
      issues.push(...(await toolVersionsIssues(toolVersions, context.maxFileBytes)));
    }

    return issues;
  }
};

async function packageEngineIssues(
  packageJson: FileEntry,
  maxBytes: number
): Promise<ScanIssue[]> {
  if (!packageJson.stat || packageJson.stat.size > maxBytes) {
    return [];
  }

  let packageData: PackageEngines;

  try {
    packageData = JSON.parse(
      await fs.readFile(packageJson.absolutePath, "utf8")
    ) as PackageEngines;
  } catch {
    return [
      createIssue({
        code: "TOOLING_PACKAGE_JSON_INVALID",
        detectorCode: "tooling-version",
        title: "package.json could not be parsed",
        message:
          "AgentGuard could not parse package.json, so package-manager and runtime constraints cannot be verified.",
        severity: "medium",
        filePath: packageJson.relativePath,
        recommendation: "Fix package.json syntax before running installs or agents."
      })
    ];
  }

  const issues: ScanIssue[] = [];
  const nodeRange = packageData.engines?.node;
  const pnpmRange = packageData.engines?.pnpm;

  if (nodeRange && !satisfiesSimpleRange(process.versions.node, nodeRange)) {
    issues.push(
      createIssue({
        code: "TOOLING_NODE_VERSION_MISMATCH",
        detectorCode: "tooling-version",
        title: "Local Node version does not satisfy package engines",
        message: "The current Node process does not satisfy package.json engines.node.",
        severity: "high",
        filePath: packageJson.relativePath,
        recommendation: "Switch to the Node version required by the repository.",
        metadata: {
          current: process.versions.node,
          expected: nodeRange
        }
      })
    );
  }

  const pnpmVersion = currentPnpmVersion();

  if (pnpmRange && pnpmVersion && !satisfiesSimpleRange(pnpmVersion, pnpmRange)) {
    issues.push(
      createIssue({
        code: "TOOLING_PNPM_VERSION_MISMATCH",
        detectorCode: "tooling-version",
        title: "Local pnpm version does not satisfy package engines",
        message: "The current pnpm version does not satisfy package.json engines.pnpm.",
        severity: "medium",
        filePath: packageJson.relativePath,
        recommendation: "Switch to the pnpm version required by the repository.",
        metadata: {
          current: pnpmVersion,
          expected: pnpmRange
        }
      })
    );
  }

  return issues;
}

async function versionFileIssues(
  entries: FileEntry[],
  maxBytes: number
): Promise<ScanIssue[]> {
  const versions: Array<{ file: string; version: string }> = [];

  for (const entry of entries) {
    const content = await readTextFile(entry, maxBytes);
    const version = normalizeVersion(content?.trim() ?? "");

    if (version) {
      versions.push({ file: entry.relativePath, version });
    }
  }

  if (new Set(versions.map((entry) => entry.version)).size < 2) {
    return [];
  }

  return [
    createIssue({
      code: "TOOLING_NODE_VERSION_FILES_CONFLICT",
      detectorCode: "tooling-version",
      title: "Node version files conflict",
      message:
        ".node-version and .nvmrc declare different Node versions, which can make agents and CI use different runtimes.",
      severity: "medium",
      recommendation: "Align Node version files to one expected runtime.",
      metadata: {
        declarations: versions
          .map((entry) => `${entry.file}:${entry.version}`)
          .join(", ")
      }
    })
  ];
}

async function toolVersionsIssues(
  entry: FileEntry,
  maxBytes: number
): Promise<ScanIssue[]> {
  const content = await readTextFile(entry, maxBytes);

  if (!content) {
    return [];
  }

  const nodeLine = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith("nodejs ") || line.startsWith("node "));

  if (!nodeLine) {
    return [];
  }

  const expected = normalizeVersion(nodeLine.split(/\s+/)[1] ?? "");

  if (!expected || normalizeVersion(process.versions.node) === expected) {
    return [];
  }

  return [
    createIssue({
      code: "TOOLING_TOOL_VERSIONS_NODE_MISMATCH",
      detectorCode: "tooling-version",
      title: "Local Node version differs from .tool-versions",
      message:
        "The current Node process does not match the Node version declared in .tool-versions.",
      severity: "medium",
      filePath: entry.relativePath,
      recommendation: "Switch to the Node version declared in .tool-versions.",
      metadata: {
        current: process.versions.node,
        expected
      }
    })
  ];
}

function currentPnpmVersion(): string | undefined {
  const userAgent = process.env["npm_config_user_agent"];
  const match = userAgent?.match(/pnpm\/([0-9.]+)/);
  return match?.[1];
}

function satisfiesSimpleRange(current: string, range: string): boolean {
  const trimmed = range.trim();

  if (!trimmed || trimmed === "*") {
    return true;
  }

  const comparators = trimmed.split(/\s+/).filter(Boolean);
  return comparators.every((comparator) => satisfiesComparator(current, comparator));
}

function satisfiesComparator(current: string, comparator: string): boolean {
  const match = comparator.match(/^(>=|>|<=|<|\^|~|=)?\s*v?(\d+(?:\.\d+){0,2})/);

  if (!match?.[2]) {
    return true;
  }

  const operator = match[1] ?? "=";
  const comparison = compareVersions(current, match[2]);

  if (operator === ">=" || operator === "^" || operator === "~") {
    return comparison >= 0;
  }

  if (operator === ">") {
    return comparison > 0;
  }

  if (operator === "<=") {
    return comparison <= 0;
  }

  if (operator === "<") {
    return comparison < 0;
  }

  return comparison === 0;
}

function compareVersions(left: string, right: string): number {
  const leftParts = parseVersion(left);
  const rightParts = parseVersion(right);

  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);

    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

function parseVersion(version: string): number[] {
  return normalizeVersion(version)
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

function normalizeVersion(version: string): string {
  return version.replace(/^v/, "").trim();
}
