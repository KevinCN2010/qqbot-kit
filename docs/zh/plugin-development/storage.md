# 存储

插件通过 `ctx.storage` 读写自己的命名空间。默认文件驱动持久化到 `.qqbot/kv.json`，也可以配置为内存驱动。

## 1. 接口

```ts
interface ScopedStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  has(key: string): Promise<boolean>;
  keys(prefix?: string): Promise<string[]>;
}
```

示例：

```ts
apply(ctx) {
  ctx.commands.register({
    name: "count",
    description: "计数器",
    async run(c) {
      const current = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
      await ctx.storage.set("count", current);
      await c.reply(`第 ${current} 次`);
    },
  });
}
```

## 2. 命名空间

每个插件的键自动加前缀：

```text
plugin:@acme/qqbot-plugin-demo:count
```

因此不同插件的同名 key 不会冲突：

```ts
// 插件 A
await ctx.storage.set("count", 1);

// 插件 B
await ctx.storage.set("count", 2);

// 互不影响
```

`ctx.storage.keys()` 返回去掉命名空间前缀的键：

```ts
await ctx.storage.keys();        // ["count", "user:1"]
await ctx.storage.keys("user:"); // ["user:1"]
```

## 3. TTL

`set` 的第三个参数是过期时间（毫秒）：

```ts
await ctx.storage.set("token", token, 60 * 60 * 1000); // 1 小时
```

- TTL 由底层 `KVStore` 处理。
- 过期后 `get` 返回 `undefined`。
- 文件驱动会在下次读写时清理过期键。
- 不要依赖精确的过期时刻。

## 4. 驱动

在 `qqbot.config.ts` 配置：

```ts
storage: {
  driver: "file",
  dir: ".qqbot",
  fileName: "kv.json",
}
```

| 驱动 | 说明 |
|---|---|
| `file` | 默认，持久化到 `.qqbot/kv.json`，单进程 |
| `memory` | 进程内，重启丢失，适合测试 |

文件驱动是单进程的，不支持多进程共享。多实例部署时，每个实例应有独立的 `.qqbot` 目录，或改用外部数据库（当前版本未内置）。

## 5. 值类型

文件驱动会把值序列化为 JSON。支持：

- 字符串、数字、布尔
- 数组、普通对象
- `null`

不支持：

- `Date`（会变成字符串）
- `Map` / `Set`
- `BigInt`
- `Buffer` / `Uint8Array`（会被转成对象或丢失）
- 循环引用
- 函数

需要存二进制时，用 base64 字符串：

```ts
await ctx.storage.set("avatar", buffer.toString("base64"));
const base64 = await ctx.storage.get<string>("avatar");
```

需要存日期时，用 ISO 字符串：

```ts
await ctx.storage.set("lastRun", new Date().toISOString());
```

## 6. 并发

当前存储没有事务和锁。避免并发 read-modify-write：

```ts
// 可能丢失更新
const n = (await ctx.storage.get<number>("count")) ?? 0;
await ctx.storage.set("count", n + 1);
```

需要计数时，用进程内队列串行化：

```ts
let queue = Promise.resolve();

function increment(): Promise<number> {
  const task = queue.then(async () => {
    const n = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
    await ctx.storage.set("count", n);
    return n;
  });
  queue = task.then(() => undefined, () => undefined);
  return task;
}
```

或者接受最终一致性，只在展示时读取。

## 7. 命令上下文的 storage

`CommandContext.storage` 不是插件命名空间，而是按 Bot alias 的存储：

```ts
// 插件内
ctx.storage; // plugin:@acme/plugin:...

// 命令内
c.storage;   // plugin:main:...（main 是 Bot alias）
```

因此不要把插件状态写到 `c.storage`，否则切换 Bot 会读到不同数据。推荐在 `apply` 中闭包捕获 `ctx.storage`：

```ts
apply(ctx) {
  ctx.commands.register({
    name: "count",
    async run(c) {
      const n = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
      await ctx.storage.set("count", n);
      await c.reply(String(n));
    },
  });
}
```

## 8. 沙箱中的存储

沙箱插件的 `ctx.storage` 是 IPC 代理：

```ts
await ctx.storage.set("key", { hello: "world" });
const value = await ctx.storage.get("key");
```

- 读写通过宿主转发到同一命名空间。
- 值通过 Node IPC 结构化克隆，支持对象、数组、Buffer 等。
- 仍然建议只存 JSON 可序列化的数据，便于迁移。
- 存储操作有 IPC 开销，不要在高频路径上逐条读写。

## 9. 清理

删除单个键：

```ts
await ctx.storage.delete("key");
```

删除前缀下的所有键：

```ts
const keys = await ctx.storage.keys("cache:");
for (const key of keys) {
  await ctx.storage.delete(key);
}
```

应用停止时会 `storage.flush()`，文件驱动会把内存中的数据写回磁盘。不要在 `process.on("exit")` 中依赖异步写入。

## 10. 会话持久化

运行时会用同一个 KVStore 保存 SDK 会话：

```text
qqbot:session:<accountId>:...
```

插件不要读写这个前缀，避免破坏断线重连。

## 11. 测试中的存储

测试时可以用内存实现：

```ts
function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    async get(key: string) { return map.get(key); },
    async set(key: string, value: unknown) { map.set(key, value); },
    async delete(key: string) { return map.delete(key); },
    async has(key: string) { return map.has(key); },
    async keys(prefix = "") { return [...map.keys()].filter((key) => key.startsWith(prefix)); },
  };
}
```

或者直接使用 core 的 `MemoryKVStore`。

## 12. 完整示例：每日缓存

```ts
import { definePlugin } from "@qqbot-kit/core";

interface CacheEntry {
  date: string;
  value: string;
}

export default definePlugin({
  name: "@acme/plugin-daily",
  apply(ctx) {
    ctx.commands.register({
      name: "daily",
      description: "每日一句",
      async run(c) {
        const today = new Date().toISOString().slice(0, 10);
        const cached = await ctx.storage.get<CacheEntry>("daily");
        if (cached?.date === today) {
          await c.reply(cached.value);
          return;
        }

        const value = `今天的句子（${today}）`;
        await ctx.storage.set("daily", { date: today, value }, 24 * 60 * 60 * 1000);
        await c.reply(value);
      },
    });
  },
});
```

下一章：[依赖注入与跨插件服务](./services.md)。
