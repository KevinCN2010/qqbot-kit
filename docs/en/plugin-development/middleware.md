# Middleware

Middleware sits on the message pipeline. It can inspect, modify, or stop messages before commands and events run.

## 1. Register

```ts
import type { Middleware } from "@qqbot-kit/core";

const timing: Middleware = async (ctx, next) => {
  const start = Date.now();
  await next();
  ctx.log.info("message elapsed", { ms: Date.now() - start });
};

export default definePlugin({
  name: "@acme/plugin-timing",
  apply(ctx) {
    ctx.middleware.use(timing);
  },
});
```

## 2. Execution order

```text
errorHandler
messageFilter
contentSanitizer
mentionGate
rateLimiter (if configured)
concurrencyGuard
accessPolicy (if configured)
agent preset (quoteRef / historyBuffer / envelopeFormatter / typingIndicator)
plugin middleware (registration order)
command middleware
message event
```

- Plugin middleware runs after presets, before commands.
- A matched command calls `stop`, so `bot:message` does not fire.
- Plugin middleware can call `ctx.stop()` to block the rest.

## 3. Registration timing

Only **app scope** plugins registering during `apply` take effect.

Initialization:

```text
load app scope plugins
  -> create bot runtime
     -> applyMiddleware (reads the registry)
     -> load bot scope plugins
```

Bot scope plugins load after the chain is built; later `use` calls do nothing.

For per-bot behavior, register one app-level middleware and branch on `ctx.bot` or the message source, or use `middleware.use` in `qqbot.config.ts`.

## 4. Signature

```ts
type Middleware = (
  ctx: MiddlewareContext,
  next: () => Promise<void>,
) => Promise<void>;
```

| Field | Description |
|---|---|
| `ctx.bot` | Current bot |
| `ctx.message` | Inbound message |
| `ctx.replyTarget` | Reply target |
| `ctx.state` | Shared per-message state |
| `ctx.log` | Logger |
| `ctx.stop(reason?)` | Stop the pipeline |
| `ctx.signal` | Abort signal |
| `ctx.receivedAt` | Receive timestamp |
| `ctx.stopped` | Whether stopped |
| `ctx.stopReason` | Stop reason |
| `ctx.abort()` | Abort |
| `ctx.aborted` | Whether aborted |

## 5. Patterns

### Timing

```ts
const timing: Middleware = async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } finally {
    ctx.log.info("elapsed", { ms: Date.now() - start });
  }
};
```

### Logging

```ts
const logging: Middleware = async (ctx, next) => {
  ctx.log.debug?.("inbound", {
    kind: ctx.message.kind,
    sender: ctx.message.senderId,
    content: ctx.message.content,
  });
  await next();
};
```

### Keyword block

```ts
const blockAds: Middleware = async (ctx, next) => {
  if (ctx.message.content.includes("join my group")) {
    ctx.stop("blocked");
    return;
  }
  await next();
};
```

### Rewrite

```ts
const normalize: Middleware = async (ctx, next) => {
  ctx.message.content = ctx.message.content.replace(/\s+/g, " ").trim();
  await next();
};
```

### Allowlist

```ts
const allowed = new Set(["user-openid-1"]);

const onlyAllowed: Middleware = async (ctx, next) => {
  if (ctx.message.kind === "c2c" && !allowed.has(ctx.message.senderId)) {
    ctx.stop("not-allowed");
    return;
  }
  await next();
};
```

### Shared state

```ts
const trace: Middleware = async (ctx, next) => {
  ctx.state.traceId = crypto.randomUUID();
  await next();
};
```

Read it in a command with `c.state.traceId`.

## 6. Config middleware

```ts
middleware: {
  preset: "standard",
  use: [
    (runtime) => async (ctx, next) => {
      runtime.logger.info("bot", { account: runtime.bot.accountId });
      await next();
    },
  ],
}
```

`middleware.use` is a factory receiving `{ bot, app, logger, storage }`.

| Approach | Timing | Use |
|---|---|---|
| `ctx.middleware.use` | Plugin `apply` | Plugin-owned logic |
| `middleware.use` | Config load | Project-level customization |

Both run before the command middleware.

## 7. Presets

- `minimal`: `errorHandler` only.
- `standard`: error handler, message filter (self-echo + 5s dedup), sanitizer, mention gate, optional rate limiter, concurrency guard, optional access policy.
- `agent`: standard + quote reference, history buffer, envelope formatter, typing indicator.

## 8. Group mention gate

```ts
middleware: {
  mention: { requireMentionInGroup: false },
}
```

Default is `true`. Disabling it lets every group message reach commands and events.

## 9. Concurrency

```ts
middleware: {
  concurrency: {
    strategy: "queue",
    maxQueue: 20,
    maxProcessingMs: 30_000,
  },
}
```

Strategies: `queue`, `drop`, `abort`, `merge`. Prefer the preset over custom global queues.

## 10. Sandbox

Sandbox plugins cannot register middleware:

```text
sandbox: middleware is not supported
```

Use a non-sandbox plugin or project-level `middleware.use`.

## 11. Debugging

- Log `ctx.message.content`, `kind`, and `senderId`.
- Check `ctx.stopReason` to see which stage stopped the message.
- If commands do not fire, check the mention gate and access policy.
- Set `logging.level: "debug"`.

## 12. Complete example

```ts
import { definePlugin, type Middleware } from "@qqbot-kit/core";

const metrics = new Map<string, number>();

const count: Middleware = async (ctx, next) => {
  const key = `${ctx.message.kind}:${ctx.message.senderId}`;
  metrics.set(key, (metrics.get(key) ?? 0) + 1);
  await next();
};

export default definePlugin({
  name: "@acme/plugin-metrics",
  apply(ctx) {
    ctx.middleware.use(count);

    ctx.commands.register({
      name: "metrics",
      description: "Message counters",
      authorize: (c) => c.message.senderId === "admin-openid" || "Permission denied.",
      run: () =>
        [...metrics.entries()].map(([key, value]) => `${key}=${value}`).join("\n") ||
        "no data",
    });
  },
});
```

Next: [Storage](./storage.md).
