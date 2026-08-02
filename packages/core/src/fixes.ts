import { exec } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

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

const BASELINE_GITIGNORE = `node_modules/
.env
.next
.turbo
dist
build
.cache
.vscode
.idea
*.pyc
__pycache__
.DS_Store
Thumbs.db
*.log
.pnpm-store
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
    case "GITIGNORE_MISSING":
      return [
        writeFileAction(
          "write-gitignore",
          issue.code,
          ".gitignore",
          BASELINE_GITIGNORE,
          "Generate a baseline .gitignore with common patterns for Node.js projects."
        )
      ];
    case "LARGE_FILE":
      return filePath
        ? [
            manualAction(
              `handle-large-file:${filePath}`,
              issue.code,
              "Handle large file",
              `Add ${filePath} to .gitignore, or migrate it to Git LFS if it must be versioned.`
            )
          ]
        : [];
    case "GIT_LFS_HOOK_MISSING":
      return [
        manualAction(
          "install-lfs-hooks",
          issue.code,
          "Install Git LFS hooks",
          "Run `git lfs install` in the repository to register LFS smudge/clean filters and hooks."
        )
      ];
    case "GIT_UNCOMMITTED_CHANGES":
      return [
        manualAction(
          "commit-changes",
          issue.code,
          "Commit uncommitted changes",
          "Review the working tree and index, then commit or stash pending changes before running agents."
        )
      ];
    case "ENV_MISSING_KEYS":
      return [
        manualAction(
          "sync-env-keys",
          issue.code,
          "Populate missing environment keys",
          "Copy missing keys from .env.example into .env and set appropriate values."
        )
      ];
    case "ENV_UNDOCUMENTED_KEYS":
      return [
        manualAction(
          "document-env-keys",
          issue.code,
          "Document undocumented environment keys",
          "Add undocumented .env keys to .env.example so the project's environment contract is clear."
        )
      ];
    case "ENV_LOCAL_FILE_MISSING":
      return [
        manualAction(
          "create-env-file",
          issue.code,
          "Create missing .env file",
          "Copy .env.example to .env and fill in the values for your local environment."
        )
      ];
    case "CASE_COLLISION":
      return [
        manualAction(
          "resolve-case-collision",
          issue.code,
          "Resolve filename case collision",
          "Choose a single casing convention for colliding filenames and remove or rename the duplicates."
        )
      ];
    case "PATH_TOO_LONG":
      return filePath
        ? [
            manualAction(
              `shorten-path:${filePath}`,
              issue.code,
              "Shorten file path",
              `Move or rename ${filePath} to reduce its absolute path length below 240 characters.`
            )
          ]
        : [];
    case "PATH_RESERVED_CHARACTER":
    case "PATH_RESERVED_WINDOWS_NAME":
      return filePath
        ? [
            manualAction(
              `rename-safe-path:${filePath}`,
              issue.code,
              "Rename to safe path",
              `Rename ${filePath} to remove reserved characters or Windows-reserved names.`
            )
          ]
        : [];
    case "MONOREPO_NESTED_GIT":
      return filePath
        ? [
            manualAction(
              `remove-nested-git:${filePath}`,
              issue.code,
              "Remove nested Git repository",
              `Move ${filePath} out of this monorepo or remove its .git directory if it is no longer tracked independently.`
            )
          ]
        : [];
    case "MONOREPO_DUPLICATE_PACKAGE_NAME":
      return [
        manualAction(
          "resolve-duplicate-names",
          issue.code,
          "Resolve duplicate package names",
          "Rename conflicting workspace packages so each has a unique npm name."
        )
      ];
    case "MONOREPO_DEPENDENCY_VERSION_CONFLICT":
      return [
        manualAction(
          "align-dependency-versions",
          issue.code,
          "Align dependency versions",
          "Review conflicting dependency versions and pin a single version across all workspace packages."
        )
      ];
    case "PYTHON_VENV_OUTSIDE_REPO":
      return [
        manualAction(
          "migrate-python-venv",
          issue.code,
          "Move virtual environment into the repository",
          "Create or activate a virtual environment inside the repository root. Deactivate the external one."
        )
      ];
    case "PYTHON_MULTIPLE_VENVS":
      return [
        manualAction(
          "consolidate-python-venvs",
          issue.code,
          "Consolidate Python virtual environments",
          "Remove unused venv directories and keep only the active one."
        )
      ];
    case "PYTHON_REQUIREMENTS_STALE_VENV":
      return [
        manualAction(
          "refresh-python-venv",
          issue.code,
          "Refresh stale Python virtual environment",
          "Reinstall dependencies from the updated requirements file into the venv."
        )
      ];
    case "PYTHON_VERSION_CONFLICT":
      return [
        manualAction(
          "align-python-versions",
          issue.code,
          "Align Python version declarations",
          "Pick a single Python version and update .python-version, runtime.txt, and pyproject.toml to match."
        )
      ];
    case "GITIGNORE_TOO_PERMISSIVE":
      return [
        manualAction(
          "tighten-gitignore",
          issue.code,
          "Tighten .gitignore rules",
          "Replace broad wildcard entries in .gitignore with explicit patterns that match only specific paths."
        )
      ];
    case "GITIGNORE_MISSING_AGENT_PATTERNS":
      return [
        {
          id: "write-agent-gitignore-append",
          issueCode: issue.code,
          title: "Append agent patterns to .gitignore",
          description:
            "Add common build/cache/dependency ignore patterns to .gitignore.",
          operation: "manual",
          safety: "manual"
        }
      ];
    case "AGENT_CONFIG_MULTIPLE_RULE_FILES":
      return [
        manualAction(
          "consolidate-agent-rules",
          issue.code,
          "Consolidate agent rule files",
          "Keep only one primary rule file (CLAUDE.md, .cursorrules, or .windsurfrules) and remove the others to avoid conflicts."
        )
      ];
    case "AGENT_CONFIG_INVALID_JSON":
    case "AGENT_CONFIG_BROKEN_PATH":
      return filePath
        ? [
            manualAction(
              `fix-agent-config:${filePath}`,
              issue.code,
              "Fix agent configuration",
              `Repair or remove the misconfigured agent config at ${filePath}.`
            )
          ]
        : [];
    case "MCP_SERVER_COMMAND_NOT_FOUND":
      return [
        manualAction(
          "install-mcp-command",
          issue.code,
          "Install missing MCP server command",
          "Install the required CLI tool referenced in the MCP configuration or remove the server entry."
        )
      ];
    case "MCP_SERVER_INVALID_URL":
      return [
        manualAction(
          "fix-mcp-url",
          issue.code,
          "Fix invalid MCP server URL",
          "Correct the MCP server URL to a valid, reachable endpoint."
        )
      ];
    case "MCP_SERVER_UNSUPPORTED_URL_PROTOCOL":
      return [
        manualAction(
          "fix-mcp-url-protocol",
          issue.code,
          "Fix unsupported MCP server URL protocol",
          "Replace the unsupported URL protocol (e.g. ftp://) with https:// or remove the server."
        )
      ];
    case "DISK_IO_SLOW_PATH":
      return [
        manualAction(
          "move-to-faster-disk",
          issue.code,
          "Move repository to faster storage",
          "Migrate the repository from this slow disk (network share, USB, or degraded SSD) to a local NVMe or SSD volume."
        )
      ];
    case "DISK_IO_BENCHMARK_FAILED":
      return [
        manualAction(
          "disk-io-check-permissions",
          issue.code,
          "Investigate disk I/O failure",
          "The disk latency benchmark failed. Check filesystem permissions and disk health."
        )
      ];
    case "TOOLING_PACKAGE_JSON_INVALID":
      return [
        manualAction(
          "fix-package-json",
          issue.code,
          "Fix invalid package.json",
          "Repair the unparseable package.json so tooling can read it."
        )
      ];
    case "TOOLING_NODE_VERSION_MISMATCH":
    case "TOOLING_PNPM_VERSION_MISMATCH":
      return [
        manualAction(
          "update-tooling-version",
          issue.code,
          "Update tooling version",
          "Install the required Node.js/pnpm version matching the package.json engines field."
        )
      ];
    case "TOOLING_NODE_VERSION_FILES_CONFLICT":
      return [
        manualAction(
          "align-node-version-files",
          issue.code,
          "Align Node.js version files",
          "Make .node-version and .nvmrc specify the same Node.js version."
        )
      ];
    case "TOOLING_TOOL_VERSIONS_NODE_MISMATCH":
      return [
        manualAction(
          "align-asdf-node-version",
          issue.code,
          "Align Node.js version in .tool-versions",
          "Update .tool-versions Node.js entry to match the project's expected version."
        )
      ];
    case "LOCKFILE_MULTIPLE":
      return [
        manualAction(
          "remove-extra-lockfiles",
          issue.code,
          "Remove extra lockfiles",
          "Delete conflicting lockfiles (e.g. package-lock.json next to pnpm-lock.yaml) and commit only the one your package manager uses."
        )
      ];
    case "CONFIG_UNEXPECTED_EXECUTABLE":
      return filePath
        ? [
            manualAction(
              `unset-executable:${filePath}`,
              issue.code,
              "Remove unexpected executable bit",
              `Review ${filePath} — this config/documentation file has an executable bit that may not be intentional. Remove it with chmod -x.`
            )
          ]
        : [];
    case "GIT_WORKTREES_PRESENT":
      return [
        manualAction(
          "review-git-worktrees",
          issue.code,
          "Review Git worktrees",
          "AgentGuard detected git worktrees. Ensure worktree-aware tooling handles them correctly and prune stale worktrees."
        )
      ];
    case "ANTIVIRUS_INTERFERENCE_SIGNAL":
      return [
        manualAction(
          "configure-antivirus-exclusions",
          issue.code,
          "Configure antivirus exclusions",
          "Add the repository root and Node.js tooling directories to your antivirus exclusion list to prevent build and file-watch interference."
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
    case "run-command":
      return runCommand(root, action);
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

const SAFE_COMMANDS = new Set([
  "npm",
  "npx",
  "pnpm",
  "yarn",
  "node",
  "git",
  "chmod",
  "mkdir",
  "rm",
  "cp",
  "mv",
  "cat",
  "head",
  "tail",
  "grep",
  "find"
]);

function isCommandSafe(command: string): boolean {
  const trimmed = command.trim();
  const firstToken = trimmed.split(/\s+/)[0] ?? "";
  const baseName = firstToken.split("/").pop() ?? firstToken;
  return SAFE_COMMANDS.has(baseName);
}

async function runCommand(root: string, action: FixAction): Promise<AppliedFix> {
  if (!action.command) {
    return {
      actionId: action.id,
      status: "failed",
      message: "No command specified for run-command operation."
    };
  }

  if (!isCommandSafe(action.command)) {
    return {
      actionId: action.id,
      status: "failed",
      message: `Command not in allowlist: ${action.command.split(/\s+/)[0]}`
    };
  }

  try {
    const { stdout, stderr } = await execAsync(action.command, {
      cwd: root,
      timeout: 30_000,
      maxBuffer: 1024 * 1024
    });

    const detail = stdout.trim() || stderr.trim() || "Command completed.";
    return {
      actionId: action.id,
      status: "applied",
      message: `${action.description} (${detail.slice(0, 200)})`
    };
  } catch (error) {
    return {
      actionId: action.id,
      status: "failed",
      message:
        error instanceof Error
          ? `${error.message.slice(0, 200)}`
          : "Command execution failed."
    };
  }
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
