# 沙箱

沙箱把插件放到独立 Node 子进程，用 Node permission model 限制文件读取，用 ESM hook 和 CJS 补丁拦截网络/进程模块，并用 IPC 代理消息、存储和 `fetch`。

## 1. 启用

### 插件清单

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "sandbox": true,
    "network": ["api.example.com", "cdn.example.com"]
  }
}
```

### 项目强制

```ts
plugins: {
  sandbox: ["@acme/untrusted-plugin"],
}
```

强制列表匹配包名或运行时名称。

## 2. 启动参数

宿主使用 `child_process.fork`：

```text
node --permission --max-old-space-size=256 \
  --allow-fs-read=<runner> \
  --allow-fs-read=<插件目录> \
  --allow-fs-read=<项目 node_modules> \
  ...
  sandbox/runner.js
```

限制：

- 文件读取白名单：runner、插件目录、项目 `node_modules`、core 包。
- 禁止文件写入。
- 禁止子进程、Worker、cluster、inspector、addon。
- 堆上限 256 MB。
- 无网络权限标志（Node 24 没有），由模块拦截和 `fetch` 代理实现。

## 3. 能力矩阵

| 能力 | 沙箱 | 说明 |
|---|---|---|
| `ctx.commands.register` | 是 | 命令元数据通过 IPC 注册 |
| `ctx.events.on` | 是 | 仅建议 `bot:message` / `bot:interaction` / `bot:raw` |
| `ctx.storage` | 是 | IPC 代理 |
| `ctx.logger` | 是 | IPC 转发 |
| `ctx.effect` | 是 | 子进程内清理 |
| `ctx.bot.sendText` 等 | 是 | 代理白名单方法 |
| `ctx.bot.api.*` | 是 | 代理 |
| `fetch` | 是 | 宿主代理，域名白名单 |
| `ctx.middleware.use` | 否 | 抛错 |
| `ctx.container` | 否 | 抛错 |
| `ctx.provide` / `ctx.resolve` | 否 | 抛错 |
| `inject` | 否 | 加载时直接报错 |
| `ctx.stream()` | 否 | 抛错 |
| `ctx.bot.openStream` | 否 | 抛错 |
| `ctx.bot.getCredentials` | 否 | 抛错 |
| `localPath` 媒体 | 否 | 抛错 |
| 完整 `ctx.app` | 否 | 只有 `{ cwd }` |
| `ctx.message.raw` | 否 | 序列化时丢弃 |

## 4. 网络

`qqbot.network` 是域名白名单：

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["www.bing.com", "bing.com"]
  }
}
```

匹配规则：

- 精确匹配：`api.example.com`。
- 子域名匹配：`example.com` 允许 `api.example.com`。
- `*` 允许所有域名。
- 空数组表示禁止所有网络。

`fetch` 走宿主：

```ts
const response = await fetch("https://api.example.com/data");
const data = await response.json();
```

宿主限制：

- 超时 15 秒。
- 响应体最大 30 MB。
- 只转发 `fetch`，不转发 `http.request`。
- 请求头、方法、body 都支持。

被拒绝时错误类似：

```text
sandbox network denied: evil.example.com
```

## 5. 模块拦截

沙箱阻止插件直接加载：

```text
node:net
node:http
node:https
node:tls
node:dns
node:dgram
node:http2
node:child_process
node:worker_threads
node:cluster
node:inspector
ws
jiti
undici
axios
node-fetch
got
request
superagent
@tencent-connect/qqbot-nodejs
```

ESM 通过 `module.registerHooks` 的 resolve hook 拦截；CJS 通过 `Module._load` 补丁拦截。带不带 `node:` 前缀都拦截，`process.getBuiltinModule("http")` 同样被拒绝。

框架内部模块放行：

```text
node_modules/@qqbot-kit/
node_modules/@tencent-connect/
node_modules/ws/
node_modules/jiti/
```

这意味着插件不能直接 `import("node:https")` 或 `require("ws")`，但 core 自身可以正常工作。

## 6. 命令参数

宿主把位置参数和选项传给子进程，子进程用自己的 zod schema 解析：

