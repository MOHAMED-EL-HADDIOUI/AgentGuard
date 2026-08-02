import { promises as fs } from "node:fs";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanContext, ScanIssue } from "../types.js";
import { getEntry } from "../utils.js";

const LOCKFILES = [
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb"
];

export const lockfileDriftDetector: Detector = {
  code: "lockfile-drift",
  name: "Lockfile and node_modules drift",
  description:
    "Detects multiple lockfiles and package.json/node_modules drift against the active lockfile.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const lockfiles = LOCKFILES.map((name) => getEntry(context, name)).filter(
      (entry): entry is FileEntry => Boolean(entry)
    );

    if (lockfiles.length > 1) {
      issues.push(
        createIssue({
          code: "LOCKFILE_MULTIPLE",
          detectorCode: "lockfile-drift",
          title: "Multiple package manager lockfiles found",
          message:
            "More than one JavaScript package manager lockfile exists at the repository root.",
          severity: "high",
          recommendation:
            "Keep the lockfile for the intended package manager and remove the others after confirming the team standard.",
          metadata: {
            lockfiles: lockfiles.map((entry) => entry.name).join(", ")
          }
        })
      );
    }

    const packageJson = getEntry(context, "package.json");
    const activeLockfile = chooseActiveLockfile(lockfiles);

    if (packageJson && activeLockfile) {
      if (packageJson.lstat.mtimeMs > activeLockfile.lstat.mtimeMs + 1000) {
        issues.push(
          createIssue({
            code: "LOCKFILE_STALE",
            detectorCode: "lockfile-drift",
            title: "Lockfile is older than package.json",
            message:
              "package.json was modified after the active lockfile, so dependency resolution may be stale.",
            severity: "medium",
            filePath: activeLockfile.relativePath,
            recommendation:
              "Run the intended package manager install command to refresh the lockfile."
          })
        );
      }

      issues.push(
        ...(await dependencyDriftIssues(context, packageJson, activeLockfile))
      );
    }

    const nodeModules = getEntry(context, "node_modules");

    if (
      nodeModules &&
      activeLockfile &&
      nodeModules.lstat.mtimeMs < activeLockfile.lstat.mtimeMs - 1000
    ) {
      issues.push(
        createIssue({
          code: "NODE_MODULES_STALE",
          detectorCode: "lockfile-drift",
          title: "node_modules is older than the active lockfile",
          message:
            "node_modules appears older than the lockfile, which can produce different dependency trees locally and in CI.",
          severity: "medium",
          filePath: "node_modules",
          recommendation: "Reinstall dependencies with the intended package manager."
        })
      );
    }

    return issues;
  }
};

function chooseActiveLockfile(lockfiles: FileEntry[]): FileEntry | undefined {
  return (
    lockfiles.find((entry) => entry.name === "pnpm-lock.yaml") ??
    lockfiles.find((entry) => entry.name === "package-lock.json") ??
    lockfiles[0]
  );
}

async function dependencyDriftIssues(
  context: ScanContext,
  packageJson: FileEntry,
  lockfile: FileEntry
): Promise<ScanIssue[]> {
  const packageText = await fs.readFile(packageJson.absolutePath, "utf8");
  const packageData = JSON.parse(packageText) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  };
  const dependencies = [
    ...Object.keys(packageData.dependencies ?? {}),
    ...Object.keys(packageData.devDependencies ?? {}),
    ...Object.keys(packageData.optionalDependencies ?? {})
  ];

  if (dependencies.length === 0) {
    return [];
  }

  const lockfileText = await fs.readFile(lockfile.absolutePath, "utf8");

  return dependencies
    .filter((dependency) => {
      const escaped = dependency.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const depRegex = new RegExp(`\\b${escaped}\\b`);
      return !depRegex.test(lockfileText);
    })
    .slice(0, 10)
    .map((dependency) =>
      createIssue({
        code: "LOCKFILE_PACKAGE_DRIFT",
        detectorCode: "lockfile-drift",
        title: "Dependency is missing from active lockfile",
        message:
          "A dependency declared in package.json does not appear in the active lockfile.",
        severity: "medium",
        filePath: packageJson.relativePath,
        recommendation:
          "Run the intended package manager install command and commit the resulting lockfile.",
        metadata: {
          dependency,
          lockfile: lockfile.relativePath,
          root: context.displayRoot
        }
      })
    );
}
