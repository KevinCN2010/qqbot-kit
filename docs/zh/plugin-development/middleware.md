# 中间件

中间件位于消息处理链上，可以读取、修改、拦截消息，也可以在所有消息前执行统一逻辑。它比命令和事件更底层。

## 1. 注册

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

`ctx.middleware.use` 接受 SDK 的 `Middleware` 函数。

## 2. 执行顺序

应用启动时，每个 Bot 的中间件链按以下顺序组装：

```text
errorHandler
messageFilter
contentSanitizer
mentionGate
rateLimiter（配置了才启用）
concurrencyGuard
accessPolicy（配置了才启用）
agent 预设（quoteRef / historyBuffer / envelopeFormatter / typingIndicator）
插件注册的中间件（按注册顺序）
命令中间件
message 事件
```

关键点：

- 插件中间件在预设之后、命令中间件之前。
- 命令匹配后，命令中间件会 `stop`，不再进入 `message` 事件。
- 插件中间件可以调用 `ctx.stop()` 拦截后续处理。

## 3. 注册时机

只有 **app scope** 插件在 `apply` 中注册的中间件会生效。

原因：应用初始化顺序是：

```text
加载 app scope 插件
  -> 创建 Bot runtime
     -> applyMiddleware（读取 ctx.middleware 注册表）
     -> 加载 bot scope 插件
```

bot scope 插件加载时，中间件链已经组装完成，之后再 `use` 不会生效。

如果需要按 Bot 定制中间件，可以：

- 在 app scope 插件中注册一个中间件，内部用 `ctx.bot` 或消息来源判断。
- 或在 `qqbot.config.ts` 的 `middleware.use` 中注册工厂函数。

## 4. 中间件签名

```ts
type Middleware = (
  ctx: MiddlewareContext,
  next: () => Promise<void>,
) => Promise<void>;
```

`MiddlewareContext` 常用字段：

| 字段 | 说明 |
|---|---|
| `ctx.bot` | 当前 Bot |
| `ctx.message` | 入站消息 |
| `ctx.replyTarget` | 回复目标 |
| `ctx.state` | 本次消息的共享状态 |
| `ctx.log` | 日志 |
| `ctx.stop(reason?)` | 停止后续处理 |
| `ctx.signal` | 中止信号 |
| `ctx.receivedAt` | 接收时间 |
| `ctx.stopped` | 是否已停止 |
| `ctx.stopReason` | 停止原因 |
| `ctx.abort()` | 中止 |
| `ctx.aborted` | 是否已中止 |

## 5. 常见模式

### 计时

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

### 日志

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

### 关键词拦截

```ts
const blockAds: Middleware = async (ctx, next) => {
  if (ctx.message.content.includes("加群")) {
    ctx.stop("blocked");
    return;
  }
  await next();
};
```

### 内容改写

```ts
const normalize: Middleware = async (ctx, next) => {
  ctx.message.content = ctx.message.content.replace(/\s+/g, " ").trim();
  await next();
};
```

### 白名单

```ts
const allowlist = new Set(["user-openid-1"]);

const onlyAllowed: Middleware = async (ctx, next) => {
  if (ctx.message.kind === "c2c" && !allowlist.has(ctx.message.senderId)) {
    ctx.stop("not-allowed");
    return;
  }
  await next();
};
```

### 在 state 中传递数据

```ts
const trace: Middleware = async (ctx, next) => {
  ctx.state.traceId = crypto.randomUUID();
  await next();
};

// 命令中读取
run(c) {
  return String(c.state.traceId);
}
```

## 6. 与配置中间件的关系

`qqbot.config.ts` 也支持注册中间件：

```ts
middleware: {
  preset: "standard",
  use: [
    (runtime) => async (ctx, next) => {
      runtime.logger.info("bot", { alias: runtime.bot.accountId });
      await next();
    },
  ],
}
```

`middleware.use` 是工厂函数，接收 `{ bot, app, logger, storage }`，返回中间件。

插件中间件和配置中间件的区别：

| 方式 | 时机 | 适用 |
|---|---|---|
| `ctx.middleware.use` | 插件 `apply` | 插件自带逻辑 |
| `middleware.use` | 配置加载 | 项目级定制 |

两者都会在命令中间件之前执行。

## 7. 预设中间件

### minimal

只包含 `errorHandler`。

### standard

包含：

- `errorHandler`
- `messageFilter`：过滤自己发的消息、5 秒去重
- `contentSanitizer`：去掉 @ 机器人、压缩空白
- `mentionGate`：群里是否需要 @
- `rateLimiter`：可选
- `concurrencyGuard`：队列/丢弃/中止/合并
- `accessPolicy`：可选

### agent

在 standard 基础上增加：

- `quoteRef`：引用解析
- `historyBuffer`：历史消息
- `envelopeFormatter`：上下文组装
- `typingIndicator`：输入中提示

## 8. 群消息门禁

`mentionGate` 默认要求群里 @ 机器人才处理：

```ts
middleware: {
  mention: {
    requireMentionInGroup: false,
  },
}
```

关闭后，群里所有消息都会进入命令和事件。适合需要监听全部群消息的机器人。

注意：关闭门禁后，命令也会对群里所有以 `/` 开头的消息生效。

## 9. 并发控制

```ts
middleware: {
  concurrency: {
    strategy: "queue",
    maxQueue: 20,
    maxProcessingMs: 30_000,
  },
}
```

策略：

- `queue`：排队
- `drop`：丢弃新消息
- `abort`：中止旧任务
- `merge`：合并

插件不应自己再实现全局队列，优先使用预设。

## 10. 沙箱限制

沙箱插件不能注册中间件：

```ts
ctx.middleware.use(...) // throw: sandbox: middleware is not supported
```

需要中间件时，把插件改为非沙箱，或在机器人项目的 `middleware.use` 中实现。

## 11. 调试

- 在中间件中记录 `ctx.message.content`、`kind`、`senderId`。
- 用 `ctx.stopReason` 判断消息被哪个环节拦截。
- 命令不触发时，先确认是否被 `mentionGate` 或 `accessPolicy` 拦截。
- 打开 `logging.level: "debug"` 查看 SDK 日志。

## 12. 完整示例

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
      description: "查看消息计数",
      authorize: (c) => c.message.senderId === "admin-openid" || "无权限。",
      run: () =>
        [...metrics.entries()]
          .map(([key, value]) => `${key}=${value}`)
          .join("\n") || "暂无数据",
    });
  },
});
```

下一章：[存储](./storage.md)。
