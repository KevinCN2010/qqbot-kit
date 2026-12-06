# 配置

插件配置由三部分组成：`configSchema` 定义结构，项目配置提供值，运行时合并并校验。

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

`configSchema` 必须是 `z.ZodTypeAny`。校验失败会阻止应用启动：

```text
插件 @acme/plugin-image 配置校验失败：
✖ Invalid input: expected string, received number
  → at market
```

## 2. 配置来源

插件配置可以写在：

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

### 条目内联选项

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

## 3. 合并顺序

运行时按以下顺序合并，后面的覆盖前面的：

```text
config.plugins.options[definition.name]
config.plugins.options[packageName]
config.plugins.options[info.name]
entry.options
```

其中：

- `definition.name` 是 `definePlugin({ name })`。
- `packageName` 是 `package.json` 的 `name`。
- `info.name` 是清单 `displayName` 或包名，可能被 `definition.name` 覆盖。
- `entry.options` 是条目内联选项，优先级最高。

`qqbot.config.ts` 与 `qqbot.plugins.json` 的合并：

```text
entries: config.entries + manifest.plugins
disabled: config.disabled + manifest.disabled
options: { ...config.options, ...manifest.options }
```

`options` 是浅合并：同名插件键整个对象被 `qqbot.plugins.json` 覆盖，不会逐字段合并。

## 4. 环境变量插值

加载配置时会对整个配置对象做插值：

```ts
plugins: {
  options: {
    "@acme/plugin-image": {
      market: "${IMAGE_MARKET:-zh-CN}",
    },
  },
}
```

支持：

```text
${VAR}
${VAR:-default}
```

未设置且没有默认值时替换为空字符串。

## 5. 默认值

zod 的 `.default()` 会在解析时填充：

```ts
configSchema: z.object({
  intervalMs: z.coerce.number().int().positive().default(60_000),
}),
```

`apply` 收到的 `config` 已包含默认值，不需要再写 `??`。但为了类型安全，仍建议在代码中使用局部变量：

```ts
apply(ctx, config) {
  const intervalMs = Number(config.intervalMs);
}
```

## 6. 配置类型

`config` 的类型是 `Record<string, unknown>`。可以用 zod 推导：

```ts
type PluginConfig = z.infer<typeof configSchema>;

apply(ctx, rawConfig) {
  const config = configSchema.parse(rawConfig) as PluginConfig;
}
```

运行时已经校验过一次，这里的 `parse` 主要用于 TypeScript 类型收窄。

## 7. 嵌套配置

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

zod 的嵌套对象默认值会补齐缺失字段。

## 8. 敏感配置

不要把 AppSecret、token 写进 `qqbot.plugins.json` 并提交。推荐：

- 用环境变量插值。
- 用 `.env.local`（不提交）。
- 用外部 secret manager 注入环境变量。

```ts
configSchema: z.object({
  token: z.string().optional(),
}),
```

```ts
const token = process.env.WEATHER_API_TOKEN ?? String(config.token ?? "");
```

插件日志不要打印完整 token。

## 9. 配置变更

插件配置在启动时读取一次。修改后需要重启机器人：

```bash
# Ctrl+C 停止
pnpm dev
```

当前版本不支持运行时热更新配置。

## 10. 配置校验失败

常见原因：

- 类型不匹配：`port` 传了字符串。
- 必填字段缺失。
- 枚举值不在允许范围。
- 数字超出范围。

错误信息会包含插件名和 zod 的路径。修复后重启。

## 11. 多 Bot 配置

插件配置是全局的，不区分 Bot。需要按 Bot 不同配置时：

- 在配置里放映射：`{ "main": {...}, "backup": {...} }`。
- 在插件内用 `ctx.bot.accountId` 或 `c.message` 判断。

## 12. 沙箱配置

沙箱插件同样接收 `config`，通过 IPC 传递。配置必须是可结构化克隆的 JSON 数据：

- 字符串、数字、布尔、数组、对象。
- 不要放函数、类实例、Buffer（虽然 IPC 支持，但配置不建议）。

网络白名单在清单里，不在配置里：

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["api.example.com"]
  }
}
```

## 13. 完整示例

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
      ctx.logger.warn?.("ACME_API_TOKEN 未配置，接口可能不可用");
    }

    const cache = new Map<string, { value: unknown; at: number }>();

    ctx.commands.register({
      name: "api-test",
      description: "测试接口",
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

对应配置：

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

下一章：[沙箱](./sandbox.md)。
