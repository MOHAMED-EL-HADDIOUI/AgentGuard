// Deterministic publish for @agentguard/* packages.
//
// pnpm 10 does not reliably rewrite `workspace:` protocols in packed
// manifests (see pnpm/pnpm#8996), so this script stages a clean package:
// build -> `pnpm pack` -> rewrite workspace deps to `^<version>` -> npm publish.
// The staging manifest is npm-native: no workspace protocols, no prepublishOnly.

import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const PACKAGES = new Map([
  ["@agentguard/core", "packages/core"],
  ["@agentguard/cli", "packages/cli"],
  ["@agentguard/ci-action", "packages/ci-action"]
]);

const name = process.argv[2];
const dryRun = process.argv.includes("--dry-run");

if (!PACKAGES.has(name)) {
  console.error(`Unknown package "${name}". Expected one of: ${[...PACKAGES.keys()].join(", ")}`);
  process.exit(1);
}

await main();
process.exit(0);

async function main() {
  const pkgPath = join(ROOT, PACKAGES.get(name));
  const manifest = readJson(join(pkgPath, "package.json"));
  const tarballName =
    manifest.name.replace("@", "").replace("/", "-") + "-" + manifest.version + ".tgz";

  const workDir = mkdtempSync(join(tmpdir(), "agentguard-publish-"));

  try {
    execFileSync("pnpm", ["--filter", name, "build"], { cwd: ROOT, shell: true, stdio: "inherit" });
    execFileSync("pnpm", ["pack", "--pack-destination", workDir], {
      cwd: pkgPath,
      shell: true,
      stdio: "inherit"
    });

    const outDir = join(workDir, "out");
    mkdirSync(outDir, { recursive: true });
    execFileSync("tar", ["-xzf", join(workDir, tarballName), "-C", outDir]);

    const stagedManifestPath = join(outDir, "package", "package.json");
    const stagedManifest = readJson(stagedManifestPath);

    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies"
    ]) {
      const deps = stagedManifest[section];
      if (!deps) continue;
      for (const [depName, spec] of Object.entries(deps)) {
        if (typeof spec !== "string" || !spec.startsWith("workspace:")) continue;
        const depDir = PACKAGES.get(depName);
        if (!depDir) {
          throw new Error(`Cannot rewrite workspace dep "${depName}" (not a publishable package)`);
        }
        const depVersion = readJson(join(ROOT, depDir, "package.json")).version;
        const prefix = spec === "workspace:~" ? "~" : "^";
        deps[depName] = prefix + depVersion;
      }
    }

    delete stagedManifest.scripts?.prepublishOnly;
    if (stagedManifest.private) {
      throw new Error(`Refusing to publish private package "${name}"`);
    }

    writeFileSync(stagedManifestPath, JSON.stringify(stagedManifest, null, 2) + "\n");

    const leftovers = workspaceRefs(stagedManifest);
    if (leftovers.length > 0) {
      throw new Error(`workspace: refs remain in staged manifest: ${leftovers.join(", ")}`);
    }

    console.log(`Staged ${name} with dependencies:`);
    console.log(JSON.stringify(stagedManifest.dependencies ?? {}, null, 2));

    if (dryRun) {
      console.log("dry-run: skipping npm publish");
      return;
    }

    execFileSync("npm", ["publish", join(outDir, "package"), "--access", "public"], {
      cwd: ROOT,
      shell: true,
      stdio: "inherit"
    });
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function workspaceRefs(manifest) {
  const refs = [];
  for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const deps = manifest[section];
    if (!deps) continue;
    for (const [depName, spec] of Object.entries(deps)) {
      if (typeof spec === "string" && spec.startsWith("workspace:")) {
        refs.push(`${section}.${depName}`);
      }
    }
  }
  return refs;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}