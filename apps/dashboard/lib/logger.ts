import { AsyncLocalStorage } from "node:async_hooks";

export type LogLevel = "error" | "warn" | "info" | "debug";

const LEVEL_ORDER: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

const MIN_LEVEL: number = LEVEL_ORDER[parseLogLevel(process.env["LOG_LEVEL"])];
const correlationStore = new AsyncLocalStorage<string>();

export function correlationId(): string {
  return correlationStore.getStore() ?? "unknown";
}

export interface LogContext {
  [key: string]: unknown;
}

export class Logger {
  private readonly context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  child(additionalContext: LogContext): Logger {
    return new Logger({ ...this.context, ...additionalContext });
  }

  error(message: string, context?: LogContext): void {
    this.log("error", message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log("warn", message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log("info", message, context);
  }

  debug(message: string, context?: LogContext): void {
    this.log("debug", message, context);
  }

  private log(level: LogLevel, message: string, context?: LogContext): void {
    if (LEVEL_ORDER[level] > MIN_LEVEL) {
      return;
    }

    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      message,
      correlationId: correlationId(),
      ...this.context,
      ...context
    };

    const output = JSON.stringify(entry);

    if (level === "error") {
      process.stderr.write(output + "\n");
    } else {
      process.stdout.write(output + "\n");
    }
  }
}

function parseLogLevel(value: string | undefined): LogLevel {
  if (value === "error" || value === "warn" || value === "info" || value === "debug") {
    return value;
  }

  return "info";
}

export const logger = new Logger({ service: "agentguard-dashboard" });
