import { createIssue } from "../issue.js";
import type { Detector, FileEntry, ScanIssue } from "../types.js";
import { isLockfile, isTextLike, readTextFile } from "../utils.js";

const SECRET_PATTERNS = [
  {
    name: "aws-access-key-id",
    regex: /AKIA[0-9A-Z]{16}/
  },
  {
    name: "github-token",
    regex: /gh[pousr]_[A-Za-z0-9_]{20,}/
  },
  {
    name: "openai-api-key",
    regex: /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/
  },
  {
    name: "anthropic-api-key",
    regex: /sk-ant-[A-Za-z0-9_-]{20,}/
  },
  {
    name: "huggingface-token",
    regex: /hf_[A-Za-z0-9_-]{20,}/
  },
  {
    name: "gitlab-token",
    regex: /glpat-[A-Za-z0-9_-]{20,}/
  },
  {
    name: "npm-token",
    regex: /npm_[A-Za-z0-9_-]{20,}/
  },
  {
    name: "pypi-token",
    regex: /pypi-[A-Za-z0-9_-]{20,}/
  },
  {
    name: "google-api-key",
    regex: /AIza[0-9A-Za-z_-]{35}/
  },
  {
    name: "slack-token",
    regex: /xox[baprs]-[A-Za-z0-9-]{20,}/
  },
  {
    name: "stripe-live-secret-key",
    regex: /sk_live_[A-Za-z0-9]{16,}/
  },
  {
    name: "private-key",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/
  },
  {
    name: "jwt-token",
    regex: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/
  }
];

const ENV_EXAMPLE_NAMES = new Set([
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.defaults"
]);

export const secretsDetector: Detector = {
  code: "secrets",
  name: "Secrets-in-repo scanner",
  description: "Finds committed env files and common token patterns.",
  async run(context) {
    const issues: ScanIssue[] = [];

    for (const entry of context.entries) {
      if (isEnvFile(entry.name)) {
        issues.push(
          createIssue({
            code: "SECRET_ENV_FILE",
            detectorCode: "secrets",
            title: "Environment file is present in the repository",
            message:
              "A local .env-style file is present. These files often contain credentials and should usually stay out of repos.",
            severity: "high",
            filePath: entry.relativePath,
            recommendation:
              "Move secrets out of the repository and keep only a sanitized .env.example file."
          })
        );
      }

      if (!isTextLike(entry) || isLockfile(entry) || isTestFixtureEntry(entry)) {
        continue;
      }

      const content = await readTextFile(entry, context.maxFileBytes);

      if (!content) {
        continue;
      }

      for (const pattern of SECRET_PATTERNS) {
        if (!pattern.regex.test(content)) {
          continue;
        }

        issues.push(
          createIssue({
            code: "SECRET_PATTERN",
            detectorCode: "secrets",
            title: "Potential secret value found",
            message:
              "A file contains a value matching a known secret/token pattern. AgentGuard reports the pattern type, not the secret contents.",
            severity: "critical",
            filePath: entry.relativePath,
            recommendation:
              "Rotate the credential if it was real, then remove it from the repository and history if committed.",
            metadata: {
              pattern: pattern.name
            }
          })
        );
      }
    }

    return issues;
  }
};

function isEnvFile(name: string): boolean {
  if (ENV_EXAMPLE_NAMES.has(name)) {
    return false;
  }

  return name === ".env" || name.startsWith(".env.");
}

function isTestFixtureEntry(entry: FileEntry): boolean {
  const relative = entry.relativePath.replaceAll("\\", "/");

  if (
    relative.startsWith("test/") ||
    relative.includes("/test/") ||
    relative.startsWith("__tests__/") ||
    relative.includes("/__tests__/") ||
    relative.startsWith("fixtures/") ||
    relative.includes("/fixtures/") ||
    relative.startsWith("__snapshots__/") ||
    relative.includes("/__snapshots__/")
  ) {
    return true;
  }

  const basename = entry.name.toLowerCase();

  if (
    basename.endsWith(".test.ts") ||
    basename.endsWith(".test.tsx") ||
    basename.endsWith(".test.js") ||
    basename.endsWith(".test.jsx") ||
    basename.endsWith(".spec.ts") ||
    basename.endsWith(".spec.tsx") ||
    basename.endsWith(".spec.js") ||
    basename.endsWith(".spec.jsx") ||
    basename.includes("fixture") ||
    basename.includes("testdata") ||
    basename === "testdata"
  ) {
    return true;
  }

  return false;
}
