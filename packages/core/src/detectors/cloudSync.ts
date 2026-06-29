import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { normalizePathForMatch } from "../utils.js";

const CLOUD_SEGMENTS = [
  "onedrive",
  "dropbox",
  "google drive",
  "googledrive",
  "icloud drive",
  "iclouddrive",
  "creative cloud files"
];

const CLOUD_ENV_KEYS = [
  "OneDrive",
  "OneDriveCommercial",
  "OneDriveConsumer",
  "DROPBOX_PATH",
  "GOOGLE_DRIVE_PATH",
  "ICLOUD_DRIVE_PATH"
];

export const cloudSyncDetector: Detector = {
  code: "cloud-sync",
  name: "Cloud-sync corruption detector",
  description: "Flags repos under sync-managed folders and sync artifact files.",
  run(context) {
    const issues: ScanIssue[] = [];
    const rootMatch = cloudRootMatch(context.displayRoot, context.env);

    if (rootMatch) {
      issues.push(
        createIssue({
          code: "CLOUD_SYNC_REPO",
          detectorCode: "cloud-sync",
          title: "Repository is inside a cloud-sync folder",
          message:
            "This project path appears to be managed by cloud-sync software, which can lock files or replay partial writes during agent tool calls.",
          severity: "high",
          recommendation:
            "Move the repository to a non-synced development folder before running coding agents.",
          metadata: {
            provider: rootMatch
          }
        })
      );
    }

    for (const entry of context.entries) {
      const artifact = syncArtifactReason(entry.name);

      if (!artifact) {
        continue;
      }

      issues.push(
        createIssue({
          code: "CLOUD_SYNC_ARTIFACT",
          detectorCode: "cloud-sync",
          title: "Cloud-sync artifact found",
          message:
            "A file that looks like a cloud-sync conflict or partial-download artifact is present in the repository.",
          severity: "medium",
          filePath: entry.relativePath,
          recommendation:
            "Resolve the sync conflict outside the repo and remove the artifact after confirming the intended file contents.",
          metadata: {
            artifact
          }
        })
      );
    }

    return issues;
  }
};

function cloudRootMatch(root: string, env: NodeJS.ProcessEnv): string | undefined {
  const normalizedRoot = normalizePathForMatch(root);
  const segments = normalizedRoot
    .split(/[/:]+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  const segmentMatch = segments.find((segment) =>
    CLOUD_SEGMENTS.some(
      (cloudSegment) =>
        segment === cloudSegment || segment.startsWith(`${cloudSegment} - `)
    )
  );

  if (segmentMatch) {
    return segmentMatch;
  }

  for (const key of CLOUD_ENV_KEYS) {
    const value = env[key];

    if (!value) {
      continue;
    }

    const cloudPath = normalizePathForMatch(path.resolve(value));

    if (normalizedRoot === cloudPath || normalizedRoot.startsWith(`${cloudPath}/`)) {
      return key;
    }
  }

  return undefined;
}

function syncArtifactReason(name: string): string | undefined {
  const lowerName = name.toLowerCase();

  if (lowerName.endsWith(".icloud")) {
    return "icloud-placeholder";
  }

  if (lowerName.endsWith(".download") || lowerName.endsWith(".partial")) {
    return "partial-download";
  }

  if (lowerName.startsWith("~$")) {
    return "office-lock-file";
  }

  if (lowerName.includes("conflicted copy") || lowerName.includes("conflict copy")) {
    return "conflicted-copy";
  }

  if (lowerName.endsWith(".dropbox.attr")) {
    return "dropbox-attribute-file";
  }

  return undefined;
}
