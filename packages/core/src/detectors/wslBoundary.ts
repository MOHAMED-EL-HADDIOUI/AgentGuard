import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { normalizePathForMatch } from "../utils.js";

export const wslBoundaryDetector: Detector = {
  code: "wsl-boundary",
  name: "WSL to Windows boundary detector",
  description: "Flags WSL repos accessed through the slow Windows mount boundary.",
  run(context) {
    const issues: ScanIssue[] = [];
    const root = normalizePathForMatch(context.displayRoot);

    if (
      (context.platform === "linux" || context.env["WSL_DISTRO_NAME"]) &&
      /^\/mnt\/[a-z](\/|$)/i.test(root)
    ) {
      issues.push(
        createIssue({
          code: "WSL_WINDOWS_MOUNT",
          detectorCode: "wsl-boundary",
          title: "Repository is on a Windows-mounted WSL path",
          message:
            "The project appears to be under /mnt/<drive>, where WSL file I/O and permissions can be slow or inconsistent for coding agents.",
          severity: "high",
          recommendation:
            "Move the repository into the native WSL filesystem, such as ~/code/project.",
          metadata: {
            path: context.displayRoot
          }
        })
      );
    }

    if (
      context.platform === "win32" &&
      (root.startsWith("//wsl$/") || root.startsWith("//wsl.localhost/"))
    ) {
      issues.push(
        createIssue({
          code: "WINDOWS_WSL_UNC",
          detectorCode: "wsl-boundary",
          title: "Repository is accessed through a WSL UNC path",
          message:
            "The project appears to be accessed from Windows through a WSL network path, which can cause path and permission mismatches.",
          severity: "medium",
          recommendation:
            "Open the project from inside WSL or move it to a native Windows development path.",
          metadata: {
            path: context.displayRoot
          }
        })
      );
    }

    return issues;
  }
};