- `args: z.object(...)`：`c.args` 是解析后的对象。
- `options: z.object(...)`：`c.options` 是解析后的对象。
- 未声明 `args`：`c.args` 是字符串数组。

```ts
ctx.commands.register({
  name: "sandbox-echo",
  args: z.object({ text: z.string().min(1) }),
  async run(c) {
    await c.reply(c.args.text);
  },
});
```

## 7. 消息代理

沙箱 `ctx.bot` 支持：

```text
sendText
sendMarkdown
sendImage
sendFile
sendVoice
sendVideo
sendChannelMessage
sendDmMessage
recallMessage
sendTyping
acknowledgeInteraction
api.get / post / put / patch / delete / getToken
connectionState / ping
```

媒体来源：

```ts
{ url: "https://..." }
{ buffer: Buffer }
{ fileData: "base64" }
```

`localPath` 被拒绝。

## 8. 生命周期

```text
host fork runner
  -> 发送 init（插件路径、配置、网络白名单、cwd）
  -> runner 加载插件并 apply
  -> 返回 ready（命令元数据、事件名）
  -> host 注册命令/事件
  -> onReady 请求
  -> 运行
  -> onStop 请求
  -> shutdown 请求，执行 ctx.effect 清理
  -> SIGTERM，2 秒后 SIGKILL
```

子进程退出时宿主记录：

```text
sandbox process exited {"plugin":"@acme/plugin","code":null,"signal":"SIGTERM"}
```

主进程不会退出，但该插件的命令请求会失败。

## 9. 调试

设置环境变量：

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

会输出：

```text
[sandbox:@acme/plugin] execArgv=[...]
[sandbox] read denied: /etc/passwd
```

子进程的 stdout/stderr 会以 `[sandbox:插件名]` 前缀写入宿主日志。

## 10. 安全边界

沙箱是**进程级最佳努力隔离**，不是虚拟机：

可靠限制：

- 文件读取白名单。
- 禁止文件写入。
- 禁止子进程、Worker、addon、inspector。
- 拦截常见网络模块。
- `fetch` 域名白名单。
- 堆上限。

无法防御：

- 插件自带原生二进制或 WASM 网络实现。
- 未被拦截的第三方网络库。
- 侧信道、资源耗尽。
- 宿主 Node 或 core 的 0day。

高安全场景建议：

- 独立系统用户运行机器人。
- 容器隔离。
- 网络命名空间/防火墙。
- 只安装经过审计的插件。

## 11. 沙箱插件示例

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/plugin-sandbox-weather",
  apply(ctx) {
    ctx.commands.register(
      defineCommand({
        name: "sandbox-weather",
        description: "沙箱内查询天气",
        async run(c) {
          const city = (c.args as unknown as string[])[0] ?? "北京";
          const response = await fetch(
            `https://api.example.com/weather?city=${encodeURIComponent(city)}`,
          );
          if (!response.ok) {
            await c.reply(`查询失败：HTTP ${response.status}`);
            return;
          }
          const data = (await response.json()) as { temp: number };
          await c.reply(`${city}：${data.temp}°C`);
        },
      }),
    );
  },
});
```

清单：

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "sandbox": true,
    "network": ["api.example.com"]
  }
}
```

## 12. 验证沙箱

官方测试覆盖：

```text
读取沙箱外文件：拒绝
非白名单 fetch：拒绝
import("node:https")：拒绝
require("node:https")：拒绝
Bing 插件下载并发送图片：成功
```

仓库中的 `packages/core/test/sandbox.test.ts` 和 `scripts/e2e-sandbox.mjs` 可作为参考。

## 13. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `sandbox runner not found` | core 未构建 | `pnpm --filter @qqbot-kit/core build` |
| `sandbox plugin did not become ready` | apply 抛错/超时 | 查看子进程 stderr |
| `sandbox network is disabled` | 未声明 network | 添加 `qqbot.network` |
| `sandbox network denied` | 域名不在白名单 | 添加域名 |
| `localPath is not allowed` | 使用了本地路径 | 改 Buffer 或 URL |
| `DI container is not available` | 沙箱访问 container | 改用非沙箱或存储 |
| 命令参数不对 | zod 校验失败 | 检查参数类型和范围 |

下一章：[测试](./testing.md)。
