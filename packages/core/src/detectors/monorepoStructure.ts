import { promises as fs } from "node:fs";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";

interface PackageManifest {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

export const monorepoStructureDetector: Detector = {
  code: "monorepo-structure",
  name: "Monorepo structure validator",
  description:
    "Checks nested Git repos, duplicate package names, and dependency version conflicts.",
  async run(context) {
    const issues: ScanIssue[] = [];

    for (const entry of context.entries) {
      if (entry.name === ".git" && entry.relativePath !== ".git") {
        issues.push(
          createIssue({
            code: "MONOREPO_NESTED_GIT",
            detectorCode: "monorepo-structure",
            title: "Nested .git directory found",
            message:
              "Nested Git repositories can make agents scan, edit, or commit the wrong project boundary.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation:
              "Convert the nested checkout to a submodule intentionally or remove the embedded .git directory."
          })
        );
      }
    }

    const manifests = await readPackageManifests(context.entries, context.maxFileBytes);
    issues.push(...duplicatePackageIssues(manifests));
    issues.push(...dependencyConflictIssues(manifests));

    return issues;
  }
};

async function readPackageManifests(
  entries: FileEntry[],
  maxBytes: number
): Promise<Array<{ entry: FileEntry; manifest: PackageManifest }>> {
  const manifests: Array<{ entry: FileEntry; manifest: PackageManifest }> = [];

  for (const entry of entries) {
    if (
      entry.name !== "package.json" ||
      !entry.stat ||
      entry.stat.size > maxBytes ||
      entry.relativePath.includes("/node_modules/")
    ) {
      continue;
    }

    try {
      const manifest = JSON.parse(
        await fs.readFile(entry.absolutePath, "utf8")
      ) as PackageManifest;
      manifests.push({ entry, manifest });
    } catch {
      manifests.push({ entry, manifest: {} });
    }
  }

  return manifests;
}

function duplicatePackageIssues(
  manifests: Array<{ entry: FileEntry; manifest: PackageManifest }>
): ScanIssue[] {
  const byName = new Map<string, string[]>();

  for (const { entry, manifest } of manifests) {
    if (!manifest.name) {
      continue;
    }

    const paths = byName.get(manifest.name) ?? [];
    paths.push(entry.relativePath);
    byName.set(manifest.name, paths);
  }

  return [...byName.entries()]
    .filter(([, paths]) => paths.length > 1)
    .map(([name, paths]) => {
      const filePath = paths[0] ?? "package.json";

      return createIssue({
        code: "MONOREPO_DUPLICATE_PACKAGE_NAME",
        detectorCode: "monorepo-structure",
        title: "Duplicate package name in workspace",
        message:
          "Two package.json files declare the same package name, which can confuse package managers and agents.",
        severity: "high",
        filePath,
        recommendation:
          "Give each package a unique name or remove the duplicate package.",
        metadata: {
          packageName: name,
          paths: paths.join(", ")
        }
      });
    });
}

function dependencyConflictIssues(
  manifests: Array<{ entry: FileEntry; manifest: PackageManifest }>
): ScanIssue[] {
  const versionsByDependency = new Map<string, Map<string, string[]>>();

  for (const { entry, manifest } of manifests) {
    for (const [dependency, version] of manifestDependencies(manifest)) {
      if (version.startsWith("workspace:") || version.startsWith("file:")) {
        continue;
      }

      const versions =
        versionsByDependency.get(dependency) ?? new Map<string, string[]>();
      const paths = versions.get(version) ?? [];
      paths.push(entry.relativePath);
      versions.set(version, paths);
      versionsByDependency.set(dependency, versions);
    }
  }

  const issues: ScanIssue[] = [];

  for (const [dependency, versions] of versionsByDependency.entries()) {
    if (versions.size < 2) {
      continue;
    }

    issues.push(
      createIssue({
        code: "MONOREPO_DEPENDENCY_VERSION_CONFLICT",
        detectorCode: "monorepo-structure",
        title: "Dependency version conflict across packages",
        message:
          "Workspace packages depend on different versions of the same dependency.",
        severity: "medium",
        recommendation:
          "Align dependency versions or document why the packages intentionally differ.",
        metadata: {
          dependency,
          versions: [...versions.keys()].join(", ")
        }
      })
    );
  }

  return issues.slice(0, 20);
}

function manifestDependencies(manifest: PackageManifest): Array<[string, string]> {
  return [
    ...Object.entries(manifest.dependencies ?? {}),
    ...Object.entries(manifest.devDependencies ?? {}),
    ...Object.entries(manifest.optionalDependencies ?? {}),
    ...Object.entries(manifest.peerDependencies ?? {})
  ];
}
