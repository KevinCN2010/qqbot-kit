# 沙箱

沙箱把插件放到独立 Node 子进程，限制文件读取、进程能力和网络访问。它适合运行来源不完全可信的插件。

本文是沙箱总览。完整的开发、能力矩阵、调试和限制见[插件开发：沙箱](./plugin-development/sandbox.md)。

## 1. 定位

沙箱解决的是“插件代码可能不可信”的问题：

- 插件不应读取机器人凭证。
- 插件不应读取项目外的文件。
- 插件不应随意启动子进程。
- 插件不应绕过 `fetch` 白名单访问任意网络。

它不是虚拟机，也不是绝对安全边界。

## 2. 启用

### 插件声明

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.2",
    "sandbox": true,
    "network": ["api.example.com"]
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

### 默认

不声明 `sandbox` 时，插件在宿主进程内运行，拥有完整 Node 能力。

## 3. 架构

```text
宿主进程
  ├─ 加载插件清单与配置
  ├─ fork sandbox/runner.js
  │    ├─ --permission
  │    ├─ --max-old-space-size=256
  │    ├─ --allow-fs-read=...
  │    ├─ ESM resolve hook
  │    ├─ CJS Module._load 补丁
  │    └─ 插件 apply
  ├─ IPC：
  │    ├─ 命令注册/调用
  │    ├─ 事件转发
  │    ├─ 存储读写
  │    ├─ 日志
  │    ├─ bot 方法代理
  │    └─ fetch 代理
  └─ 主进程继续运行
```

### 启动参数

```text
node --permission --max-old-space-size=256 \
  --allow-fs-read=<runner> \
  --allow-fs-read=<插件目录> \
  --allow-fs-read=<项目 node_modules> \
  ...
  sandbox/runner.js
```

### 进程隔离

- 插件崩溃不会带走宿主。
- 插件不能直接控制 Bot 生命周期。
- 插件不能读取 AppSecret。
- 插件通过 IPC 请求宿主发送消息。

## 4. 文件限制

允许读取：

- runner 文件与目录。
- 插件入口所在目录。
- 插件包根目录。
- 项目 `node_modules`。
- core 包与 SDK。

禁止：

- 写入文件。
- 读取项目外任意路径。
- 子进程、Worker、cluster、inspector、addon。

如果插件需要读取自己的资源文件，放在插件目录内。

## 5. 网络

### 白名单

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["www.bing.com", "bing.com"]
  }
}
```

匹配：

- 精确：`api.example.com`。
- 子域名：`example.com` 允许 `api.example.com`。
- `*`：允许所有。
- 空数组：禁止所有。

### fetch 代理

```ts
const response = await fetch("https://api.example.com/data");
```

宿主执行请求，限制：

- 15 秒超时。
- 30 MB 响应。
- 只代理 `fetch`。

### 模块拦截

直接加载以下模块会被拒绝：

```text
node:net / http / https / tls / dns / dgram / http2
node:child_process / worker_threads / cluster / inspector
ws / jiti / undici / axios / node-fetch / got / request / superagent
@tencent-connect/qqbot-nodejs
```

ESM 通过 resolve hook，CJS 通过 `Module._load` 补丁。

## 6. 能力矩阵

| 能力 | 沙箱 |
|---|---|
| 命令注册与执行 | 是 |
| 事件订阅 | 是（建议三种 bot 事件） |
| 存储 | 是（IPC） |
| 日志 | 是（IPC） |
| `ctx.effect` | 是 |
| 发送文本/Markdown/媒体 | 是（代理） |
| `bot.api.*` | 是（代理） |
| `fetch` | 是（白名单） |
| 中间件 | 否 |
| DI 容器 / 跨插件服务 | 否 |
| `inject` | 否 |
| 流式消息 | 否 |
| `localPath` 媒体 | 否 |
| 完整 `ctx.app` | 否 |
| `ctx.message.raw` | 否 |

## 7. 限制

### 命令参数

zod `args` / `options` 不跨进程。沙箱内 `c.args` 是字符串数组：

```ts
const text = (c.args as unknown as string[]).join(" ");
```

需要严格校验时，用非沙箱插件。

### 中间件

沙箱不能注册中间件：

```text
sandbox: middleware is not supported
```

### DI

沙箱不能 `provide` / `resolve` / `inject`。

### 流式

`ctx.stream()` 和 `ctx.bot.openStream` 抛错。

### 本地媒体

`{ localPath }` 抛错，改用 `{ buffer }` 或 `{ url }`。

### 应用对象

`ctx.app` 只有 `{ cwd }`。

## 8. 安全边界

可靠限制：

- 文件读取白名单。
- 禁止写入。
- 禁止子进程/Worker/addon。
- 常见网络模块拦截。
- `fetch` 域名白名单。
- 堆上限。

无法防御：

- 自带原生二进制或 WASM 网络实现。
- 未被拦截的第三方网络库。
- 侧信道、资源耗尽。
- Node/core 0day。

高安全场景：

- 独立系统用户。
- 容器。
- 网络命名空间/防火墙。
- 只安装审计过的插件。

## 9. 调试

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

输出：

```text
[sandbox:@acme/plugin] execArgv=[...]
[sandbox] read denied: /etc/passwd
```

子进程 stdout/stderr 会带 `[sandbox:插件名]` 前缀。

## 10. 验证

官方测试覆盖：

```text
读取沙箱外文件：拒绝
非白名单 fetch：拒绝
import("node:https")：拒绝
require("node:https")：拒绝
Bing 插件下载并发送图片：成功
```

参考：

- `packages/core/test/sandbox.test.ts`
- `scripts/e2e-sandbox.mjs`

## 11. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `sandbox runner not found` | core 未构建 | `pnpm --filter @qqbot-kit/core build` |
| `did not become ready` | apply 抛错/超时 | 查看子进程 stderr |
| `network is disabled` | 未声明 network | 添加 `qqbot.network` |
| `network denied` | 域名不在白名单 | 添加域名 |
| `localPath is not allowed` | 本地路径媒体 | 改 Buffer/URL |
| `DI container is not available` | 访问容器 | 改非沙箱或存储 |
| 参数不对 | zod schema 未传递 | 手动解析 |

## 12. 相关文档

- [插件开发：沙箱](./plugin-development/sandbox.md)
- [插件开发：消息与媒体](./plugin-development/messaging.md)
- [插件开发：测试](./plugin-development/testing.md)
- [部署安全](./deployment.md#10-安全)
- [插件使用](./plugins.md)
