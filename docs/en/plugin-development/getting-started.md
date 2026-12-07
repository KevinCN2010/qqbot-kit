# Getting Started

This guide creates an installable, testable plugin from an empty directory and runs it in a real bot project.

## 1. Requirements

- Node.js >= 22.12
- pnpm
- A working qqbot-kit bot project
- `@qqbot-kit/cli`

```bash
pnpm add -g @qqbot-kit/cli@latest
qqbot --version
```

## 2. Create the package

```bash
qqbot plugin create @acme/qqbot-plugin-hello
cd @acme/qqbot-plugin-hello
pnpm install
```

For a local experiment:

```bash
qqbot plugin create hello-plugin --dir ./hello-plugin
```

Generated layout:

```text
@acme/qqbot-plugin-hello/
├─ package.json
├─ tsconfig.json
├─ src/index.ts
├─ test/plugin.test.ts
└─ README.md
```

Key `package.json` fields:

```json
{
  "name": "@acme/qqbot-plugin-hello",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "files": ["dist"],
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "displayName": "@acme/qqbot-plugin-hello"
  }
}
```

`files` must include `dist`, or the published package will not have an entry point.

## 3. Write the first command

Edit `src/index.ts`:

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
        description: "Greet the sender",
        usage: "[name]",
        args: z.object({
          name: z.string().optional(),
        }),
        async run(c) {
          const target = c.args.name ?? c.message.senderName ?? "friend";
          await c.reply(`${String(config.greeting)}, ${target}`);
        },
      }),
    );
  },
});
```

Key points:

- `definePlugin` is a type helper; it returns the same object.
- `apply` can be sync or async.
- `config` is already parsed by `configSchema`, with defaults applied.
- `ctx.commands.register` is called during `apply`.

## 4. Build and test

```bash
pnpm build
pnpm test
```

The output is `dist/index.js`. The template test only checks the export shape; see [Testing](./testing.md) for real command tests.

## 5. Link into a bot project

From the bot project root:

```bash
qqbot plugin link ../@acme/qqbot-plugin-hello
qqbot plugin list
```

`plugin link`:

1. Writes the local path into `qqbot.plugins.json` as `file:../...`.
2. Links the dependency.
3. Updates `qqbot.lock.json`.

Or add it manually:

```json
{
  "plugins": ["file:../@acme/qqbot-plugin-hello"]
}
```

Then:

```bash
pnpm install
pnpm dev
```

## 6. Configure the plugin

In `qqbot.config.ts`:

```ts
import { defineConfig } from "@qqbot-kit/core";

export default defineConfig({
  bots: [{ alias: "main" }],
  plugins: {
    options: {
      "@acme/qqbot-plugin-hello": {
        greeting: "Good morning",
      },
    },
  },
});
```

Or in `qqbot.plugins.json`:

```json
{
  "plugins": ["file:../@acme/qqbot-plugin-hello"],
  "options": {
    "@acme/qqbot-plugin-hello": {
      "greeting": "Good morning"
    }
  }
}
```

See [Configuration](./configuration.md) for merge order.

## 7. Verify

Start the bot:

```bash
pnpm dev
```

Send in QQ:

```text
/hello
/hello Alice
```

Expected:

```text
Good morning, Tester
Good morning, Alice
```

If nothing happens:

1. `qqbot plugin list` shows the plugin.
2. Startup logs show `plugin:loaded` or an error.
3. The group mention gate is satisfied.
4. The command prefix is `/`.
5. The plugin `scope` matches how it is loaded.

## 8. Development loop

```bash
# Terminal 1: plugin
pnpm build --watch

# Terminal 2: bot
pnpm dev
```

`tsx watch` watches the project `src`, not `node_modules` plugins. Rebuild and restart the bot, or touch a file under `src` to trigger a reload.

## 9. Publish

```bash
pnpm build
npm pack --dry-run
npm publish --access public
```

Then in the bot project:

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
qqbot plugin lock
```

See [Build and publish](./publishing.md).

## 10. Next steps

- Args and authorization: [Commands](./commands.md).
- All messages: [Events](./events.md).
- Timers and background connections: [Lifecycle](./lifecycle.md) and [Best practices](./best-practices.md).
- Untrusted code: [Sandbox](./sandbox.md).
