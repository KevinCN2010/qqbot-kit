# 快速开始

本文从空目录开始，创建一个可安装、可测试、可发布的插件，并在真实机器人项目中跑通。

## 1. 前置条件

- Node.js >= 22.12
- pnpm
- 一个已经能运行的 qqbot-kit 机器人项目
- 已安装 `@qqbot-kit/cli`

```bash
pnpm add -g @qqbot-kit/cli@latest
qqbot --version
```

## 2. 创建插件包

```bash
qqbot plugin create @acme/qqbot-plugin-hello
cd @acme/qqbot-plugin-hello
pnpm install
```

如果只做本地实验，可以放在任意目录：

```bash
qqbot plugin create hello-plugin --dir ./hello-plugin
```

生成的结构：

```text
@acme/qqbot-plugin-hello/
├─ package.json
├─ tsconfig.json
├─ src/index.ts
├─ test/plugin.test.ts
└─ README.md
```

`package.json` 的关键字段：

```json
{
  "name": "@acme/qqbot-plugin-hello",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "files": ["dist"],
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "displayName": "@acme/qqbot-plugin-hello"
  }
}
```

`files` 必须包含 `dist`，否则发布后运行时找不到入口。

## 3. 写第一个命令

编辑 `src/index.ts`：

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
        description: "向发送者问好",
        usage: "[名字]",
        args: z.object({
          name: z.string().optional(),
        }),
        async run(c) {
          const target = c.args.name ?? c.message.senderName ?? "朋友";
          await c.reply(`${String(config.greeting)}，${target}`);
        },
      }),
    );
  },
});
```

要点：

- `definePlugin` 只是类型辅助，返回原对象。
- `apply` 可以同步，也可以 `async`。
- `config` 已经过 `configSchema` 解析，默认值已填充。
- `ctx.commands.register` 在 `apply` 阶段调用。

## 4. 构建与测试

```bash
pnpm build
pnpm test
```

构建产物在 `dist/index.js`。插件项目的测试模板只检查导出形状，实际命令测试见[测试](./testing.md)。

## 5. 链接到机器人项目

在机器人项目根目录：

```bash
qqbot plugin link ../@acme/qqbot-plugin-hello
qqbot plugin list
```

`plugin link` 会：

1. 把本地路径写入 `qqbot.plugins.json`，形式为 `file:../...`。
2. 在项目中建立依赖链接。
3. 更新 `qqbot.lock.json`。

也可以手动添加：

```json
{
  "plugins": ["file:../@acme/qqbot-plugin-hello"]
}
```

然后：

```bash
pnpm install
pnpm dev
```

## 6. 配置插件

在 `qqbot.config.ts`：

```ts
import { defineConfig } from "@qqbot-kit/core";

export default defineConfig({
  bots: [{ alias: "main" }],
  plugins: {
    options: {
      "@acme/qqbot-plugin-hello": {
        greeting: "早上好",
      },
    },
  },
});
```

或在 `qqbot.plugins.json`：

```json
{
  "plugins": ["file:../@acme/qqbot-plugin-hello"],
  "options": {
    "@acme/qqbot-plugin-hello": {
      "greeting": "早上好"
    }
  }
}
```

配置合并顺序见[配置](./configuration.md)。

## 7. 验证

启动机器人：

```bash
pnpm dev
```

在 QQ 私聊或群里发送：

```text
/hello
/hello 小明
```

应收到：

```text
早上好，Tester
早上好，小明
```

如果没反应，按顺序检查：

1. `qqbot plugin list` 是否显示插件。
2. 启动日志是否有 `plugin:loaded` 或插件错误。
3. 群里是否需要 @ 机器人（`middleware.mention.requireMentionInGroup`）。
4. 命令前缀是否为 `/`。
5. 插件 `scope` 与加载位置是否匹配。

## 8. 开发循环

```bash
# 终端 1：插件
pnpm build --watch

# 终端 2：机器人
pnpm dev
```

机器人项目通常用 `tsx watch` 监听 `src`，不会自动监听 `node_modules` 里的插件。插件重新构建后，如果机器人没有重启，需要手动重启或触发一次 `src` 文件变更。

## 9. 发布

```bash
pnpm build
npm pack --dry-run
npm publish --access public
```

然后在机器人项目：

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
qqbot plugin lock
```

详见[构建与发布](./publishing.md)。

## 10. 下一步

- 需要参数校验和权限：看[命令](./commands.md)。
- 需要监听所有消息：看[事件](./events.md)。
- 需要定时任务或后台连接：看[生命周期](./lifecycle.md)与[最佳实践](./best-practices.md)。
- 需要运行不可信代码：看[沙箱](./sandbox.md)。
