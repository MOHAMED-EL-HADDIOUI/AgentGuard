import { promises as fs, type Stats } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { FileEntry, ScanContext } from "../src/types.js";
import {
  getEntry,
  isTextLike,
  normalizePathForMatch,
  readTextFile,
  sourceFileEntries
} from "../src/utils.js";
import { withFixtureRepo } from "./helpers.js";

function fakeEntry(overrides: Partial<FileEntry> & { name: string }): FileEntry {
  return {
    absolutePath: `/repo/${overrides.name}`,
    relativePath: overrides.name,
    kind: "file",
    lstat: {
      mode: 0o644,
      isFile: () => true,
      isDirectory: () => false,
      isSymbolicLink: () => false
    } as unknown as Stats,
    isBrokenSymlink: false,
    ...overrides
  };
}

function fakeContext(entries: FileEntry[]): ScanContext {
  return {
    root: "/repo",
    displayRoot: "/repo",
    platform: "linux",
    env: {},
    entries,
    maxFileBytes: 1024 * 1024,
    enableIoBenchmark: false
  };
}

describe("getEntry", () => {
  it("finds an entry by relative path", () => {
    const entries = [
      fakeEntry({ name: "src/index.ts" }),
      fakeEntry({ name: "package.json" })
    ];
    expect(getEntry(fakeContext(entries), "package.json")?.name).toBe("package.json");
  });

  it("returns undefined for missing path", () => {
    expect(getEntry(fakeContext([]), "missing.txt")).toBeUndefined();
  });
});

describe("normalizePathForMatch", () => {
  it("converts backslashes to forward slashes", () => {
    expect(normalizePathForMatch("src\\index.ts")).toBe("src/index.ts");
  });

  it("lowercases the path", () => {
    expect(normalizePathForMatch("SRC/Index.TS")).toBe("src/index.ts");
  });
});

describe("isTextLike", () => {
  it("returns true for known text extensions", () => {
    expect(isTextLike(fakeEntry({ name: "file.ts" }))).toBe(true);
    expect(isTextLike(fakeEntry({ name: "file.json" }))).toBe(true);
    expect(isTextLike(fakeEntry({ name: "Dockerfile" }))).toBe(true);
  });

  it("returns false for binary extensions", () => {
    expect(isTextLike(fakeEntry({ name: "file.png" }))).toBe(false);
    expect(isTextLike(fakeEntry({ name: "file.dll" }))).toBe(false);
  });

  it("returns false for directories", () => {
    expect(isTextLike(fakeEntry({ name: "src", kind: "directory" }))).toBe(false);
  });
});

describe("sourceFileEntries", () => {
  it("includes text files outside excluded dirs", () => {
    const entries = [
      fakeEntry({ name: "src/index.ts" }),
      fakeEntry({ name: "README.md" })
    ];
    const result = sourceFileEntries(fakeContext(entries));
    expect(result).toHaveLength(2);
  });

  it("excludes files in node_modules", () => {
    const entries = [
      fakeEntry({ name: "node_modules/foo/index.js" }),
      fakeEntry({ name: "src/index.ts" })
    ];
    const result = sourceFileEntries(fakeContext(entries));
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe("src/index.ts");
  });

  it("excludes lockfiles", () => {
    const entries = [
      fakeEntry({ name: "package-lock.json" }),
      fakeEntry({ name: "yarn.lock" })
    ];
    expect(sourceFileEntries(fakeContext(entries))).toHaveLength(0);
  });
});

describe("readTextFile", () => {
  it("returns null for entries without stat", async () => {
    const entry = fakeEntry({ name: "test.ts" });
    delete (entry as { stat?: unknown }).stat;
    expect(await readTextFile(entry, 1024)).toBeNull();
  });

  it("returns null for files exceeding maxBytes", async () => {
    const entry = fakeEntry({ name: "test.ts" });
    entry.stat = { size: 2000 } as Stats;
    expect(await readTextFile(entry, 1024)).toBeNull();
  });

  it("reads a real text file", async () => {
    await withFixtureRepo("utils-read", async (fixture) => {
      await fixture.write("hello.txt", "Hello, world!\n");
      const entry: FileEntry = {
        absolutePath: path.join(fixture.root, "hello.txt"),
        relativePath: "hello.txt",
        name: "hello.txt",
        kind: "file",
        lstat: await fs.lstat(path.join(fixture.root, "hello.txt")),
        stat: await fs.stat(path.join(fixture.root, "hello.txt")),
        isBrokenSymlink: false
      };
      const content = await readTextFile(entry, 1024);
      expect(content).toBe("Hello, world!\n");
    });
  });

  it("returns null for binary files containing null bytes", async () => {
    await withFixtureRepo("utils-binary", async (fixture) => {
      const binaryPath = path.join(fixture.root, "binary.bin");
      await fs.writeFile(binaryPath, Buffer.from([0x00, 0x48, 0x69]));
      const entry: FileEntry = {
        absolutePath: binaryPath,
        relativePath: "binary.bin",
        name: "binary.bin",
        kind: "file",
        lstat: await fs.lstat(binaryPath),
        stat: await fs.stat(binaryPath),
        isBrokenSymlink: false
      };
      expect(await readTextFile(entry, 1024)).toBeNull();
    });
  });
});
