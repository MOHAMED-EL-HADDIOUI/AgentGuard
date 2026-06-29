import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";

const LOCK_MARKERS = [
  ".agentguard-av-lock",
  ".defender-lock",
  ".av-lock",
  "antivirus.lock"
];

export const antivirusDetector: Detector = {
  code: "antivirus",
  name: "Antivirus interference detector",
  description:
    "Reports explicit file-lock evidence commonly caused by real-time scanners.",
  run(context) {
    const issues: ScanIssue[] = [];
    const envSignal = context.env["AGENTGUARD_AV_INTERFERENCE"];

    if (envSignal === "1" || envSignal === "true") {
      issues.push(
        createIssue({
          code: "ANTIVIRUS_INTERFERENCE_SIGNAL",
          detectorCode: "antivirus",
          title: "Antivirus interference signal is present",
          message:
            "The environment indicates real-time antivirus scanning has interfered with build or agent files.",
          severity: "medium",
          recommendation:
            "Add documented exclusions for dependency, build-cache, and temporary directories after confirming with your security policy."
        })
      );
    }

    for (const entry of context.entries) {
      const lowerName = entry.name.toLowerCase();

      if (!LOCK_MARKERS.includes(lowerName) && !lowerName.endsWith(".avlock")) {
        continue;
      }

      issues.push(
        createIssue({
          code: "ANTIVIRUS_LOCK_MARKER",
          detectorCode: "antivirus",
          title: "Antivirus lock marker found",
          message:
            "A file-lock marker associated with antivirus or endpoint security interference exists in the repository.",
          severity: "medium",
          filePath: entry.relativePath,
          recommendation:
            "Close tools holding the file, verify endpoint security exclusions, then remove the stale marker."
        })
      );
    }

    return issues;
  }
};
