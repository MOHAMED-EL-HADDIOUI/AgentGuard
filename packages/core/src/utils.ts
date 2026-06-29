import { promises as fs } from "node:fs";
import path from "node:path";

import type { FileEntry, ScanContext } from "./types.js";

const TEXT_EXTENSIONS = new Set([
  ".c",
  ".conf",
  ".config",
  ".css",
  ".env",
  ".graphql",
  ".h",
  ".html",
  ".ini",
  ".js",
  ".json",
  ".jsx",
  ".mjs",
  ".md",
  ".mts",
  ".py",
  ".rb",
  ".rs",
  ".sh",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml"
]);

const TEXT_FILE_NAMES = new Set([
  ".cursorrules",
  ".env",
  ".env.example",
  ".gitattributes",
  ".gitignore",
  ".npmrc",
  ".windsurfrules",
  "CLAUDE.md",
  "Dockerfile",
  "Makefile"
]);

export function getEntry(context: ScanContext, relativePath: string) {
  return context.entries.find((entry) => entry.relativePath === relativePath);
}

export function normalizePathForMatch(value: string): string {
  return value.replaceAll("\\", "/").toLowerCase();
}

export function isTextLike(entry: FileEntry): boolean {
  if (entry.kind !== "file" && entry.kind !== "symlink") {
    return false;
  }

  if (TEXT_FILE_NAMES.has(entry.name)) {
    return true;
  }

  return TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase());
}

export function isLockfile(entry: FileEntry): boolean {
  return [
    "bun.lock",
    "bun.lockb",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock"
  ].includes(entry.name);
}

export async function readTextFile(
  entry: FileEntry,
  maxBytes: number
): Promise<string | null> {
  if (!entry.stat || entry.stat.size > maxBytes) {
    return null;
  }

  const buffer = await fs.readFile(entry.absolutePath);

  if (buffer.includes(0)) {
    return null;
  }

  return buffer.toString("utf8");
}

export function sourceFileEntries(context: ScanContext): FileEntry[] {
  return context.entries.filter((entry) => {
    if (entry.kind !== "file" || !isTextLike(entry) || isLockfile(entry)) {
      return false;
    }

    const pathForMatch = normalizePathForMatch(entry.relativePath);
    return ![
      "/node_modules/",
      "/.git/",
      "/.next/",
      "/.turbo/",
      "/dist/",
      "/build/",
      "/coverage/"
    ].some((segment) => `/${pathForMatch}`.includes(segment));
  });
}
