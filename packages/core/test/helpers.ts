import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  utimes,
  writeFile
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export interface FixtureRepo {
  root: string;
  cleanup(): Promise<void>;
  chmod(relativePath: string, mode: number): Promise<void>;
  mkdir(relativePath: string): Promise<void>;
  setMtime(relativePath: string, date: Date): Promise<void>;
  symlink(target: string, relativePath: string): Promise<void>;
  write(relativePath: string, content: string): Promise<void>;
}

export async function createFixtureRepo(
  name: string,
  segments: string[] = []
): Promise<FixtureRepo> {
  const parent = await mkdtemp(path.join(os.tmpdir(), `agentguard-${name}-`));
  const root = path.join(parent, ...segments);
  await mkdir(root, { recursive: true });

  return {
    root,
    cleanup() {
      return rm(parent, { recursive: true, force: true });
    },
    async chmod(relativePath, mode) {
      await chmod(path.join(root, relativePath), mode);
    },
    async mkdir(relativePath) {
      await mkdir(path.join(root, relativePath), { recursive: true });
    },
    async setMtime(relativePath, date) {
      await utimes(path.join(root, relativePath), date, date);
    },
    async symlink(target, relativePath) {
      const linkPath = path.join(root, relativePath);
      await mkdir(path.dirname(linkPath), { recursive: true });
      await symlink(target, linkPath);
    },
    async write(relativePath, content) {
      const filePath = path.join(root, relativePath);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, content);
    }
  };
}

export async function withFixtureRepo(
  name: string,
  run: (fixture: FixtureRepo) => Promise<void>,
  segments: string[] = []
): Promise<void> {
  const fixture = await createFixtureRepo(name, segments);

  try {
    await run(fixture);
  } finally {
    await fixture.cleanup();
  }
}
