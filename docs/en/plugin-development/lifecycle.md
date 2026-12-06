# Lifecycle and Dependencies

Plugins go through a fixed load-to-stop sequence. Understanding it explains why middleware sometimes does not apply and why `onReady` is the right place for bot-dependent work.

## 1. Definition

```ts
import { definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/qqbot-plugin-demo",
  dependencies: ["@acme/qqbot-plugin-base"],
  inject: ["weather-service"],
  provide: ["demo-service"],
  configSchema: z.object({}),
  apply(ctx, config) {
    // commands, events, storage, services
  },
  onReady(ctx) {
    // all bots are ready
  },
  onStop(ctx) {
    // before shutdown
  },
});
```

| Field | Description |
|---|---|
| `name` | Runtime name, storage namespace, log identifier |
| `dependencies` | Other plugin names, used for ordering |
| `inject` | Service names required before `apply` |
| `provide` | Service names provided, used for ordering |
| `configSchema` | zod schema for plugin config |
| `apply` | Required entry point |
| `onReady` | Called after all bots are ready |
| `onStop` | Called before shutdown |

## 2. Load sequence

```text
read qqbot.config.* and qqbot.plugins.json
  -> resolve entries (package name / local path / options)
  -> filter disabled and enabled: false
  -> check qqbot.core version
  -> import module and read definePlugin
  -> merge config and validate with configSchema
  -> topological sort by dependencies / provide-inject
  -> filter by scope (app or bot)
  -> apply(ctx, config) in order
  -> start bots
  -> onReady(ctx) in order
  -> running
  -> onStop(ctx) in order
  -> ctx.effect cleanups in reverse
```

### app scope vs bot scope

Simplified initialization:

```text
App.init()
  -> load app scope plugins
  -> load src/commands
  -> for each bot create runtime
     -> apply middleware preset
     -> load bot scope plugins
  -> App.start()
     -> start bots
     -> wait for READY
     -> app plugin onReady
     -> each bot's plugin onReady
```

Consequences:

- `app` plugins load before bots exist and can register middleware.
- `bot` plugins load after middleware is applied; middleware registered there will not take effect.
- `bot` plugins have `ctx.bot`.
- `app` plugins have `ctx.bot === undefined`.

## 3. apply

`apply` is the only required hook:

```ts
apply(ctx, config) {
  ctx.commands.register(/* ... */);
  ctx.events.on("bot:message", /* ... */);
  ctx.middleware.use(/* ... */);
  ctx.provide("demo-service", { /* ... */ });
  ctx.effect(() => { /* cleanup */ });
}
```

Rules:

- Sync or async.
- Throwing prevents startup.
- Keep it lightweight; do not block on long initialization.
- Bot-dependent work belongs in `onReady`.
- Register cleanup for every timer, connection, and listener.

## 4. onReady

Called after all bots are READY:

```ts
onReady(ctx) {
  // ctx.bot is connected for bot scope plugins
  // send startup notice, start cron, open external connections
}
```

Order:

1. app scope `onReady`.
2. Each bot's bot scope `onReady`.

Notes:

- If a bot fails to start, `onReady` may not run.
- Throwing in `onReady` prevents `app.start()` from completing.
- Do not register commands here; register them in `apply`.

## 5. onStop

Called before shutdown, in reverse load order:

```ts
onStop(ctx) {
  // stop accepting work
  // close external connections
  // flush buffers
}
```

Order:

1. Each bot's bot scope `onStop`.
2. app scope `onStop`.
3. `ctx.effect` cleanups in reverse.

Errors are logged but do not block other plugins.

## 6. ctx.effect

`ctx.effect` registers a cleanup that runs after `onStop`, in reverse order:

```ts
apply(ctx) {
  const timer = setInterval(() => { /* ... */ }, 60_000);
  ctx.effect(() => clearInterval(timer));

  const server = createServer();
  server.listen(3000);
  ctx.effect(() => new Promise<void>((resolve) => server.close(() => resolve())));
}
```

Rules:

- Cleanup may return a Promise.
- Reverse order.
- One failing cleanup does not stop the others.
- Runs on unload and shutdown.

Use it for intervals, servers, database connections, file watchers, event subscriptions, and cron jobs.

## 7. Dependency ordering

### dependencies

```ts
export default definePlugin({
  name: "@acme/plugin-b",
  dependencies: ["@acme/plugin-a"],
  apply(ctx) { /* ... */ },
});
```

`plugin-a` applies first. Missing dependencies are ignored, not fatal.

### provide / inject

```ts
// provider
export default definePlugin({
  name: "@acme/plugin-weather",
  provide: ["weather-service"],
  apply(ctx) {
    ctx.provide("weather-service", {
      async query(city: string) { /* ... */ },
    });
  },
});

// consumer
export default definePlugin({
  name: "@acme/plugin-weather-command",
  inject: ["weather-service"],
  async apply(ctx) {
    const weather = await ctx.resolve<WeatherService>("weather-service");
    ctx.commands.register(/* ... */);
  },
});
```

Rules:

- Ordering uses the `provide` declaration, not runtime calls.
- `inject` is checked before `apply`.
- Missing service: `Plugin X requires service: weather-service`.
- Circular dependency: `Plugin dependency cycle: X`.
- `provide` / `inject` are process-local; sandbox plugins do not support them.

### Cross-scope dependencies

- app plugins use the root container.
- bot plugins use a child container.
- A child can resolve root services; the root cannot resolve child services.

Keep cross-scope services in app scope.

## 8. Load failures

These prevent startup:

- Missing entry file.
- Invalid `definePlugin` export.
- `qqbot.core` mismatch.
- `configSchema` validation failure.
- Dependency cycle or missing injected service.
- `apply` throws.
- Duplicate command registration.
- Sandbox plugin declares `inject`.

The log includes the plugin name, entry path, and error. Restart after fixing.

## 9. Hot reload

`qqbot dev` uses `tsx watch` on project `src`. Plugin source changes do not trigger a bot restart. Use:

```bash
# Terminal 1
pnpm build --watch

# Terminal 2
pnpm dev
```

Restart the bot after a plugin build, or touch a file under `src`.

## 10. Complete example

```ts
import { definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

const configSchema = z.object({
  intervalMs: z.number().int().positive().default(60_000),
});

export default definePlugin({
  name: "@acme/qqbot-plugin-heartbeat",
  configSchema,
  apply(ctx, config) {
    const timer = setInterval(() => {
      ctx.logger.info("heartbeat", { at: new Date().toISOString() });
    }, Number(config.intervalMs));
    ctx.effect(() => clearInterval(timer));
  },
  onReady(ctx) {
    ctx.logger.info("heartbeat ready");
  },
  onStop(ctx) {
    ctx.logger.info("heartbeat stopping");
  },
});
```

Next: [Plugin context](./context.md).
