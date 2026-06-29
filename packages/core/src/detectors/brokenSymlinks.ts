import { createIssue } from "../issue.js";
import type { Detector } from "../types.js";

export const brokenSymlinksDetector: Detector = {
  code: "broken-symlinks",
  name: "Broken symlinks",
  description: "Finds symlinks whose targets cannot be resolved.",
  run(context) {
    return context.entries
      .filter((entry) => entry.isBrokenSymlink)
      .map((entry) =>
        createIssue({
          code: "BROKEN_SYMLINK",
          detectorCode: "broken-symlinks",
          title: "Broken symlink",
          message:
            "A symbolic link points to a missing target. This often breaks cross-platform agent and CI runs.",
          severity: "medium",
          filePath: entry.relativePath,
          recommendation:
            "Restore the target, update the link, or remove the symlink if it is obsolete."
        })
      );
  }
};
