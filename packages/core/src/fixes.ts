import { promises as fs } from "node:fs";
import path from "node:path";

import type {
  AppliedFix,
  ApplyFixOptions,
  FixAction,
  FixPlan,
  ScanIssue,
  ScanResult
} from "./types.js";

const BASELINE_GITATTRIBUTES = `* text=auto eol=lf

*.bat text eol=crlf
*.cmd text eol=crlf
*.ps1 text eol=crlf
`;

const BASELINE_EDITORCONFIG = `root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
`;

export function createFixPlan(result: ScanResult): FixPlan {
  return {
    root: result.root,
    actions: dedupeActions(result.issues.flatMap((issue) => actionsForIssue(issue)))
  };
}

export async function applyFixes(options: ApplyFixOptions): Promise<AppliedFix[]> {
  const results: AppliedFix[] = [];

  for (const action of options.actions) {
    if (action.safety === "manual") {
      results.push({
        actionId: action.id,
        status: "manual",
        message: action.description
      });
      continue;
    }

    if (action.safety === "confirmation-required" && !options.confirm) {
      results.push({
        actionId: action.id,
        status: "skipped",
        message: "Skipped because this action requires explicit confirmation."
      });
      continue;
    }

    if (options.dryRun) {
      results.push({
        actionId: action.id,
        status: "dry-run",
        message: action.description
      });
      continue;
    }

    try {
      results.push(await applyAction(options.root, action));
    } catch (error) {
      results.push({
        actionId: action.id,
        status: "failed",
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return results;
}

function actionsForIssue(issue: ScanIssue): FixAction[] {
  const filePath = issue.filePath;

  switch (issue.code) {
    case "LINE_ENDING_MIXED_REPO":
      return [
        writeFileAction(
          "write-gitattributes",
          issue.code,
          ".gitattributes",
          BASELINE_GITATTRIBUTES,
          "Generate a baseline .gitattributes with LF defaults."
        ),
        writeFileAction(
          "write-editorconfig",
          issue.code,
          ".editorconfig",
          BASELINE_EDITORCONFIG,
          "Generate a baseline .editorconfig with LF defaults."
        )
      ];
    case "LINE_ENDING_CRLF":
    case "GIT_HOOK_CRLF":
      return filePath
        ? [
            {
              id: `normalize-line-endings:${filePath}`,
              issueCode: issue.code,
              title: "Normalize line endings",
              description: `Convert ${filePath} from CRLF to LF.`,
              operation: "normalize-line-endings",
              safety: "confirmation-required",
              filePath
            }
          ]
        : [];
    case "GIT_HOOK_NOT_EXECUTABLE":
    case "SCRIPT_NOT_EXECUTABLE":
      return filePath
        ? [
            {
              id: `chmod-executable:${filePath}`,
              issueCode: issue.code,
              title: "Set executable bit",
              description: `Mark ${filePath} executable.`,
              operation: "chmod-executable",
              safety: "safe",
              filePath
            }
          ]
        : [];
    case "STALE_BUILD_CACHE":
      return filePath
        ? [
            {
              id: `clear-cache:${filePath}`,
              issueCode: issue.code,
              title: "Clear stale build cache",
              description: `Remove ${filePath} so tooling can regenerate it.`,
              operation: "clear-cache",
              safety: "confirmation-required",
              filePath
            }
          ]
        : [];
    case "BROKEN_SYMLINK":
    case "CLOUD_SYNC_ARTIFACT":
    case "ANTIVIRUS_LOCK_MARKER":
      return filePath
        ? [
            {
              id: `remove-file:${filePath}`,
              issueCode: issue.code,
              title: "Remove stale artifact",
              description: `Remove ${filePath} after confirming it is not needed.`,
              operation: "remove-file",
              safety: "confirmation-required",
              filePath
            }
          ]
        : [];
    case "GIT_HOOKS_NOT_INSTALLED":
    case "GIT_HOOK_MISSING_HUSKY_SH":
      return [
        manualAction(
          "reinstall-git-hooks",
          issue.code,
          "Reinstall Git hooks",
          "Run the repository hook installation command, usually `pnpm prepare`, `npm run prepare`, or the documented Husky/Lefthook setup command."
        )
      ];
    case "LOCKFILE_STALE":
    case "LOCKFILE_PACKAGE_DRIFT":
    case "NODE_MODULES_STALE":
      return [
        manualAction(
          "refresh-lockfile",
          issue.code,
          "Refresh dependency install",
          "Run the intended package manager install command and review lockfile changes before committing."
        )
      ];
    case "SECRET_ENV_FILE":
    case "SECRET_PATTERN":
      return [
        manualAction(
          "clean-secret",
          issue.code,
          "Remove and rotate secret material",
          "Move secrets out of the repository, rotate real credentials, and clean Git history only after explicit review."
        )
      ];
    case "CLOUD_SYNC_REPO":
    case "WSL_WINDOWS_MOUNT":
    case "WINDOWS_WSL_UNC":
      return [
        manualAction(
          "migrate-repository",
          issue.code,
          "Migrate repository path",
          "Copy the repository to a native, non-synced development folder, verify the copy, then archive the old folder."
        )
      ];
    default:
      return issue.recommendation
        ? [
            manualAction(
              `manual:${issue.code}:${filePath ?? "repo"}`,
              issue.code,
              issue.title,
              issue.recommendation
            )
          ]
        : [];
  }
}

function writeFileAction(
  id: string,
  issueCode: string,
  filePath: string,
  content: string,
  description: string
): FixAction {
  return {
    id,
    issueCode,
    title: `Write ${filePath}`,
    description,
    operation: "write-file",
    safety: "safe",
    filePath,
    content
  };
}

function manualAction(
  id: string,
  issueCode: string,
  title: string,
  description: string
): FixAction {
  return {
    id,
    issueCode,
    title,
    description,
    operation: "manual",
    safety: "manual"
  };
}

function dedupeActions(actions: FixAction[]): FixAction[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    if (seen.has(action.id)) {
      return false;
    }

    seen.add(action.id);
    return true;
  });
}

async function applyAction(root: string, action: FixAction): Promise<AppliedFix> {
  switch (action.operation) {
    case "write-file":
      return writeFile(root, action);
    case "normalize-line-endings":
      return normalizeLineEndings(root, action);
    case "chmod-executable":
      return chmodExecutable(root, action);
    case "clear-cache":
    case "remove-file":
      return removePath(root, action);
    default:
      return {
        actionId: action.id,
        status: "manual",
        message: action.description
      };
  }
}

async function writeFile(root: string, action: FixAction): Promise<AppliedFix> {
  const target = actionTarget(root, action);

  try {
    await fs.access(target);
    return {
      actionId: action.id,
      status: "skipped",
      message: `${action.filePath} already exists.`
    };
  } catch {
    await fs.writeFile(target, action.content ?? "", "utf8");
    return {
      actionId: action.id,
      status: "applied",
      message: `Wrote ${action.filePath}.`
    };
  }
}

async function normalizeLineEndings(
  root: string,
  action: FixAction
): Promise<AppliedFix> {
  const target = actionTarget(root, action);
  const content = await fs.readFile(target, "utf8");
  await fs.writeFile(target, content.replace(/\r\n/g, "\n"), "utf8");
  return {
    actionId: action.id,
    status: "applied",
    message: `Normalized ${action.filePath} to LF.`
  };
}

async function chmodExecutable(root: string, action: FixAction): Promise<AppliedFix> {
  const target = actionTarget(root, action);
  const stat = await fs.lstat(target);
  await fs.chmod(target, stat.mode | 0o111);
  return {
    actionId: action.id,
    status: "applied",
    message: `Marked ${action.filePath} executable.`
  };
}

async function removePath(root: string, action: FixAction): Promise<AppliedFix> {
  const target = actionTarget(root, action);
  await fs.rm(target, { force: true, recursive: true });
  return {
    actionId: action.id,
    status: "applied",
    message: `Removed ${action.filePath}.`
  };
}

function actionTarget(root: string, action: FixAction): string {
  if (!action.filePath) {
    throw new Error(`Action ${action.id} does not have a file path.`);
  }

  const target = path.resolve(root, action.filePath);
  const relative = path.relative(root, target);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(
      `Refusing to modify a path outside the scan root: ${action.filePath}`
    );
  }

  return target;
}
