import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";

const WINDOWS_SAFE_PATH_LIMIT = 240;
const RESERVED_WINDOWS_NAMES = new Set([
  "aux",
  "clock$",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "con",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
  "nul",
  "prn"
]);
const RESERVED_CHARACTERS = /[<>:"|?*]/;

export const pathSafetyDetector: Detector = {
  code: "path-safety",
  name: "Path length and special character audit",
  description: "Finds paths that are likely to break on Windows or CI agents.",
  run(context) {
    const issues: ScanIssue[] = [];

    for (const entry of context.entries) {
      const absoluteLength = path.resolve(entry.absolutePath).length;

      if (absoluteLength >= WINDOWS_SAFE_PATH_LIMIT) {
        issues.push(
          createIssue({
            code: "PATH_TOO_LONG",
            detectorCode: "path-safety",
            title: "Path is close to the Windows MAX_PATH limit",
            message:
              "This path is long enough to fail in tools or shells that still use conservative Windows path limits.",
            severity: absoluteLength >= 260 ? "high" : "medium",
            filePath: entry.relativePath,
            recommendation:
              "Shorten the repository path or rename nested directories before running cross-platform agents.",
            metadata: {
              length: absoluteLength
            }
          })
        );
      }

      if (RESERVED_CHARACTERS.test(entry.relativePath)) {
        issues.push(
          createIssue({
            code: "PATH_RESERVED_CHARACTER",
            detectorCode: "path-safety",
            title: "Path contains a Windows-reserved character",
            message:
              "This file path contains characters that are invalid on Windows and can break checkouts or CI agents.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation: "Rename the file or directory to portable characters."
          })
        );
      }

      if (isReservedWindowsName(entry.name)) {
        issues.push(
          createIssue({
            code: "PATH_RESERVED_WINDOWS_NAME",
            detectorCode: "path-safety",
            title: "Path uses a Windows-reserved name",
            message:
              "This file or directory name is reserved by Windows and can break clones, tools, or agent file writes.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation: "Rename the file or directory to a portable name."
          })
        );
      }
    }

    return issues;
  }
};

function isReservedWindowsName(name: string): boolean {
  const withoutExtension = name.split(".")[0]?.toLowerCase();
  return Boolean(withoutExtension && RESERVED_WINDOWS_NAMES.has(withoutExtension));
}
