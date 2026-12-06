# Plugin Development

This directory is the complete reference for qqbot-kit plugin development. A plugin is an npm package or local directory that exports a `definePlugin` object and connects to the runtime through `apply(ctx, config)`.

## What plugins can do

| Capability | API | Sandbox |
|---|---|---|
| Register commands | `ctx.commands.register` | Yes |
| Subscribe to events | `ctx.events.on` | Yes (`bot:message` / `bot:interaction` / `bot:raw`) |
| Plugin storage | `ctx.storage` | Yes (IPC proxy) |
| Send messages and media | `ctx.bot.*`, `ctx.reply` | Yes (proxied methods) |
| Call the OpenAPI | `ctx.bot.api.*` | Yes |
| Register middleware | `ctx.middleware.use` | No |
| DI / cross-plugin services | `ctx.container`, `ctx.provide`, `ctx.resolve` | No |
| Full app object | `ctx.app` | No (`cwd` only) |
| Streaming | `ctx.stream()`, `ctx.bot.openStream` | No |
| Local file media | `{ localPath }` | No |

## Learning path

1. [Getting started](./getting-started.md) — create, build, link, run your first command.
2. [Package and manifest](./manifest.md) — `package.json`, entry resolution, scope, version compatibility.
3. [Lifecycle and dependencies](./lifecycle.md) — `apply`, `onReady`, `onStop`, `ctx.effect`, ordering.
4. [Plugin context](./context.md) — every `ctx` field.
5. [Commands](./commands.md) — args, options, authorization, cooldown, return values.
6. [Events](./events.md) — `bot:message`, `bot:interaction`, `bot:raw`.
7. [Middleware](./middleware.md) — the message pipeline and registration timing.
8. [Storage](./storage.md) — namespaces, TTL, file/memory drivers.
9. [Dependency injection and services](./services.md) — `provide` / `inject` / `resolve`.
10. [Messages and media](./messaging.md) — text, Markdown, images, files, voice, streaming.
11. [Configuration](./configuration.md) — `configSchema`, option merging, environment variables.
12. [Sandbox](./sandbox.md) — child process, network allowlist, limits.
13. [Testing](./testing.md) — `@qqbot-kit/testing`, command and event tests.
14. [Build and publish](./publishing.md) — tsup, `npm pack`, publishing, lockfile.
15. [Best practices](./best-practices.md) — security, idempotency, performance, cleanup.
16. [Troubleshooting](./troubleshooting.md) — common errors and diagnostics.

## Minimal plugin

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

export default definePlugin({
  name: "@acme/qqbot-plugin-hello",
  configSchema: z.object({
    greeting: z.string().default("Hello"),
  }),
  apply(ctx, config) {
    ctx.commands.register(
      defineCommand({
        name: "hello",
        description: "Example command",
        async run(c) {
          await c.reply(`${String(config.greeting)}, ${c.message.senderName ?? "friend"}`);
        },
      }),
    );
  },
});
```

Install it in a bot project:

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
pnpm dev
```

Send `/hello` in QQ. A greeting means the plugin pipeline works.

## Official plugins as references

| Plugin | What to learn |
|---|---|
| `@qqbot-kit/plugin-admin` | Command authorization, `ctx.app`, multiple commands |
| `@qqbot-kit/plugin-health` | HTTP server, `ctx.effect` cleanup |
| `@qqbot-kit/plugin-scheduler` | `onReady` cron, config arrays, cleanup |
| `@qqbot-kit/plugin-bing-image` | Sandbox, `fetch`, cache, image sending |

Source lives under `packages/plugin-*` in the repository.

## Related documentation

- [Using plugins](../plugins.md) — install, lockfile, official plugins.
- [Runtime API](../runtime.md) — app, DI, commands, middleware, events.
- [Sandbox](../sandbox.md) — sandbox overview.
- [CLI reference](../cli.md) — `qqbot plugin` and `qqbot scheduler`.
