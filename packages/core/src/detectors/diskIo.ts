import { promises as fs } from "node:fs";
import path from "node:path";

import { createIssue } from "../issue.js";
import type { Detector } from "../types.js";

const BENCHMARK_BYTES = 64 * 1024;
const HIGH_LATENCY_MS = 150;
const MEDIUM_LATENCY_MS = 60;

export const diskIoDetector: Detector = {
  code: "disk-io",
  name: "Disk I/O latency benchmark",
  description:
    "Runs a tiny project-path read/write benchmark for timeout-prone storage.",
  async run(context) {
    if (!context.enableIoBenchmark) {
      return [];
    }

    const benchmarkPath = path.join(
      context.root,
      `.agentguard-io-${process.pid}-${Date.now()}.tmp`
    );
    const payload = Buffer.alloc(BENCHMARK_BYTES, "a");
    const started = performance.now();

    try {
      await fs.writeFile(benchmarkPath, payload);
      await fs.readFile(benchmarkPath);
    } catch (error) {
      return [
        createIssue({
          code: "DISK_IO_BENCHMARK_FAILED",
          detectorCode: "disk-io",
          title: "Project path failed a disk I/O smoke test",
          message:
            "AgentGuard could not write and read a tiny temporary file in the project root.",
          severity: "high",
          recommendation:
            "Check filesystem permissions, cloud-sync locks, antivirus interference, or mount boundaries before running agents.",
          metadata: {
            error: error instanceof Error ? error.message : String(error)
          }
        })
      ];
    } finally {
      await fs.rm(benchmarkPath, { force: true });
    }

    const elapsedMs = Math.round(performance.now() - started);
    const severity = elapsedMs >= HIGH_LATENCY_MS ? "high" : "medium";

    if (elapsedMs < MEDIUM_LATENCY_MS) {
      return [];
    }

    return [
      createIssue({
        code: "DISK_IO_SLOW_PATH",
        detectorCode: "disk-io",
        title: "Project path has high disk I/O latency",
        message:
          "A small read/write benchmark was slow enough to cause agent tool calls or dev servers to time out.",
        severity,
        recommendation:
          "Move the repository to local SSD storage or a native filesystem path.",
        metadata: {
          elapsedMs
        }
      })
    ];
  }
};
