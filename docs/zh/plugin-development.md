# 插件开发

插件开发文档已按功能拆分到 [`plugin-development/`](./plugin-development/README.md) 目录。

## 目录

- [总览与学习路径](./plugin-development/README.md)
- [快速开始](./plugin-development/getting-started.md)
- [插件包与清单](./plugin-development/manifest.md)
- [生命周期与依赖](./plugin-development/lifecycle.md)
- [插件上下文](./plugin-development/context.md)
- [命令](./plugin-development/commands.md)
- [事件](./plugin-development/events.md)
- [中间件](./plugin-development/middleware.md)
- [存储](./plugin-development/storage.md)
- [依赖注入与跨插件服务](./plugin-development/services.md)
- [消息与媒体](./plugin-development/messaging.md)
- [配置](./plugin-development/configuration.md)
- [沙箱](./plugin-development/sandbox.md)
- [测试](./plugin-development/testing.md)
- [构建与发布](./plugin-development/publishing.md)
- [最佳实践](./plugin-development/best-practices.md)
- [故障排查](./plugin-development/troubleshooting.md)

## 最小示例

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/qqbot-plugin-hello",
  apply(ctx) {
    ctx.commands.register(
      defineCommand({
        name: "hello",
        description: "示例命令",
        run: () => "你好",
      }),
    );
  },
});
```

从[快速开始](./plugin-development/getting-started.md)读起。
