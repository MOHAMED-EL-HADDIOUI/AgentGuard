import { promises as fs } from "node:fs";
import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
import { getEntry, readTextFile } from "../utils.js";

const VENV_DIR_NAMES = new Set([".venv", "venv", "env", ".env"]);

export const pythonEnvDetector: Detector = {
  code: "python-env",
  name: "Python environment conflict detector",
  description: "Detects stale or conflicting Python virtual environment signals.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const requirements = getEntry(context, "requirements.txt");
    const pyproject = getEntry(context, "pyproject.toml");
    const pythonVersion = getEntry(context, ".python-version");
    const runtime = getEntry(context, "runtime.txt");
    const venvConfigs = context.entries.filter(
      (entry) => entry.name === "pyvenv.cfg" && entry.kind === "file"
    );
    const hasPythonProject = Boolean(requirements ?? pyproject ?? pythonVersion);

    if (hasPythonProject && venvConfigs.length === 0 && context.env["VIRTUAL_ENV"]) {
      const virtualEnv = path.resolve(context.env["VIRTUAL_ENV"]);

      if (!isInsideRoot(context.root, virtualEnv)) {
        issues.push(
          createIssue({
            code: "PYTHON_VENV_OUTSIDE_REPO",
            detectorCode: "python-env",
            title: "Active Python virtualenv is outside the repository",
            message:
              "The active VIRTUAL_ENV points outside this project, which can hide dependency drift from local agents and CI.",
            severity: "medium",
            recommendation:
              "Create or activate a project-local virtual environment before running agent tasks.",
            metadata: {
              virtualEnv
            }
          })
        );
      }
    }

    if (venvConfigs.length > 1) {
      issues.push(
        createIssue({
          code: "PYTHON_MULTIPLE_VENVS",
          detectorCode: "python-env",
          title: "Multiple Python virtual environments found",
          message:
            "More than one pyvenv.cfg exists in the repository, making it easy for tools or agents to use different interpreters.",
          severity: "medium",
          recommendation:
            "Keep one project virtualenv or document the intended environment explicitly.",
          metadata: {
            venvs: venvConfigs.map((entry) => entry.relativePath).join(", ")
          }
        })
      );
    }

    if (requirements) {
      const venvConfig = chooseProjectVenv(venvConfigs);

      if (venvConfig && requirements.lstat.mtimeMs > venvConfig.lstat.mtimeMs + 1000) {
        issues.push(
          createIssue({
            code: "PYTHON_REQUIREMENTS_STALE_VENV",
            detectorCode: "python-env",
            title: "requirements.txt is newer than the virtualenv",
            message:
              "Dependency requirements changed after the virtual environment metadata, so installed packages may be stale.",
            severity: "medium",
            filePath: requirements.relativePath,
            recommendation:
              "Reinstall Python dependencies in the intended virtual environment."
          })
        );
      }
    }

    const versionDeclarations = await pythonVersionDeclarations(
      pythonVersion,
      runtime,
      pyproject,
      context.maxFileBytes
    );

    if (new Set(versionDeclarations.map((entry) => entry.version)).size > 1) {
      issues.push(
        createIssue({
          code: "PYTHON_VERSION_CONFLICT",
          detectorCode: "python-env",
          title: "Conflicting Python version declarations",
          message:
            "Python version files disagree, which can make local agents and CI install different interpreters.",
          severity: "medium",
          recommendation:
            "Align .python-version, runtime.txt, and pyproject.toml Python requirements.",
          metadata: {
            declarations: versionDeclarations
              .map((entry) => `${entry.file}:${entry.version}`)
              .join(", ")
          }
        })
      );
    }

    return issues;
  }
};

function chooseProjectVenv(entries: FileEntry[]): FileEntry | undefined {
  return (
    entries.find((entry) => {
      const parts = entry.relativePath.split("/");
      return parts.length >= 2 && VENV_DIR_NAMES.has(parts[0] ?? "");
    }) ?? entries[0]
  );
}

function isInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

async function pythonVersionDeclarations(
  pythonVersion: FileEntry | undefined,
  runtime: FileEntry | undefined,
  pyproject: FileEntry | undefined,
  maxBytes: number
): Promise<Array<{ file: string; version: string }>> {
  const declarations: Array<{ file: string; version: string }> = [];

  if (pythonVersion) {
    const content = await readTextFile(pythonVersion, maxBytes);
    const version = content?.trim();

    if (version) {
      declarations.push({ file: pythonVersion.relativePath, version });
    }
  }

  if (runtime) {
    const content = await readTextFile(runtime, maxBytes);
    const version = content?.match(/python-?([\d.]+)/i)?.[1];

    if (version) {
      declarations.push({ file: runtime.relativePath, version });
    }
  }

  if (pyproject && pyproject.stat && pyproject.stat.size <= maxBytes) {
    const content = await fs.readFile(pyproject.absolutePath, "utf8");
    const version = content.match(/requires-python\s*=\s*["']([^"']+)["']/)?.[1];

    if (version) {
      declarations.push({ file: pyproject.relativePath, version });
    }
  }

  return declarations;
}
