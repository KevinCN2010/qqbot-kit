# Configuration

Plugin configuration has three parts: `configSchema` defines the shape, project config supplies values, and the runtime merges and validates them.

## 1. configSchema

```ts
import { definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

const configSchema = z.object({
  market: z.string().default("zh-CN"),
  resolution: z.enum(["1920x1080", "UHD"]).default("1920x1080"),
  caption: z.boolean().default(true),
});

export default definePlugin({
  name: "@acme/plugin-image",
  configSchema,
  apply(ctx, config) {
    const market = String(config.market);
    const caption = Boolean(config.caption);
  },
});
```

Validation failure prevents startup:

```text
Plugin @acme/plugin-image config validation failed:
Invalid input: expected string, received number
  at market
```

## 2. Sources

### qqbot.config.ts

```ts
import { defineConfig } from "@qqbot-kit/core";

export default defineConfig({
  bots: [{ alias: "main" }],
  plugins: {
    options: {
      "@acme/plugin-image": {
        market: "en-US",
        caption: false,
      },
    },
  },
});
```

### qqbot.plugins.json

```json
{
  "plugins": ["@acme/plugin-image"],
  "options": {
    "@acme/plugin-image": {
      "market": "en-US"
    }
  }
}
```

### Inline entry options

```json
{
  "plugins": [
    {
      "package": "@acme/plugin-image",
      "options": {
        "caption": false
      }
    }
  ]
}
```

## 3. Merge order

Later values override earlier ones:

```text
config.plugins.options[definition.name]
config.plugins.options[packageName]
config.plugins.options[info.name]
entry.options
```

`definition.name` is `definePlugin({ name })`; `packageName` is `package.json` `name`; `info.name` is the manifest display name or package name.

Config file and manifest merge:

```text
entries: config.entries + manifest.plugins
disabled: config.disabled + manifest.disabled
options: { ...config.options, ...manifest.options }
```

`options` is a shallow merge: a plugin key in `qqbot.plugins.json` replaces the whole object.

## 4. Environment interpolation

The whole config is interpolated at load:

```ts
plugins: {
  options: {
    "@acme/plugin-image": {
      market: "${IMAGE_MARKET:-zh-CN}",
    },
  },
}
```

Supported:

```text
${VAR}
${VAR:-default}
```

Missing variables without defaults become empty strings.

## 5. Defaults

zod `.default()` fills values during parsing. `apply` receives a config with defaults applied.

## 6. Types

`config` is `Record<string, unknown>`. Infer from zod:

```ts
type PluginConfig = z.infer<typeof configSchema>;

apply(ctx, rawConfig) {
  const config = configSchema.parse(rawConfig) as PluginConfig;
}
```

The runtime already validated once; this `parse` is mainly for TypeScript narrowing.

## 7. Nested config

```ts
const configSchema = z.object({
  api: z.object({
    baseUrl: z.string().url().default("https://api.example.com"),
    timeoutMs: z.number().int().positive().default(10_000),
  }),
  features: z.object({
    cache: z.boolean().default(true),
  }).default({}),
});
```

```json
{
  "options": {
    "@acme/plugin-api": {
      "api": {
        "baseUrl": "https://api.example.com"
      }
    }
  }
}
```

zod fills missing nested defaults.

## 8. Secrets

Do not commit AppSecret or tokens in `qqbot.plugins.json`. Use:

- Environment interpolation.
- `.env.local` (not committed).
- An external secret manager.

```ts
const token = process.env.WEATHER_API_TOKEN ?? String(config.token ?? "");
```

Never log full tokens.

## 9. Changes

Config is read at startup. Restart after changes:

```bash
pnpm dev
```

There is no runtime hot reload for plugin config.

## 10. Validation errors

Common causes:

- Type mismatch (`port` as a string).
- Missing required field.
- Enum value out of range.
- Number out of bounds.

The error includes the plugin name and zod path.

## 11. Multiple bots

Plugin config is global. For per-bot settings:

- Put a map in config: `{ "main": {...}, "backup": {...} }`.
- Branch on `ctx.bot.accountId` or the message source.

## 12. Sandbox

Sandbox plugins receive the same `config` over IPC. Keep it structured-cloneable JSON: strings, numbers, booleans, arrays, objects. Avoid functions and class instances.

Network allowlists live in the manifest, not config:

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["api.example.com"]
  }
}
```

## 13. Complete example

```ts
import { definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

const configSchema = z.object({
  baseUrl: z.string().url().default("https://api.example.com"),
  token: z.string().optional(),
  timeoutMs: z.coerce.number().int().positive().default(10_000),
  cacheTtlMs: z.coerce.number().int().nonnegative().default(60_000),
});

export default definePlugin({
  name: "@acme/plugin-api",
  configSchema,
  apply(ctx, rawConfig) {
    const config = configSchema.parse(rawConfig);
    const token = process.env.ACME_API_TOKEN ?? config.token ?? "";
    if (!token) {
      ctx.logger.warn?.("ACME_API_TOKEN is not configured");
    }

    const cache = new Map<string, { value: unknown; at: number }>();

    ctx.commands.register({
      name: "api-test",
      description: "Test the API",
      async run(c) {
        const started = Date.now();
        const response = await fetch(`${config.baseUrl}/ping`, {
          headers: token ? { authorization: `Bearer ${token}` } : undefined,
          signal: AbortSignal.timeout(config.timeoutMs),
        });
        const body = await response.text();
        await c.reply(`HTTP ${response.status} ${Date.now() - started}ms\n${body.slice(0, 200)}`);
      },
    });

    ctx.effect(() => cache.clear());
  },
});
```

Config:

```ts
plugins: {
  options: {
    "@acme/plugin-api": {
      baseUrl: "${ACME_API_BASE_URL:-https://api.example.com}",
      timeoutMs: 5000,
      cacheTtlMs: 30000,
    },
  },
}
```

Next: [Sandbox](./sandbox.md).
