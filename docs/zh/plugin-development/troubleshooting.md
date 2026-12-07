# 故障排查

本文按“插件没加载 → 命令没反应 → 消息发不出 → 沙箱失败 → 发布失败”的顺序排查。

## 1. 插件没加载

### 检查清单

```bash
qqbot plugin list
qqbot plugin check
qqbot plugin doctor
```

确认：

- 插件在 `qqbot.plugins.json` 的 `plugins` 中。
- 没有被 `disabled` 或 `enabled: false` 排除。
- 包已安装到 `node_modules`。
- 本地路径存在。
- `qqbot.core` 版本匹配。
- 入口文件存在。

### 常见错误

| 错误 | 原因 | 处理 |
|---|---|---|
| `插件入口不存在` | 路径错误或未构建 | 检查 `main` / `dist` |
| `插件 X 没有导出有效的 definePlugin 对象` | 默认导出错误 | `export default definePlugin(...)` |
| `插件 X 要求 @qqbot-kit/core ^0.1.0，当前版本 ...` | 版本不匹配 | 升级 core 或放宽范围 |
| `插件 X 配置校验失败` | 配置类型/必填项 | 按错误路径修复 |
| `命令重复注册` | 命令名冲突 | 改名或加前缀 |
| `插件依赖存在循环` | provide/inject 循环 | 拆分服务 |

### 日志

启动日志中搜索插件名：

```bash
pnpm dev 2>&1 | grep -i plugin
```

`plugin:loaded` 事件也会输出加载结果。

## 2. 命令没反应

按顺序检查：

### 前缀

默认 `/`。如果配置了多个：

```ts
commands: { prefix: ["/", "!"] }
```

确认用户输入的前缀在列表中。

### 群聊 @ 门禁

默认群里需要 @ 机器人：

```ts
middleware: {
  mention: { requireMentionInGroup: true }
}
```

测试时可以先关闭：

```ts
middleware: {
  mention: { requireMentionInGroup: false }
}
```

### scope

命令 `scope` 与消息类型不匹配时回复“该命令仅支持 ...”。

### 权限

`authorize` 返回字符串会直接回复拒绝原因。检查 `senderId` 是否正确。

### 冷却

冷却期间回复“操作过于频繁”。重启进程可清空冷却。

### 命令被其他中间件拦截

- `messageFilter`：自己发的消息、重复消息。
- `contentSanitizer`：可能改写内容。
- `accessPolicy`：黑白名单。
- `concurrencyGuard`：队列满时丢弃。

打开 debug 日志，或在自定义中间件中打印 `ctx.stopped` / `ctx.stopReason`。

### 命令消息不触发 bot:message

这是预期行为。命令中间件会 `stop`，`bot:message` 不会触发。需要处理命令消息时用 `bot:raw`。

## 3. 事件没反应

### 事件名

确认拼写：

```text
bot:message
bot:interaction
bot:raw
```

### 订阅时机

在 `apply` 中订阅。`onReady` 中订阅也可以，但会错过启动前的事件。

### 命令消息

命令消息不会触发 `bot:message`。用 `bot:raw`。

### 多 Bot

事件总线是全局的。检查 `payload.bot.accountId` 或 `payload.config.alias`。

### 错误被吞掉

事件处理器抛错会写到 stderr：

```text
[qqbot-kit] event handler failed for bot:message: ...
```

检查启动终端输出。

## 4. 消息发不出

| 错误 | 原因 | 处理 |
|---|---|---|
| `40034105 主动消息失败, 无权限` | 群主动消息权限/用户设置 | 用被动回复，或申请权限 |
| `11253` | 接口需要内邀白名单 | 联系平台 |
| `replyTarget` 为空 | 消息类型不支持回复 | 检查 `c.replyTarget` |
| 图片失败 | URL 不可访问/格式不支持 | 换 URL 或 Buffer |
| 文件失败 | 超过大小限制 | 压缩/分片 |
| 语音失败 | 缺少 ffmpeg/silk | 安装依赖 |
| 频道媒体失败 | 官方接口限制 | 用文本或链接 |

### 主动 vs 被动

```ts
// 被动：带 msgId
await bot.sendText({ scope: "group", targetId, msgId }, "回复");

// 主动：不带 msgId
await bot.sendText({ scope: "group", targetId }, "通知");
```

群主动消息最容易失败。先用被动回复验证链路。

## 5. 中间件不生效

### scope 错误

bot scope 插件在中间件链组装之后加载，注册的中间件不会生效。改用 app scope：

```json
{
  "qqbot": {
    "scope": "app"
  }
}
```

