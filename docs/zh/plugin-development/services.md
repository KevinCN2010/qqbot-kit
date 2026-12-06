# 依赖注入与跨插件服务

插件可以通过 DI 容器共享服务。常见场景：一个插件提供数据库连接、天气客户端或配置，另一个插件消费它。

## 1. 容器基础

```ts
import { Container, token } from "@qqbot-kit/core";

interface Clock {
  now(): number;
}

const ClockToken = token<Clock>("clock");
const container = new Container();

container.register(ClockToken, () => ({ now: () => Date.now() }), "singleton");
const clock = await container.resolve(ClockToken);
```

生命周期：

| 生命周期 | 行为 |
|---|---|
| `singleton` | 容器内只创建一次 |
| `transient` | 每次 resolve 都创建 |
| `scoped` | 当前容器作用域内只创建一次 |

## 2. 核心服务

运行时预先注册：

```ts
const CORE_SERVICES = {
  app: token("qqbot.app"),
  logger: token("qqbot.logger"),
  config: token("qqbot.config"),
  events: token("qqbot.events"),
  commands: token("qqbot.commands"),
  storage: token("qqbot.storage"),
  container: token("qqbot.container"),
};
```

也可以按字符串名解析：

```ts
const logger = await ctx.resolve("logger");
```

## 3. 插件提供服务

```ts
import { definePlugin } from "@qqbot-kit/core";

export interface WeatherService {
  query(city: string): Promise<{ city: string; temp: number }>;
}

export default definePlugin({
  name: "@acme/plugin-weather-service",
  provide: ["weather-service"],
  apply(ctx) {
    const cache = new Map<string, { temp: number; at: number }>();

    ctx.provide("weather-service", {
      async query(city: string) {
        const cached = cache.get(city);
        if (cached && Date.now() - cached.at < 60_000) {
          return { city, temp: cached.temp };
        }
        const response = await fetch(`https://api.example.com/weather?city=${encodeURIComponent(city)}`);
        const data = (await response.json()) as { temp: number };
        cache.set(city, { temp: data.temp, at: Date.now() });
        return { city, temp: data.temp };
      },
    } satisfies WeatherService);
  },
});
```

`ctx.provide(name, value)` 会把值写入当前容器。

## 4. 插件消费服务

```ts
import { definePlugin } from "@qqbot-kit/core";
import type { WeatherService } from "@acme/plugin-weather-service";

export default definePlugin({
  name: "@acme/plugin-weather-command",
  inject: ["weather-service"],
  dependencies: ["@acme/plugin-weather-service"],
  async apply(ctx) {
    const weather = await ctx.resolve<WeatherService>("weather-service");

    ctx.commands.register({
      name: "weather",
      description: "查询天气",
      async run(c) {
        const city = String(c.args[0] ?? "北京");
        const result = await weather.query(city);
        await c.reply(`${result.city}：${result.temp}°C`);
      },
    });
  },
});
```

## 5. inject 的检查时机

`inject` 在 `apply` 之前检查：

```ts
for (const service of plugin.definition.inject ?? []) {
  if (!this.options.container.has(token(service))) {
    throw new Error(`插件 ${plugin.name} 依赖的服务未注册：${service}`);
  }
}
```

因此 provider 必须先 `apply` 并调用 `provide`。排序依赖 `provide` 声明：

```ts
// provider
provide: ["weather-service"]

// consumer
inject: ["weather-service"]
```

运行时据此把 provider 排在 consumer 前面。

如果 provider 没有声明 `provide`，consumer 会报“服务未注册”。

## 6. dependencies 与 inject 的区别

| 字段 | 作用 | 匹配对象 | 是否检查存在 |
|---|---|---|---|
| `dependencies` | 插件排序 | 插件名 | 不存在时忽略 |
| `provide` | 声明提供的服务 | 服务名 | - |
| `inject` | 声明依赖的服务 | 服务名 | 不存在时报错 |

`dependencies` 适合“必须先加载某个插件，但不直接使用其服务”的场景。

## 7. 循环依赖

```ts
// A
provide: ["a"],
inject: ["b"],

// B
provide: ["b"],
inject: ["a"],
```

启动时报错：

```text
插件依赖存在循环：@acme/plugin-a
```

拆分为单向依赖，或把共享服务放到第三个插件。

## 8. scope 与容器

- app scope 插件使用根容器。
- bot scope 插件使用 Bot 子容器。
- 子容器可以解析父容器的服务。
- 父容器不能解析子容器的服务。

因此：

```ts
// app 插件提供
ctx.provide("global-service", value);

// bot 插件消费：可以
await ctx.resolve("global-service");

// bot 插件提供
ctx.provide("bot-service", value);

// app 插件消费：不可以（根容器看不到子容器）
```

跨 scope 服务统一放 app scope。

## 9. 服务清理

服务如果需要清理，在提供方注册 `ctx.effect`：

```ts
apply(ctx) {
  const connection = createConnection();
  ctx.provide("db", connection);
  ctx.effect(() => connection.close());
}
```

消费方不要关闭提供方的资源。

## 10. 命令上下文中的容器

`CommandContext.services` 是当前 Bot 的子容器：

```ts
ctx.commands.register({
  name: "db",
  async run(c) {
    const db = await c.services?.resolve<Database>(token("db"));
    // ...
  },
});
```

需要 token 时，从提供方包导出：

```ts
// provider 包
export const DB_TOKEN = token<Database>("db");

// consumer
import { DB_TOKEN } from "@acme/plugin-db";
const db = await ctx.resolve(DB_TOKEN.id as string);
```

当前 `ctx.resolve` 只接受字符串名，`Container.resolve` 接受 token。插件间共享时，建议同时导出字符串常量：

```ts
export const DB_SERVICE = "acme.db";
export const DB_TOKEN = token<Database>(DB_SERVICE);
```

## 11. 沙箱限制

沙箱插件：

- 不能 `inject`（加载时直接报错）。
- 不能 `provide` / `resolve`（调用时抛错）。
- 不能访问 `ctx.container`。

需要跨插件服务时，使用非沙箱插件，或通过 HTTP/存储间接通信。

## 12. 完整示例：共享 HTTP 客户端

```ts
// @acme/plugin-http
import { definePlugin } from "@qqbot-kit/core";

export interface HttpClient {
  get<T>(url: string): Promise<T>;
}

export const HTTP_SERVICE = "acme.http";

export default definePlugin({
  name: "@acme/plugin-http",
  provide: [HTTP_SERVICE],
  apply(ctx) {
    const client: HttpClient = {
      async get<T>(url: string): Promise<T> {
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as T;
      },
    };
    ctx.provide(HTTP_SERVICE, client);
  },
});
```

```ts
// @acme/plugin-weather
import { definePlugin } from "@qqbot-kit/core";
import { HTTP_SERVICE, type HttpClient } from "@acme/plugin-http";

export default definePlugin({
  name: "@acme/plugin-weather",
  inject: [HTTP_SERVICE],
  async apply(ctx) {
    const http = await ctx.resolve<HttpClient>(HTTP_SERVICE);
    ctx.commands.register({
      name: "weather",
      async run(c) {
        const data = await http.get<{ temp: number }>("https://api.example.com/weather");
        await c.reply(`${data.temp}°C`);
      },
    });
  },
});
```

下一章：[消息与媒体](./messaging.md)。
