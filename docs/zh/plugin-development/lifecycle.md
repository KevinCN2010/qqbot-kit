# 生命周期与依赖

插件从加载到停止经历固定阶段。理解这些阶段可以避免“为什么中间件没生效”“为什么 onReady 里拿不到 Bot”之类的问题。

## 1. 定义

```ts
import { definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/qqbot-plugin-demo",
  dependencies: ["@acme/qqbot-plugin-base"],
  inject: ["weather-service"],
  provide: ["demo-service"],
  configSchema: z.object({}),
  apply(ctx, config) {
    // 注册命令、事件、存储、服务
  },
  onReady(ctx) {
    // 所有 Bot 已连接
  },
  onStop(ctx) {
    // 应用停止前
  },
});
```

字段：

| 字段 | 说明 |
|---|---|
| `name` | 运行时名称，也是存储命名空间和日志标识 |
| `dependencies` | 依赖的其他插件名，用于排序 |
| `inject` | 依赖的服务名，加载前检查是否存在 |
| `provide` | 提供的服务名，用于排序 |
| `configSchema` | zod schema，解析插件配置 |
| `apply` | 必需，注册能力的入口 |
| `onReady` | 所有 Bot 就绪后调用 |
| `onStop` | 停止前调用 |

## 2. 加载流程

```text
读取 qqbot.config.* 与 qqbot.plugins.json
  -> 解析每个插件条目（包名 / 本地路径 / 选项）
  -> 过滤 disabled 与 enabled: false
  -> 校验 qqbot.core 版本
  -> 导入模块，取出 definePlugin 对象
  -> 合并配置并执行 configSchema 校验
  -> 按 dependencies / provide-inject 拓扑排序
  -> 按 scope 过滤（app 或 bot）
  -> 依次 apply(ctx, config)
  -> Bot 启动
  -> 依次 onReady(ctx)
  -> 运行中
  -> 依次 onStop(ctx)
  -> 逆序执行 ctx.effect 清理函数
```

### app scope 与 bot scope

应用初始化顺序（简化）：

```text
App.init()
  -> 加载 app scope 插件
  -> 加载 src/commands
  -> 为每个 Bot 创建 runtime
     -> 应用中间件预设
     -> 加载 bot scope 插件
  -> App.start()
     -> 启动 Bot
     -> 等待 READY
     -> app 插件 onReady
     -> 每个 Bot 的 bot 插件 onReady
```

这意味着：

- `app` 插件在 Bot 创建前加载，可以注册中间件。
- `bot` 插件在中间件应用之后加载，注册的中间件不会生效。
- `bot` 插件的 `apply` 可以拿到 `ctx.bot`。
- `app` 插件的 `ctx.bot` 是 `undefined`。

## 3. apply

`apply` 是唯一必需的钩子，负责注册所有能力：

```ts
apply(ctx, config) {
  ctx.commands.register(/* ... */);
  ctx.events.on("bot:message", /* ... */);
  ctx.middleware.use(/* ... */);
  ctx.provide("demo-service", { /* ... */ });
  ctx.effect(() => { /* cleanup */ });
}
```

规则：

- 可以同步或异步。
- 抛错会阻止应用启动。
- 不要在 `apply` 里做长时间阻塞操作；启动阶段保持轻量。
- 需要等 Bot 连接后才能做的事放到 `onReady`。
- 需要定时器、连接、监听器的，用 `ctx.effect` 注册清理。

## 4. onReady

所有 Bot 进入 READY 后调用：

```ts
onReady(ctx) {
  // 此时 ctx.bot 已连接（bot scope）
  // 可以发送启动通知、启动 cron、建立外部连接
}
```

顺序：

1. app scope 插件的 `onReady`。
2. 每个 Bot 的 bot scope 插件的 `onReady`。

注意：

- 如果某个 Bot 启动失败，`onReady` 可能不会执行。
- `onReady` 抛错会阻止 `app.start()` 完成。
- 不要在 `onReady` 里再次注册命令（命令应在 `apply` 注册）。

