import type { LogLevel, Logger, LoggingConfig } from "./types.js";

const LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const SECRET_KEY = /secret|token|authorization|password|appsecret|access_token/i;

function redactValue(key: string, value: unknown, redact: string[]): unknown {
  if (redact.includes(key) || SECRET_KEY.test(key)) return "[redacted]";
  return value;
}

function redactObject(value: unknown, redact: string[], depth = 0): unknown {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) return value.map((item) => redactObject(item, redact, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      out[key] = redactValue(key, redactObject(child, redact, depth + 1), redact);
    }
    return out;
  }
  return value;
}

function formatMeta(meta?: Record<string, unknown>): string {
  if (!meta || Object.keys(meta).length === 0) return "";
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return "";
  }
}

export function createLogger(config: LoggingConfig = {}, baseContext: Record<string, unknown> = {}): Logger {
  const level = config.level ?? "info";
  const threshold = LEVELS[level] ?? LEVELS.info;
  const format = config.format ?? "pretty";
  const redact = config.redact ?? [];

  const write = (lvl: Exclude<LogLevel, "silent">, message: string, meta?: Record<string, unknown>) => {
    if (LEVELS[lvl] < threshold) return;
    const merged = { ...baseContext, ...(meta ?? {}) };
    const safe = redactObject(merged, redact) as Record<string, unknown>;
    const line =
      format === "json"
        ? JSON.stringify({ time: new Date().toISOString(), level: lvl, message, ...safe })
        : `${new Date().toISOString()} ${lvl.toUpperCase().padEnd(5)} ${message}${formatMeta(safe)}`;
    // Logs go to stderr so CLI event output on stdout stays pipeable.
    process.stderr.write(`${line}\n`);
  };

  const logger: Logger = {
    debug: (message, meta) => write("debug", message, meta),
    info: (message, meta) => write("info", message, meta),
    warn: (message, meta) => write("warn", message, meta),
    error: (message, meta) => write("error", message, meta),
  };

  logger.child = (context) => createLogger(config, { ...baseContext, ...context });
  return logger;
}

export const noopLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => noopLogger,
};
