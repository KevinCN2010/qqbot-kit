# 测试

插件测试分三层：纯函数测试、命令/事件测试、沙箱集成测试。`@qqbot-kit/testing` 提供了轻量的 Mock Bot 和命令执行器。

## 1. 测试结构

```text
test/
├─ plugin.test.ts     # 导出形状、配置
├─ command.test.ts    # 命令行为
├─ event.test.ts      # 事件处理
└─ sandbox.test.ts    # 沙箱集成（可选）
```

模板默认只检查导出：

```ts
import { describe, expect, it } from "vitest";

describe("@acme/plugin-hello", () => {
  it("is a plugin", async () => {
    const mod = await import("../src/index.js");
    expect(mod.default.name).toBe("@acme/plugin-hello");
    expect(typeof mod.default.apply).toBe("function");
  });
});
```

## 2. 测试命令

### 使用 runCommand

```ts
import { CommandRegistry } from "@qqbot-kit/core";
import { runCommand } from "@qqbot-kit/testing";
import { describe, expect, it } from "vitest";
import plugin from "../src/index.js";

describe("hello", () => {
  it("replies with greeting", async () => {
    const registry = new CommandRegistry();

    plugin.apply(
      {
        commands: registry,
        logger: console,
        storage: createMemoryStorage(),
        config: { greeting: "你好" },
      } as never,
      { greeting: "你好" },
    );

    const { replies } = await runCommand(registry, "/hello");
    expect(replies[0]?.content).toContain("你好");
  });
});
```

`runCommand` 会：

- 创建 Mock Bot。
- 创建入站消息。
- 组装命令中间件。
- 执行并返回 `replies`。

### 自定义消息

```ts
const { replies } = await runCommand(registry, "/hello", {
  message: createMessage({
    kind: "group",
    groupOpenid: "group-1",
    senderName: "小明",
  }),
});
```

### 断言参数与权限

```ts
const { replies } = await runCommand(registry, "/secret");
expect(replies[0]?.content).toBe("无权限执行此命令。");
```

## 3. 测试插件 apply

如果插件依赖 `ctx` 的多个字段，构造一个最小上下文：

```ts
function createPluginContext(overrides: Record<string, unknown> = {}) {
  const commands = new CommandRegistry();
  const events = new EventBus();
  const storage = createMemoryStorage();
  const cleanups: Array<() => void | Promise<void>> = [];

  return {
    ctx: {
      app: {},
      container: {},
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        child: () => this,
      },
      config: {},
      commands,
      middleware: { use: () => undefined, list: () => [] },
      events,
      storage,
      effect: (fn: () => void | Promise<void>) => cleanups.push(fn),
      provide: () => undefined,
      resolve: async () => undefined,
      ...overrides,
    },
    commands,
    events,
    storage,
    cleanups,
  };
}
```

测试：

```ts
const { ctx, commands } = createPluginContext();
await plugin.apply(ctx as never, { greeting: "hi" });

const { replies } = await runCommand(commands, "/hello");
expect(replies[0]?.content).toContain("hi");
```

## 4. 测试事件

`EventBus` 可以直接实例化：

```ts
import { EventBus } from "@qqbot-kit/core";

const events = new EventBus();
plugin.apply({ events, /* ... */ } as never, {});

await events.emit("bot:message", {
  bot: createMockBot(),
  message: createMessage({ content: "hi" }),
});
```

如果需要断言 Bot 调用，使用 `createMockBot` 的 `replies`：

```ts
const replies: MockReply[] = [];
const bot = createMockBot({ replies });

await events.emit("bot:message", {
  bot,
  message: createMessage({ content: "hi" }),
});

expect(replies[0]?.content).toBe("pong");
```

## 5. @qqbot-kit/testing API

### createMockBot

```ts
const bot = createMockBot();
await bot.sendText({ scope: "c2c", targetId: "u1" }, "hello");
```

支持：

- `sendText`
- `sendChannelMessage`
- `sendDmMessage`
- `sendMarkdown`
- `recallMessage`
- `sendTyping`
- `acknowledgeInteraction`
- `openStream`
- `api.*`

不支持 `sendImage` / `sendFile` / `sendVoice` / `sendVideo`。测试这些调用时，自己构造 mock：

