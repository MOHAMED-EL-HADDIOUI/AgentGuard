import { NextResponse } from "next/server";

let cachedClient: {
  $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
  $disconnect: () => Promise<void>;
} | null = null;

export async function GET(): Promise<NextResponse> {
  const checks: Record<string, string> = {
    status: "ok",
    version: process.env["npm_package_version"] ?? "0.0.0",
    timestamp: new Date().toISOString()
  };

  if (process.env["DATABASE_URL"]) {
    try {
      if (!cachedClient) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PrismaClient } = require("@prisma/client") as {
          PrismaClient: new () => {
            $queryRaw: (
              strings: TemplateStringsArray,
              ...values: unknown[]
            ) => Promise<unknown>;
            $disconnect: () => Promise<void>;
          };
        };
        cachedClient = new PrismaClient();
      }
      await cachedClient.$queryRaw`SELECT 1`;
      checks["database"] = "ok";
    } catch {
      checks["database"] = "error";
      checks["status"] = "degraded";
      cachedClient = null;
    }
  }

  const statusCode = checks["status"] === "degraded" ? 503 : 200;
  return NextResponse.json(checks, { status: statusCode });
}
