import { promises as fs, type Stats } from "node:fs";
import path from "node:path";

import type { FileEntry, FileKind, ScanContext, ScanOptions } from "./types.js";

const DEFAULT_MAX_FILE_BYTES = 1024 * 1024;
const NO_DESCEND_DIRS = new Set([
  "node_modules",
  ".next",
  ".turbo",
  "dist",
  "build",
  "coverage",
  "out",
  ".parcel-cache"
]);

export async function createScanContext(options: ScanOptions): Promise<ScanContext> {
  const root = path.resolve(options.root);
  await fs.stat(root);

  return {
    root,
    displayRoot: options.detectionRoot ?? root,
    platform: options.platform ?? process.platform,
    env: options.env ?? process.env,
    entries: await collectEntries(root),
    maxFileBytes: options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    enableIoBenchmark: options.enableIoBenchmark ?? true
  };
}

async function collectEntries(root: string): Promise<FileEntry[]> {
  const entries: FileEntry[] = [];

  async function walk(directory: string): Promise<void> {
    let names: string[];

    try {
      names = await fs.readdir(directory);
    } catch {
      return;
    }

    for (const name of names) {
      const absolutePath = path.join(directory, name);
      const relativePath = toRelativePath(root, absolutePath);
      const entry = await toFileEntry(absolutePath, relativePath, name);

      if (!entry) {
        continue;
      }

      entries.push(entry);

      if (entry.kind !== "directory") {
        continue;
      }

      if (relativePath === ".git") {
        await walk(path.join(absolutePath, "hooks"));
        continue;
      }

      if (shouldDescend(name, relativePath)) {
        await walk(absolutePath);
      }
    }
  }

  await walk(root);
  return entries;
}

async function toFileEntry(
  absolutePath: string,
  relativePath: string,
  name: string
): Promise<FileEntry | null> {
  try {
    const lstat = await fs.lstat(absolutePath);
    let stat = lstat;
    let isBrokenSymlink = false;

    if (lstat.isSymbolicLink()) {
      try {
        stat = await fs.stat(absolutePath);
      } catch {
        isBrokenSymlink = true;
      }
    }

    const kind = toFileKind(lstat, stat);
    const entry: FileEntry = {
      absolutePath,
      relativePath,
      name,
      kind,
      lstat,
      isBrokenSymlink
    };

    if (!isBrokenSymlink) {
      entry.stat = stat;
    }

    return entry;
  } catch {
    return null;
  }
}

function toFileKind(lstat: Stats, stat: Stats) {
  if (lstat.isSymbolicLink()) {
    return "symlink" satisfies FileKind;
  }

  if (stat.isDirectory()) {
    return "directory" satisfies FileKind;
  }

  if (stat.isFile()) {
    return "file" satisfies FileKind;
  }

  return "other" satisfies FileKind;
}

function shouldDescend(name: string, relativePath: string): boolean {
  if (NO_DESCEND_DIRS.has(name)) {
    return false;
  }

  return !relativePath.endsWith("/__pycache__");
}

function toRelativePath(root: string, absolutePath: string): string {
  const relativePath = path.relative(root, absolutePath);
  return relativePath.split(path.sep).join("/");
}
