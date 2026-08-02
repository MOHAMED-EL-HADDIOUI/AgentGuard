import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
import { isTextLike } from "../utils.js";

const BINARY_SIZE_LIMIT = 50 * 1024 * 1024;
const TEXT_SIZE_LIMIT = 5 * 1024 * 1024;
const LARGE_FILE_EXTENSIONS = new Set([
  ".log",
  ".pcap",
  ".blob",
  ".bin",
  ".zip",
  ".tar",
  ".gz",
  ".7z",
  ".rar",
  ".iso",
  ".dmg",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".o",
  ".a",
  ".lib",
  ".pyc",
  ".pyd",
  ".whl",
  ".jar",
  ".war",
  ".nupkg",
  ".vsix",
  ".crx"
]);

export const largeFilesDetector: Detector = {
  code: "large-files",
  name: "Large file detector",
  description:
    "Flags files that are large enough to negatively impact AI agent context windows and tool performance.",
  run(context) {
    const issues: ScanIssue[] = [];

    for (const entry of context.entries) {
      if (entry.kind !== "file" || entry.stat === undefined) {
        continue;
      }

      const size = entry.stat.size;
      const ext = extname(entry.name);

      if (LARGE_FILE_EXTENSIONS.has(ext)) {
        if (size > BINARY_SIZE_LIMIT) {
          issues.push(largeFileIssue(entry, size, "binary artifact"));
        }

        continue;
      }

      if (isTextLike(entry) && size > TEXT_SIZE_LIMIT) {
        issues.push(largeFileIssue(entry, size, "text"));
      }
    }

    return issues;
  }
};

function extname(name: string): string {
  const dot = name.lastIndexOf(".");

  if (dot === -1) {
    return "";
  }

  return name.slice(dot).toLowerCase();
}

function largeFileIssue(entry: FileEntry, size: number, category: string): ScanIssue {
  return createIssue({
    code: "LARGE_FILE",
    detectorCode: "large-files",
    title: "Large file may impact agent performance",
    message: `A ${category} file of ${formatBytes(size)} may slow AI-agent tool calls and consume excessive context.`,
    severity: "medium",
    filePath: entry.relativePath,
    recommendation:
      "Exclude the file from agent context (via .gitignore or ignore patterns) or split it into smaller chunks.",
    metadata: {
      sizeBytes: size,
      category
    }
  });
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${bytes} B`;
}
