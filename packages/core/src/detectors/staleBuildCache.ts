import { promises as fs } from "node:fs";
import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanContext, ScanIssue } from "../types.js";
import { getEntry, sourceFileEntries } from "../utils.js";

const CACHE_PATHS = [
  ".next",
  ".turbo",
  ".vite",
  ".parcel-cache",
  "dist",
  "build",
  "coverage",
  "tsconfig.tsbuildinfo"
];

export const staleBuildCacheDetector: Detector = {
  code: "stale-build-cache",
  name: "Stale build-cache detector",
  description: "Flags known build caches older than source files.",
  async run(context) {
    const sourceNewestMtime = newestSourceMtime(context);

    if (sourceNewestMtime === 0) {
      return [];
    }

    const cacheEntries = [
      ...CACHE_PATHS.map((relativePath) => getEntry(context, relativePath)),
      ...(await optionalCacheEntries(context))
    ].filter((entry): entry is FileEntry => Boolean(entry));

    const issues: ScanIssue[] = [];

    for (const entry of cacheEntries) {
      if (entry.lstat.mtimeMs >= sourceNewestMtime - 1000) {
        continue;
      }

      issues.push(
        createIssue({
          code: "STALE_BUILD_CACHE",
          detectorCode: "stale-build-cache",
          title: "Build cache is older than source files",
          message:
            "A known build cache predates source changes, which can cause agents or local dev servers to observe stale output.",
          severity: "low",
          filePath: entry.relativePath,
          recommendation:
            "Clear this cache before relying on generated output or dev-server state."
        })
      );
    }

    return issues;
  }
};

function newestSourceMtime(context: ScanContext): number {
  return sourceFileEntries(context).reduce(
    (newest, entry) => Math.max(newest, entry.lstat.mtimeMs),
    0
  );
}

async function optionalCacheEntries(context: ScanContext): Promise<FileEntry[]> {
  const paths = [path.join("node_modules", ".cache")];
  const entries: FileEntry[] = [];

  for (const relativePath of paths) {
    const absolutePath = path.join(context.root, relativePath);

    try {
      const lstat = await fs.lstat(absolutePath);
      entries.push({
        absolutePath,
        relativePath: relativePath.split(path.sep).join("/"),
        name: path.basename(relativePath),
        kind: lstat.isDirectory() ? "directory" : "other",
        lstat,
        stat: lstat,
        isBrokenSymlink: false
      });
    } catch {
      continue;
    }
  }

  return entries;
}