## 5. onStop

应用停止前调用，按插件加载的逆序：

```ts
onStop(ctx) {
  // 停止接收新任务
  // 关闭外部连接
  // 刷新缓冲区
}
```

顺序：

1. 每个 Bot 的 bot scope 插件 `onStop`。
2. app scope 插件 `onStop`。
3. `ctx.effect` 清理函数逆序执行。

`onStop` 抛错会被记录，但不会阻止其他插件停止。

## 6. ctx.effect

`ctx.effect` 注册清理函数，在 `onStop` 之后逆序执行：

```ts
apply(ctx) {
  const timer = setInterval(() => { /* ... */ }, 60_000);
  ctx.effect(() => clearInterval(timer));

  const server = createServer();
  server.listen(3000);
  ctx.effect(() => new Promise<void>((resolve) => server.close(() => resolve())));
}
```

规则：

- 清理函数可以返回 Promise。
- 逆序执行，后注册的先清理。
- 单个清理抛错会被记录，不影响其他清理。
- 插件被卸载或应用停止时都会执行。

推荐把所有需要释放的资源都挂到 `ctx.effect`：

- `setInterval` / `setTimeout`
- HTTP / WebSocket 服务
- 数据库连接
- 文件监听
- 事件订阅（`ctx.events.on` 已返回取消函数）
- cron 任务

## 7. 依赖排序

### dependencies

按插件名声明依赖：

```ts
export default definePlugin({
  name: "@acme/plugin-b",
  dependencies: ["@acme/plugin-a"],
  apply(ctx) { /* ... */ },
});
```

排序后 `plugin-a` 先 `apply`。如果依赖的插件不在本次加载列表中，会被忽略，不报错。

### provide / inject

按服务名声明：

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
    ctx.commands.register(/* 使用 weather */);
  },
});
```

规则：

- 排序只根据 `provide` 声明，不根据运行时实际调用。
- `inject` 在 `apply` 前检查容器中是否已有该服务。
- 服务不存在会报错：`插件 X 依赖的服务未注册：weather-service`。
- 循环依赖会报错：`插件依赖存在循环：X`。
- `provide` 和 `inject` 只在进程内有效，沙箱插件不支持。

### 跨 scope 依赖

app scope 插件和 bot scope 插件使用不同的容器：

- app 插件写入根容器。
- bot 插件写入该 Bot 的子容器。

bot 插件可以解析根容器的服务；app 插件不能解析 bot 子容器的服务。跨 scope 的服务依赖建议统一放在 app scope。

## 8. 加载失败

以下情况会阻止应用启动：

- 入口文件不存在。
- 模块没有导出有效的 `definePlugin` 对象。
- `qqbot.core` 版本不匹配。
- `configSchema` 校验失败。
- `dependencies` / `inject` 循环或缺失。
- `apply` 抛错。
- 命令重复注册。
- 沙箱插件声明了 `inject`。

日志会包含插件名、入口路径和错误信息。修复后重启即可。

## 9. 热重载

`qqbot dev` 使用 `tsx watch` 监听项目 `src`，插件源码变化不会自动触发机器人重启。开发时建议：

```bash
# 终端 1
pnpm build --watch

# 终端 2
pnpm dev
```

插件构建完成后，手动重启机器人，或修改一次 `src` 下的文件触发 `tsx watch`。

## 10. 完整示例

```ts
import { definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

const configSchema = z.object({
  intervalMs: z.number().int().positive().default(60_000),
  channel: z.string().optional(),
});

export default definePlugin({
  name: "@acme/qqbot-plugin-heartbeat",
  configSchema,
  apply(ctx, config) {
    const interval = Number(config.intervalMs ?? 60_000);
    const timer = setInterval(() => {
      ctx.logger.info("heartbeat", { at: new Date().toISOString() });
    }, interval);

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

下一章：[插件上下文](./context.md)。
