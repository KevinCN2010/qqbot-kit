# @qqbot-kit/plugin-lab-sandbox

沙箱能力实验室，qqbot-kit 官方测试插件。**不发布到 npm**。

## 覆盖能力

| 能力 | 测试命令 |
|---|---|
| 命令注册/执行 | `/sandbox-echo <text>` |
| 存储 IPC 代理 | `/sandbox-storage` |
| 事件订阅 | `/sandbox-events` |
| 白名单 fetch | `/sandbox-fetch` |
| 非白名单 fetch | `/sandbox-fetch-denied` |
| 能力边界 | `/sandbox-limits` |
| bot 代理发送 | `/sandbox-send` |
| 日志代理 | `/sandbox-log` |
| `ctx.app` 快照 | `/sandbox-app` |
| 综合报告 | `/sandbox-report` |

## 安装

先构建：

```bash
pnpm --filter @qqbot-kit/plugin-lab-sandbox build
```

在机器人项目中添加：

```json
{
  "plugins": [
    "file:/home/YanSui/Project/qqbot-kit/packages/plugin-lab-sandbox"
  ]
}
```

插件清单声明：

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["example.com"]
  }
}
```

`/sandbox-fetch` 访问 `https://example.com`，`/sandbox-fetch-denied` 访问 `https://example.org`，用于验证白名单。

## 说明

- `private: true`，不会被发布。
- 沙箱命令的 zod `args` 在子进程执行；未声明 `args` 时 `c.args` 是字符串数组。
- 沙箱不支持中间件、DI、跨插件服务、流式和 `localPath` 媒体；`/sandbox-limits` 会输出这些限制的实际错误。
- `ctx.app` 在沙箱中只有 `{ cwd }`。
