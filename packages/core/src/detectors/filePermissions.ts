import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { readTextFile } from "../utils.js";

const SCRIPT_EXTENSIONS = [".bash", ".cmd", ".ps1", ".sh"];
const EXECUTABLE_TEXT_EXTENSIONS = [
  ".env",
  ".json",
  ".md",
  ".toml",
  ".txt",
  ".yaml",
  ".yml"
];

export const filePermissionsDetector: Detector = {
  code: "file-permissions",
  name: "File permission and executable-bit audit",
  description: "Checks scripts and config files for suspicious executable bits.",
  async run(context) {
    if (context.platform === "win32") {
      return [];
    }

    const issues: ScanIssue[] = [];

    for (const entry of context.entries) {
      if (entry.kind !== "file") {
        continue;
      }

      const executable = (entry.lstat.mode & 0o111) !== 0;
      const scriptLike = await isScriptLike(entry.relativePath, async () =>
        readTextFile(entry, Math.min(context.maxFileBytes, 4096))
      );

      if (scriptLike && !executable) {
        issues.push(
          createIssue({
            code: "SCRIPT_NOT_EXECUTABLE",
            detectorCode: "file-permissions",
            title: "Script is missing the executable bit",
            message:
              "This script is likely invoked directly, but Unix-like shells cannot execute it without an executable bit.",
            severity: "medium",
            filePath: entry.relativePath,
            recommendation: "Run chmod +x on this script and commit the mode change."
          })
        );
      }

      if (executable && isExecutableConfig(entry.relativePath)) {
        issues.push(
          createIssue({
            code: "CONFIG_UNEXPECTED_EXECUTABLE",
            detectorCode: "file-permissions",
            title: "Config or documentation file is executable",
            message:
              "Executable permissions on config and documentation files are usually accidental and can create noisy cross-platform diffs.",
            severity: "low",
            filePath: entry.relativePath,
            recommendation:
              "Remove the executable bit unless this file is intentionally runnable."
          })
        );
      }
    }

    return issues;
  }
};

async function isScriptLike(
  relativePath: string,
  read: () => Promise<string | null>
): Promise<boolean> {
  const lowerPath = relativePath.toLowerCase();

  if (
    lowerPath.startsWith("scripts/") ||
    lowerPath.startsWith("bin/") ||
    SCRIPT_EXTENSIONS.some((extension) => lowerPath.endsWith(extension))
  ) {
    return true;
  }

  const content = await read();
  return content?.startsWith("#!") ?? false;
}

function isExecutableConfig(relativePath: string): boolean {
  const lowerPath = relativePath.toLowerCase();
  return EXECUTABLE_TEXT_EXTENSIONS.some((extension) => lowerPath.endsWith(extension));
}
