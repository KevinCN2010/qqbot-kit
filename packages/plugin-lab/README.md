# @qqbot-kit/plugin-lab

插件能力实验室，qqbot-kit 官方测试插件。

主入口 `@qqbot-kit/plugin-lab` 自包含，启动时提供 `lab-service`，覆盖命令、事件、中间件、存储、DI、生命周期、消息发送。

`dist/service.js` 是可选入口，作为独立 provider 测试 `provide` / `inject` / `resolve`。

## 覆盖能力

| 能力 | 测试命令 |
|---|---|
| 位置参数 | `/lab-echo <text>` |
| 选项与默认值 | `/lab-options --times 3 --upper` |
| 权限 | `/lab-auth`（配置 `owners`） |
| 冷却 | `/lab-cooldown` |
| 插件存储 | `/lab-storage`、`/lab-ttl` |
| DI 服务 | `/lab-service` |
| 配置 | `/lab-config` |
| 消息与容器上下文 | `/lab-context` |
| 事件 | `/lab-events` |
| 中间件 | `/lab-middleware` |
| 生命周期 | `/lab-lifecycle` |
| 图片 | `/lab-image` |
| 文件 | `/lab-file` |
| Markdown | `/lab-markdown` |
| C2C 流式 | `/lab-stream` |
| `c.send` | `/lab-send` |
| 错误处理 | `/lab-error`、`/lab-bad-args` |
| 综合报告 | `/lab-report` |

## 安装

```bash
qqbot plugin add @qqbot-kit/plugin-lab --yes
```

或：

```bash
npm install @qqbot-kit/plugin-lab@latest
# 或
pnpm add @qqbot-kit/plugin-lab@latest
```

配置：

```json
{
  "options": {
    "@qqbot-kit/plugin-lab": {
      "greeting": "lab ready",
      "owners": []
    }
  }
}
```

`owners` 为空时 `/lab-auth` 允许所有人；填入 senderId 后只允许列表内用户。

需要单独测试 `inject` 时，可以额外添加 `dist/service.js`：

```json
{
  "plugins": [
    "@qqbot-kit/plugin-lab",
    "file:/home/YanSui/Project/qqbot-kit/packages/plugin-lab/dist/service.js"
  ]
}
```

## 本地开发

```bash
pnpm --filter @qqbot-kit/plugin-lab build
qqbot plugin add file:/home/YanSui/Project/qqbot-kit/packages/plugin-lab --yes
```

## 说明

- 中间件只在 app scope 插件中注册才生效。
- 命令消息不会触发 `bot:message`，但会触发 `bot:raw`。
- `/lab-ttl` 会等待 400ms 验证 TTL。
- `/lab-image` 发送 64x64 PNG；`/lab-file` 发送一个文本文件。