```ts
const bot = {
  ...createMockBot(),
  sendImage: vi.fn(async () => ({ id: "mock" })),
};
```

### createMessage

```ts
createMessage({
  kind: "group",
  groupOpenid: "group-1",
  senderId: "member-1",
  content: "/hello",
});
```

默认是 c2c 消息。

### createEventFactory

```ts
const factory = createEventFactory();
factory.c2c("hello");
factory.group("hello", "group-1");
factory.guild("hello", "channel-1", "guild-1");
```

### MockApi

```ts
import { MockApi } from "@qqbot-kit/testing";

const api = new MockApi();
api.on("GET", "/users/@me", () => ({ id: "bot-1" }));
api.on("POST", "/v2/users/:openid/messages", ({ body }) => ({ id: "msg-1", body }));

const me = await api.request("GET", "/users/@me");
```

### defineTestCommand

类型辅助，等价于 `defineCommand`：

```ts
const command = defineTestCommand({
  name: "ping",
  run: () => "pong",
});
```

## 6. 测试配置校验

```ts
import { expect, it } from "vitest";
import plugin from "../src/index.js";

it("rejects invalid config", async () => {
  const registry = new CommandRegistry();
  await expect(
    plugin.apply(
      { commands: registry } as never,
      { intervalMs: -1 },
    ),
  ).rejects.toThrow();
});
```

如果插件在 `apply` 内调用 `configSchema.parse`，会抛错；运行时也会在 `apply` 前校验。

## 7. 测试冷却

冷却使用真实时间。可以用 `vi.useFakeTimers()`：

```ts
import { vi } from "vitest";

it("applies cooldown", async () => {
  vi.useFakeTimers();
  const first = await runCommand(registry, "/limited");
  const second = await runCommand(registry, "/limited");
  expect(first.replies).toHaveLength(1);
  expect(second.replies[0]?.content).toContain("操作过于频繁");
  vi.useRealTimers();
});
```

注意 `runCommand` 每次创建新的命令中间件，冷却 Map 是中间件实例级的。需要复用同一个中间件时，直接调用 `createCommandMiddleware`。

## 8. 测试存储

用内存实现：

```ts
function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    async get(key: string) {
      return map.get(key);
    },
    async set(key: string, value: unknown) {
      map.set(key, value);
    },
    async delete(key: string) {
      return map.delete(key);
    },
    async has(key: string) {
      return map.has(key);
    },
    async keys(prefix = "") {
      return [...map.keys()].filter((key) => key.startsWith(prefix));
    },
  };
}
```

测试 TTL 时，用 `vi.setSystemTime` 或自己实现过期逻辑。

## 9. 测试沙箱

沙箱集成测试需要构建产物和 Node permission model：

```ts
import { SandboxedPlugin } from "@qqbot-kit/core/dist/sandbox/host.js";
```

这不是公开 API，建议用 CLI 的 e2e 脚本：

```bash
pnpm e2e:sandbox
```

或写一个独立的 Node 脚本，构造 `SandboxedPlugin`，验证：

- 读取沙箱外文件失败。
- 非白名单 fetch 失败。
- `import("node:https")` 失败。
- 白名单 fetch 成功。

普通单元测试不要启动沙箱子进程，速度慢且依赖构建。

## 10. 测试覆盖率建议

| 层 | 建议 |
|---|---|
| 纯函数（解析、格式化、缓存） | 高覆盖 |
| 命令参数/选项 | 每个分支 |
| 权限/冷却 | 至少一条拒绝路径 |
| 事件处理 | 正常 + 异常 |
| 配置校验 | 有效 + 无效 |
| 沙箱 | 单独 e2e |

## 11. CI 示例

```yaml
name: test
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm test
```

## 12. 常见问题

| 现象 | 原因 |
|---|---|
| `Cannot find module ../src/index.js` | tsconfig/vitest 未处理 ESM，改用 `../src/index.ts` 或配置 alias |
| `replies` 为空 | 命令未注册、前缀不匹配、权限拒绝 |
| 事件测试无反应 | 事件名拼错、handler 未注册 |
| 冷却测试失败 | 每次 `runCommand` 新建中间件，冷却不共享 |
| 沙箱测试超时 | runner 未构建或权限参数错误 |

下一章：[构建与发布](./publishing.md)。
