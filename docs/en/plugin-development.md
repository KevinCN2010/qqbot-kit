# Plugin Development

Plugin development documentation has been split by topic into the [`plugin-development/`](./plugin-development/README.md) directory.

## Contents

- [Overview and learning path](./plugin-development/README.md)
- [Getting started](./plugin-development/getting-started.md)
- [Package and manifest](./plugin-development/manifest.md)
- [Lifecycle and dependencies](./plugin-development/lifecycle.md)
- [Plugin context](./plugin-development/context.md)
- [Commands](./plugin-development/commands.md)
- [Events](./plugin-development/events.md)
- [Middleware](./plugin-development/middleware.md)
- [Storage](./plugin-development/storage.md)
- [Dependency injection and services](./plugin-development/services.md)
- [Messages and media](./plugin-development/messaging.md)
- [Configuration](./plugin-development/configuration.md)
- [Sandbox](./plugin-development/sandbox.md)
- [Testing](./plugin-development/testing.md)
- [Build and publish](./plugin-development/publishing.md)
- [Best practices](./plugin-development/best-practices.md)
- [Troubleshooting](./plugin-development/troubleshooting.md)

## Minimal example

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/qqbot-plugin-hello",
  apply(ctx) {
    ctx.commands.register(
      defineCommand({
        name: "hello",
        description: "Example command",
        run: () => "hello",
      }),
    );
  },
});
```

Start with [Getting started](./plugin-development/getting-started.md).
