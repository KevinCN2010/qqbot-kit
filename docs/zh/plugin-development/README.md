# 插件开发

本目录是 qqbot-kit 插件开发的完整参考。插件是一个 npm 包或本地目录，导出 `definePlugin` 对象，通过 `apply(ctx, config)` 接入机器人运行时。

## 插件能做什么

| 能力 | API | 沙箱可用 |
|---|---|---|
| 注册命令 | `ctx.commands.register` | 是 |
| 订阅事件 | `ctx.events.on` | 是（`bot:message` / `bot:interaction` / `bot:raw`） |
| 读写插件存储 | `ctx.storage` | 是（IPC 代理） |
| 发送消息与媒体 | `ctx.bot.*`、`ctx.reply` | 是（代理方法） |
| 调用 OpenAPI | `ctx.bot.api.*` | 是 |
| 注册中间件 | `ctx.middleware.use` | 否 |
| 依赖注入 / 跨插件服务 | `ctx.container`、`ctx.provide`、`ctx.resolve` | 否 |
| 读取完整应用对象 | `ctx.app` | 否（只有 `cwd`） |
| 流式消息 | `ctx.stream()`、`ctx.bot.openStream` | 否 |
| 本地文件作为媒体 | `{ localPath }` | 否 |

## 学习路径

1. [快速开始](./getting-started.md) — 创建、构建、链接、跑通第一个命令。
2. [插件包与清单](./manifest.md) — `package.json`、入口解析、scope、版本兼容。
3. [生命周期](./lifecycle.md) — `apply`、`onReady`、`onStop`、`ctx.effect`、依赖排序。
4. [插件上下文](./context.md) — `ctx` 每个字段的含义。
5. [命令](./commands.md) — 参数、选项、权限、冷却、返回值。
6. [事件](./events.md) — `bot:message`、`bot:interaction`、`bot:raw` 与自定义事件。
7. [中间件](./middleware.md) — 消息处理链与注册时机。
8. [存储](./storage.md) — 命名空间、TTL、文件/内存驱动。
9. [依赖注入与跨插件服务](./services.md) — `provide` / `inject` / `resolve`。
10. [消息与媒体](./messaging.md) — 文本、Markdown、图片、文件、语音、流式。
11. [配置](./configuration.md) — `configSchema`、选项合并、环境变量。
12. [沙箱](./sandbox.md) — 子进程隔离、网络白名单、能力边界。
13. [测试](./testing.md) — `@qqbot-kit/testing`、命令测试、事件测试。
14. [构建与发布](./publishing.md) — tsup、`npm pack`、发布、锁文件。
15. [最佳实践](./best-practices.md) — 安全、幂等、性能、清理。
16. [故障排查](./troubleshooting.md) — 常见错误与诊断方法。

## 最小插件

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

export default definePlugin({
  name: "@acme/qqbot-plugin-hello",
  configSchema: z.object({
    greeting: z.string().default("你好"),
  }),
  apply(ctx, config) {
    ctx.commands.register(
      defineCommand({
        name: "hello",
        description: "示例命令",
        async run(c) {
          await c.reply(`${String(config.greeting)}，${c.message.senderName ?? "朋友"}`);
        },
      }),
    );
  },
});
```

在机器人项目中安装：

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
pnpm dev
```

在 QQ 里发送 `/hello`，收到问候即表示插件链路正常。

## 官方插件源码

官方插件是最好的参考实现：

| 插件 | 参考点 |
|---|---|
| `@qqbot-kit/plugin-admin` | 命令权限、读取 `ctx.app`、多命令注册 |
| `@qqbot-kit/plugin-health` | 启动 HTTP 服务、`ctx.effect` 清理 |
| `@qqbot-kit/plugin-scheduler` | `onReady` 启动 cron、配置数组、`ctx.effect` 停止 |
| `@qqbot-kit/plugin-bing-image` | 沙箱插件、`fetch`、缓存、发送图片 |

源码位于仓库 `packages/plugin-*`。

## 相关文档

- [插件使用](../plugins.md) — 安装、锁文件、官方插件。
- [运行时 API](../runtime.md) — 应用、DI、命令、中间件、事件。
- [沙箱](../sandbox.md) — 沙箱总览（与开发篇互为补充）。
- [CLI 参考](../cli.md) — `qqbot plugin` 与 `qqbot scheduler` 命令。
