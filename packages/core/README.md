# @qqbot-kit/core

qqbot-kit 运行时框架。基于 `@tencent-connect/qqbot-nodejs`。

```ts
import { createAppFromConfig } from "@qqbot-kit/core";

const { app } = await createAppFromConfig();
await app.start();
await app.wait();
```

提供：

- `defineConfig`、`createApp`、`createAppFromConfig`
- DI 容器、应用生命周期、多 Bot
- 插件加载、命令路由、中间件预设
- 内存/文件存储、会话持久化、结构化日志
- `defineCommand`、`definePlugin`

完整文档见仓库 `docs/`。
