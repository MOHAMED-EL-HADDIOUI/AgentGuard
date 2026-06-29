import { createIssue } from "../issue.js";
import type { Detector, ScanIssue } from "../types.js";
import { getEntry, readTextFile } from "../utils.js";

const ENV_EXAMPLE_NAMES = [
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.defaults"
];

export const envDriftDetector: Detector = {
  code: "env-drift",
  name: "Environment variable and config drift",
  description: "Compares .env examples to local env keys without reading values.",
  async run(context) {
    const issues: ScanIssue[] = [];
    const example = ENV_EXAMPLE_NAMES.map((name) => getEntry(context, name)).find(
      Boolean
    );
    const envFile = getEntry(context, ".env");

    if (!example) {
      return issues;
    }

    const exampleKeys = await readEnvKeys(example, context.maxFileBytes);

    if (exampleKeys.size === 0) {
      return issues;
    }

    if (!envFile) {
      issues.push(
        createIssue({
          code: "ENV_LOCAL_FILE_MISSING",
          detectorCode: "env-drift",
          title: "Local env file is missing required example keys",
          message:
            "An env example exists, but no local .env file was found for tools that expect one.",
          severity: "low",
          filePath: example.relativePath,
          recommendation:
            "Create a local .env from the example or configure your tooling to load variables another way.",
          metadata: {
            requiredKeys: [...exampleKeys].join(", ")
          }
        })
      );
      return issues;
    }

    const localKeys = await readEnvKeys(envFile, context.maxFileBytes);
    const missing = [...exampleKeys].filter((key) => !localKeys.has(key));
    const extra = [...localKeys].filter((key) => !exampleKeys.has(key));

    if (missing.length > 0) {
      issues.push(
        createIssue({
          code: "ENV_MISSING_KEYS",
          detectorCode: "env-drift",
          title: "Local env file is missing keys from the example",
          message:
            "The local .env file does not define every key listed in the example file.",
          severity: "medium",
          filePath: envFile.relativePath,
          recommendation:
            "Add the missing keys locally or remove stale keys from the example file.",
          metadata: {
            keys: missing.join(", ")
          }
        })
      );
    }

    if (extra.length > 0) {
      issues.push(
        createIssue({
          code: "ENV_UNDOCUMENTED_KEYS",
          detectorCode: "env-drift",
          title: "Local env file has undocumented keys",
          message:
            "The local .env file contains keys that are not present in the example file.",
          severity: "low",
          filePath: envFile.relativePath,
          recommendation:
            "Document non-secret variable names in the example file if other environments need them.",
          metadata: {
            keys: extra.join(", ")
          }
        })
      );
    }

    return issues;
  }
};

async function readEnvKeys(
  entry: NonNullable<ReturnType<typeof getEntry>>,
  maxBytes: number
) {
  const content = await readTextFile(entry, maxBytes);
  const keys = new Set<string>();

  if (!content) {
    return keys;
  }

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);

    if (match?.[1]) {
      keys.add(match[1]);
    }
  }

  return keys;
}