### 注册时机

必须在 `apply` 中调用 `ctx.middleware.use`，不能在 `onReady` 中。

### 沙箱

沙箱插件不支持中间件：

```text
sandbox: middleware is not supported
```

改用非沙箱插件。

## 6. 存储问题

### 数据没持久化

- 检查 `storage.driver` 是否为 `file`。
- 检查 `.qqbot/kv.json` 是否可写。
- 检查是否在测试中用 memory 驱动。

### 读到 undefined

- key 拼写错误。
- TTL 过期。
- 不同插件命名空间。
- 切换了 Bot alias（`c.storage` 与 `ctx.storage` 不同）。

### 并发丢更新

存储没有事务。用队列串行化 read-modify-write，或接受最终一致性。

## 7. 沙箱失败

### runner 找不到

```text
sandbox runner not found; run `pnpm --filter @qqbot-kit/core build` first
```

构建 core：

```bash
pnpm --filter @qqbot-kit/core build
```

### 启动超时

```text
sandbox plugin did not become ready
```

原因：

- `apply` 抛错。
- 插件入口不存在。
- 依赖缺失。
- 初始化耗时超过 15 秒。

打开调试：

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

查看子进程 stderr。

### 网络被拒绝

```text
sandbox network is disabled (declare qqbot.network)
sandbox network denied: api.example.com
```

在 `package.json` 的 `qqbot.network` 中添加域名。

### 模块被拦截

```text
sandbox: network/process module blocked: node:https
```

沙箱不允许直接使用网络/进程模块。改用 `fetch` 或宿主代理。

### localPath 被拒绝

```text
sandbox: localPath is not allowed; use url or buffer
```

改用 `{ buffer }` 或 `{ url }`。

### 命令参数不对

沙箱命令的 zod schema 在子进程执行。检查：

- `args` / `options` 的类型和范围。
- 未声明 `args` 时，`c.args` 是字符串数组。
- 校验失败会作为命令错误返回。

### 沙箱进程退出

日志：

```text
sandbox process exited {"plugin":"...","code":null,"signal":"SIGTERM"}
```

- `SIGTERM` 通常是应用停止或重启。
- 其他 code 表示崩溃，查看子进程 stderr。
- 主进程不会退出，但插件命令会失败。

## 8. 配置问题

### 配置没生效

- 检查 `options` 键名是否与 `definePlugin({ name })` 一致。
- `qqbot.plugins.json` 的 `options` 会覆盖 `qqbot.config.ts` 的同名键。
- 修改后是否重启。

### 环境变量为空

- `.env.local` 是否在项目根目录。
- 变量名是否拼写正确。
- `${VAR:-default}` 语法是否正确。

### 配置校验失败

按 zod 错误路径修复。常见：

- 数字传了字符串。
- 枚举值不在范围。
- 必填字段缺失。

## 9. 测试问题

| 现象 | 原因 |
|---|---|
| `replies` 为空 | 命令未注册、前缀不匹配、权限拒绝 |
| 事件无反应 | 事件名拼错、未注册 |
| 冷却不生效 | 每次 `runCommand` 新建中间件 |
| 沙箱测试超时 | 未构建 runner |
| `Cannot find module` | ESM/路径配置 |

## 10. 发布问题

| 错误 | 处理 |
|---|---|
| `E404` | 检查包名、registry |
| `E403` | 检查登录、权限、包名占用 |
| `EOTP` | 输入 2FA 验证码 |
| `EPUBLISHCONFLICT` | 版本已存在，升版本 |
| 安装后找不到模块 | 检查 `files`、`main`、`exports` |

## 11. 诊断命令

```bash
qqbot --version
qqbot doctor
qqbot plugin list
qqbot plugin check
qqbot plugin doctor
qqbot project doctor
```

日志级别：

```ts
logging: {
  level: "debug",
  format: "pretty",
}
```

沙箱调试：

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

## 12. 收集信息

报告问题时提供：

- qqbot-kit 版本。
- Node 版本。
- 操作系统。
- 插件 `package.json`（去掉敏感信息）。
- 最小复现代码。
- 完整错误日志。
- 是否沙箱、是否多 Bot。

不要提供 AppSecret、access token、用户隐私数据。

## 13. 仍然无法解决

- 在仓库提 issue，附最小复现。
- 先禁用其他插件，确认是否冲突。
- 用 `minimal` 中间件预设排除预设干扰。
- 用非沙箱模式确认是否为沙箱限制。
- 用 `qqbot listen --raw` 确认事件是否到达。

上一章：[最佳实践](./best-practices.md)。
